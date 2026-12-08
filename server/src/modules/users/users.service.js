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

/**
 * Lấy thông tin hồ sơ người dùng kèm danh sách quyền theo vai trò.
 */
export async function getProfile(userId) {
  const user = await repo.findProfileById(userId);
  if (!user) throw Errors.notFound('User not found');
  const { role_id, ...profile } = user;
  return { ...profile, permissions: await findUserPermissions(getPool(), role_id) };
}

/**
 * Cập nhật thông tin hồ sơ cá nhân, kiểm tra trùng số điện thoại nếu có thay đổi.
 */
export async function updateProfile(userId, body) {
  if (body.phone) {
    const existing = await findUserByPhone(getPool(), body.phone, userId);
    if (existing) throw Errors.conflict('Phone number is already registered');
  }
  await repo.updateProfile(userId, body);
  return { updated: true };
}

/**
 * Đổi mật khẩu sau khi xác thực mật khẩu hiện tại bằng bcrypt.
 */
export async function changePassword(userId, { currentPassword, newPassword }) {
  const hash = await repo.findPasswordHashById(userId);
  if (!hash) throw Errors.notFound('User not found');
  const ok = await bcrypt.compare(currentPassword, hash);
  if (!ok) throw Errors.badRequest('Current password is incorrect');
  const newHash = await bcrypt.hash(newPassword, 10);
  await repo.updatePasswordHash(userId, newHash);
  return { updated: true };
}

/**
 * Liệt kê danh sách địa chỉ giao hàng của người dùng.
 */
export async function listAddresses(userId) {
  return repo.findAddressesByUserId(userId);
}

/**
 * Tạo địa chỉ mới hoặc tái sử dụng địa chỉ trùng lặp để tránh phình sổ địa chỉ.
 */
export async function createAddress(userId, body) {
  return withTransaction(async (conn) => {
    if (!await repo.lockUserForAddressCreation(conn, userId)) throw Errors.notFound('User not found');
    const saved = await repo.findAddressesForUser(conn, userId);
    const existing = saved.find((row) => sameDeliveryAddress(row, body));
    // Nếu địa chỉ đã tồn tại thì tái sử dụng thay vì tạo bản ghi trùng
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

/**
 * Cập nhật địa chỉ giao hàng và xử lý chuyển cờ mặc định nếu được chọn.
 */
export async function updateAddress(userId, addressId, body) {
  await withTransaction(async (conn) => {
    const existing = await repo.lockUserAddress(conn, addressId, userId);
    if (!existing) throw Errors.notFound('Address not found');
    if (body.isDefault) await repo.clearDefaultAddresses(conn, userId);
    await repo.updateAddress(conn, addressId, body);
  });
  return { updated: true };
}

/**
 * Xóa địa chỉ giao hàng của người dùng.
 */
export async function deleteAddress(userId, addressId) {
  const affected = await repo.deleteAddress(addressId, userId);
  if (affected === 0) throw Errors.notFound('Address not found');
  return { deleted: true };
}

/**
 * Liệt kê danh sách tài khoản người dùng cho trang quản trị với bộ lọc an toàn.
 */
export async function listAdminUsers(query) {
  const { page, limit, offset } = parsePagination(query);
  const q = typeof query.q === 'string' && query.q.trim() ? query.q.trim() : null;
  const role = typeof query.role === 'string' && query.role.trim() ? query.role.trim() : null;
  const status = typeof query.status === 'string' && ['ACTIVE', 'LOCKED'].includes(query.status) ? query.status : null;
  const scope = typeof query.scope === 'string' && ['customers', 'internal'].includes(query.scope) ? query.scope : null;
  const { rows, total } = await repo.findAdminUsers({ limit, offset, q, role, status, scope });
  return { rows, meta: { page, limit, total } };
}

/**
 * Tạo mới tài khoản nhân sự nội bộ (chặn tạo trực tiếp ADMIN hoặc CUSTOMER).
 */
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

/**
 * Cập nhật trạng thái khóa hoặc vai trò của tài khoản (bảo vệ tự khóa và tài khoản ADMIN).
 */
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

/**
 * Lấy danh sách tất cả vai trò trong hệ thống.
 */
export async function listRoles() {
  return repo.findAllRoles();
}

/**
 * Lấy danh sách tất cả quyền hạn khả dụng.
 */
export async function listPermissions() {
  return repo.findAllPermissions();
}

/**
 * Lấy danh sách quyền hiện tại của một vai trò.
 */
export async function listRolePermissions(roleId) {
  return repo.findRolePermissions(roleId);
}

async function validateStaffPermissionIds(conn, permissionIds) {
  const ids = [...new Set(permissionIds)];
  if (ids.length) {
    const permitted = await repo.findPermissionsByIds(conn, ids);
    if (permitted.length !== ids.length) throw Errors.badRequest('Unknown permission');
    // Ngăn gán các quyền quản trị tối cao cho vai trò nhân sự
    if (permitted.some((entry) => ['users.manage', 'settings.manage', 'ai.manage'].includes(entry.code))) {
      throw Errors.badRequest('This permission is reserved for administrators');
    }
  }
  return ids;
}

/**
 * Tạo vai trò nhân sự mới và gán tập quyền ban đầu (nếu có).
 */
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

/**
 * Cập nhật tập quyền cho vai trò nhân sự (không áp dụng cho ADMIN và CUSTOMER).
 */
export async function updateRolePermissions(req, roleId, permissionIds) {
  await withTransaction(async (conn) => {
    const roleCode = await repo.lockRoleCodeForUpdate(conn, roleId);
    if (!roleCode) throw Errors.notFound('Role not found');
    if (roleCode === 'ADMIN' || roleCode === 'CUSTOMER') {
      throw Errors.conflict('This role cannot receive staff permissions');
    }
    const ids = await validateStaffPermissionIds(conn, permissionIds);
    await repo.replaceRolePermissions(conn, roleId, ids);
    await audit(conn, req, 'ROLE_PERMISSIONS', 'role', roleId, { permissionIds: ids });
  });
  return { updated: true };
}
