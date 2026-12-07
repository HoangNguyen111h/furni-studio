import bcrypt from 'bcryptjs';
import { audit } from '../../shared/audit.js';
import { Errors } from '../../shared/errors.js';
import { parsePagination } from '../../shared/response.js';
import { withTransaction } from '../../shared/transaction.js';
import * as repo from './users.repository.js';
import { findUserByEmail, findUserByPhone, findUserPermissions, insertUser } from '../auth/auth.repository.js';
import { normalizeVnPhone } from '../../shared/phone.js';
import { getPool } from '../../config/db.js';
import { sameDeliveryAddress } from './addressIdentity.js';

export async function getProfile(userId) {
  const user = await repo.findProfileById(userId);
  if (!user) throw Errors.notFound('User not found');
  const { role_id, ...profile } = user;
  return { ...profile, permissions: await findUserPermissions(getPool(), role_id) };
}

export async function updateProfile(userId, body) {
  if (body.phone) {
    const existing = await findUserByPhone(getPool(), body.phone, userId);
    if (existing) throw Errors.conflict('Phone number is already registered');
  }
  await repo.updateProfile(userId, body);
  return { updated: true };
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const hash = await repo.findPasswordHashById(userId);
  if (!hash) throw Errors.notFound('User not found');
  const ok = await bcrypt.compare(currentPassword, hash);
  if (!ok) throw Errors.badRequest('Current password is incorrect');
  const newHash = await bcrypt.hash(newPassword, 10);
  await repo.updatePasswordHash(userId, newHash);
  return { updated: true };
}

export async function listAddresses(userId) {
  return repo.findAddressesByUserId(userId);
}

export async function createAddress(userId, body) {
  return withTransaction(async (conn) => {
    if (!await repo.lockUserForAddressCreation(conn, userId)) throw Errors.notFound('User not found');
    const saved = await repo.findAddressesForUser(conn, userId);
    const existing = saved.find((row) => sameDeliveryAddress(row, body));
    if (existing) {
      if (body.isDefault && !existing.is_default) {
        await repo.clearDefaultAddresses(conn, userId);
        await repo.updateAddress(conn, existing.id, { isDefault: true });
      }
      return { id: String(existing.id), reused: true };
    }
    if (body.isDefault) await repo.clearDefaultAddresses(conn, userId);
    return { id: await repo.insertAddress(conn, userId, body), reused: false };
  });
}

export async function updateAddress(userId, addressId, body) {
  await withTransaction(async (conn) => {
    const existing = await repo.lockUserAddress(conn, addressId, userId);
    if (!existing) throw Errors.notFound('Address not found');
    if (body.isDefault) await repo.clearDefaultAddresses(conn, userId);
    await repo.updateAddress(conn, addressId, body);
  });
  return { updated: true };
}

export async function deleteAddress(userId, addressId) {
  const affected = await repo.deleteAddress(addressId, userId);
  if (affected === 0) throw Errors.notFound('Address not found');
  return { deleted: true };
}

export async function listAdminUsers(query) {
  const { page, limit, offset } = parsePagination(query);
  const q = typeof query.q === 'string' && query.q.trim() ? query.q.trim() : null;
  const role = typeof query.role === 'string' && query.role.trim() ? query.role.trim() : null;
  const status = typeof query.status === 'string' && ['ACTIVE', 'LOCKED'].includes(query.status) ? query.status : null;
  const scope = typeof query.scope === 'string' && ['customers', 'internal'].includes(query.scope) ? query.scope : null;
  const { rows, total } = await repo.findAdminUsers({ limit, offset, q, role, status, scope });
  return { rows, meta: { page, limit, total } };
}

export async function createAdminUser(req, { email, password, fullName, phone, roleId }) {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = phone ? normalizeVnPhone(phone) : null;
  const passwordHash = await bcrypt.hash(password, 10);

  return withTransaction(async (conn) => {
    const roleCode = await repo.findRoleCodeById(conn, roleId);
    if (!roleCode) throw Errors.badRequest('Vai trò không tồn tại');
    if (roleCode === 'ADMIN' || roleCode === 'CUSTOMER') {
      throw Errors.conflict('Chỉ được tạo trực tiếp tài khoản cho vai trò nhân sự nội bộ');
    }
    if (await findUserByEmail(conn, normalizedEmail)) {
      throw Errors.conflict('Email is already registered');
    }
    if (normalizedPhone && (await findUserByPhone(conn, normalizedPhone))) {
      throw Errors.conflict('Phone number is already registered');
    }
    const id = await insertUser(conn, {
      roleId,
      email: normalizedEmail,
      passwordHash,
      fullName: fullName.trim(),
      phone: normalizedPhone,
    });
    await audit(conn, req, 'USER_CREATE', 'user', id, { email: normalizedEmail, roleCode });
    return { id, email: normalizedEmail, fullName: fullName.trim(), role: roleCode };
  });
}

export async function updateAdminUser(req, targetUserId, { status, roleId }) {
  if (targetUserId === req.user.id && (status === 'LOCKED' || roleId)) {
    throw Errors.conflict('Cannot lock or change your own role');
  }
  await withTransaction(async (conn) => {
    if (roleId !== undefined) {
      const targetRoleCode = await repo.findRoleCodeById(conn, roleId);
      if (!targetRoleCode) throw Errors.badRequest('Role does not exist');
      if (targetRoleCode === 'ADMIN') {
        throw Errors.conflict('Không thể gán vai trò Quản trị viên (ADMIN)');
      }
    }
    const currentRoleCode = await repo.lockUserRoleCode(conn, targetUserId);
    if (!currentRoleCode) throw Errors.notFound('User not found');
    if (currentRoleCode === 'ADMIN') {
      throw Errors.conflict('Không thể khóa hoặc thay đổi vai trò của tài khoản Quản trị viên (ADMIN)');
    }
    await repo.updateUserStatusAndRole(conn, targetUserId, { status, roleId });
    await audit(conn, req, 'USER_UPDATE', 'user', targetUserId, { status, roleId });
  });
  return { updated: true };
}

export async function listRoles() {
  return repo.findAllRoles();
}

export async function listPermissions() {
  return repo.findAllPermissions();
}

export async function listRolePermissions(roleId) {
  return repo.findRolePermissions(roleId);
}

async function validateStaffPermissionIds(conn, permissionIds) {
  const ids = [...new Set(permissionIds)];
  if (ids.length) {
    const permitted = await repo.findPermissionsByIds(conn, ids);
    if (permitted.length !== ids.length) throw Errors.badRequest('Unknown permission');
    if (permitted.some((entry) => ['users.manage', 'settings.manage', 'ai.manage'].includes(entry.code))) {
      throw Errors.badRequest('This permission is reserved for administrators');
    }
  }
  return ids;
}

export async function createRole(req, { code, name, permissionIds = [] }) {
  const normalizedCode = code.trim().toUpperCase();
  if (normalizedCode === 'ADMIN' || normalizedCode === 'CUSTOMER') {
    throw Errors.conflict('Role code is reserved');
  }
  return withTransaction(async (conn) => {
    const existing = await repo.findRoleByCode(conn, normalizedCode);
    if (existing) throw Errors.conflict('Mã vai trò đã tồn tại');
    const ids = await validateStaffPermissionIds(conn, permissionIds);
    const id = await repo.insertRole(conn, { code: normalizedCode, name: name.trim() });
    if (ids.length) await repo.replaceRolePermissions(conn, id, ids);
    await audit(conn, req, 'ROLE_CREATE', 'role', id, { code: normalizedCode, name: name.trim(), permissionIds: ids });
    return { id, code: normalizedCode, name: name.trim() };
  });
}

export async function updateRolePermissions(req, roleId, permissionIds) {
  await withTransaction(async (conn) => {
    const roleCode = await repo.lockRoleCodeForUpdate(conn, roleId);
    if (!roleCode) throw Errors.notFound('Role not found');
    if (roleCode === 'ADMIN' || roleCode === 'CUSTOMER') throw Errors.conflict('This role cannot receive staff permissions');
    const ids = await validateStaffPermissionIds(conn, permissionIds);
    await repo.replaceRolePermissions(conn, roleId, ids);
    await audit(conn, req, 'ROLE_PERMISSIONS', 'role', roleId, { permissionIds: ids });
  });
  return { updated: true };
}
