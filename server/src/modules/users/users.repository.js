import { getPool } from '../../config/db.js';

/**
 * Lấy thông tin hồ sơ cơ bản và mã vai trò của người dùng theo ID.
 */
export async function findProfileById(userId) {
  const [rows] = await getPool().query(
    `SELECT u.id, u.email, u.full_name, u.phone, u.status, u.role_id, r.code AS role
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.id = ?
     LIMIT 1`,
    [userId],
  );
  return rows[0] || null;
}

/**
 * Cập nhật họ tên hoặc số điện thoại (chuỗi rỗng sẽ xóa số điện thoại về NULL).
 */
export async function updateProfile(userId, { fullName, phone }) {
  await getPool().query(
    `UPDATE users
     SET full_name = COALESCE(?, full_name),
         phone = CASE WHEN ? IS NULL THEN phone ELSE NULLIF(?, '') END
     WHERE id = ?`,
    [fullName ?? null, phone ?? null, phone ?? null, userId],
  );
}

/**
 * Lấy password_hash hiện tại của người dùng để đối chiếu khi đổi mật khẩu.
 */
export async function findPasswordHashById(userId) {
  const [rows] = await getPool().query('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [userId]);
  return rows[0]?.password_hash || null;
}

/**
 * Cập nhật password_hash mới cho người dùng.
 */
export async function updatePasswordHash(userId, passwordHash) {
  await getPool().query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
}

/**
 * Lấy danh sách địa chỉ giao hàng của người dùng, ưu tiên địa chỉ mặc định.
 */
export async function findAddressesByUserId(userId) {
  const [rows] = await getPool().query(
    'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
    [userId],
  );
  return rows;
}

/**
 * Khóa bản ghi user trong transaction để tránh tạo trùng địa chỉ đồng thời.
 */
export async function lockUserForAddressCreation(conn, userId) {
  const [rows] = await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
  return rows.length > 0;
}

/**
 * Lấy danh sách địa chỉ của người dùng trong transaction để kiểm tra trùng lặp.
 */
export async function findAddressesForUser(conn, userId) {
  const [rows] = await conn.query(
    `SELECT id, recipient_name, phone, province, district, ward, street_address, is_default
     FROM addresses
     WHERE user_id = ?
     ORDER BY is_default DESC, id DESC`,
    [userId],
  );
  return rows;
}

/**
 * Bỏ cờ mặc định trên tất cả địa chỉ hiện có của người dùng.
 */
export async function clearDefaultAddresses(conn, userId) {
  await conn.query('UPDATE addresses SET is_default = FALSE WHERE user_id = ?', [userId]);
}

/**
 * Thêm mới một địa chỉ giao hàng cho người dùng.
 */
export async function insertAddress(conn, userId, b) {
  const [result] = await conn.query(
    `INSERT INTO addresses (user_id, recipient_name, phone, province, district, ward, street_address, is_default)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, b.recipientName, b.phone, b.province, b.district || null, b.ward, b.streetAddress, Boolean(b.isDefault)],
  );
  return String(result.insertId);
}

/**
 * Khóa địa chỉ theo ID và userId để đảm bảo quyền sở hữu trước khi sửa.
 */
export async function lockUserAddress(conn, addressId, userId) {
  const [rows] = await conn.query(
    'SELECT id FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE',
    [addressId, userId],
  );
  return rows[0] || null;
}

/**
 * Cập nhật từng trường của địa chỉ giao hàng (giữ nguyên giá trị cũ nếu null).
 */
export async function updateAddress(conn, addressId, b) {
  await conn.query(
    `UPDATE addresses
     SET recipient_name = COALESCE(?, recipient_name),
         phone = COALESCE(?, phone),
         province = COALESCE(?, province),
         district = COALESCE(?, district),
         ward = COALESCE(?, ward),
         street_address = COALESCE(?, street_address),
         is_default = COALESCE(?, is_default)
     WHERE id = ?`,
    [
      b.recipientName ?? null,
      b.phone ?? null,
      b.province ?? null,
      b.district ?? null,
      b.ward ?? null,
      b.streetAddress ?? null,
      b.isDefault ?? null,
      addressId,
    ],
  );
}

/**
 * Xóa địa chỉ giao hàng thuộc sở hữu người dùng.
 */
export async function deleteAddress(addressId, userId) {
  const [result] = await getPool().query('DELETE FROM addresses WHERE id = ? AND user_id = ?', [addressId, userId]);
  return result.affectedRows;
}

/**
 * Tìm kiếm và phân trang danh sách tài khoản người dùng cho trang quản trị.
 */
export async function findAdminUsers({ limit, offset, q = null, role = null, status = null, scope = null }) {
  const clauses = [];
  const params = [];
  if (scope === 'customers') {
    clauses.push("r.code = 'CUSTOMER'");
  } else if (scope === 'internal') {
    clauses.push("r.code <> 'CUSTOMER'");
  }
  if (q) {
    const term = `%${q}%`;
    clauses.push('(u.email LIKE ? OR u.full_name LIKE ? OR u.phone LIKE ?)');
    params.push(term, term, term);
  }
  if (role) {
    clauses.push('r.code = ?');
    params.push(role);
  }
  if (status) {
    clauses.push('u.status = ?');
    params.push(status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [[count]] = await getPool().query(
    `SELECT COUNT(*) AS total FROM users u JOIN roles r ON r.id = u.role_id ${where}`,
    params,
  );
  const [rows] = await getPool().query(
    `SELECT u.id, u.email, u.full_name, u.phone, u.status, r.code AS role, u.created_at
     FROM users u
     JOIN roles r ON r.id = u.role_id
     ${where}
     ORDER BY u.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return { rows, total: Number(count.total) };
}

/**
 * Lấy mã code của vai trò theo ID.
 */
export async function findRoleCodeById(conn, roleId) {
  const [rows] = await conn.query('SELECT code FROM roles WHERE id = ? LIMIT 1', [roleId]);
  return rows[0]?.code || null;
}

/**
 * Khóa bản ghi user và lấy mã vai trò hiện tại để kiểm tra quy tắc bảo vệ ADMIN.
 */
export async function lockUserRoleCode(conn, userId) {
  const [rows] = await conn.query(
    `SELECT r.code AS role_code
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.id = ?
     LIMIT 1 FOR UPDATE`,
    [userId],
  );
  return rows[0]?.role_code || null;
}

/**
 * Cập nhật trạng thái hoặc vai trò của tài khoản người dùng.
 */
export async function updateUserStatusAndRole(conn, userId, { status, roleId }) {
  await conn.query(
    'UPDATE users SET status = COALESCE(?, status), role_id = COALESCE(?, role_id) WHERE id = ?',
    [status ?? null, roleId ?? null, userId],
  );
}

/**
 * Lấy toàn bộ danh sách vai trò sắp xếp theo ID.
 */
export async function findAllRoles() {
  const [rows] = await getPool().query('SELECT id, code, name FROM roles ORDER BY id');
  return rows;
}

/**
 * Tìm vai trò theo mã code trong transaction.
 */
export async function findRoleByCode(conn, code) {
  const [rows] = await conn.query('SELECT id FROM roles WHERE code = ? LIMIT 1', [code]);
  return rows[0] || null;
}

/**
 * Tạo mới một vai trò trong bảng roles.
 */
export async function insertRole(conn, { code, name }) {
  const [result] = await conn.query('INSERT INTO roles (code, name) VALUES (?, ?)', [code, name]);
  return String(result.insertId);
}

/**
 * Lấy toàn bộ danh sách quyền sắp xếp theo mã quyền.
 */
export async function findAllPermissions() {
  const [rows] = await getPool().query('SELECT id, code, name FROM permissions ORDER BY code');
  return rows;
}

/**
 * Lấy danh sách quyền đang gán cho một vai trò.
 */
export async function findRolePermissions(roleId) {
  const [rows] = await getPool().query(
    `SELECT p.id, p.code, p.name
     FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ?
     ORDER BY p.code`,
    [roleId],
  );
  return rows;
}

/**
 * Khóa bản ghi vai trò theo ID để cập nhật tập quyền an toàn.
 */
export async function lockRoleCodeForUpdate(conn, roleId) {
  const [rows] = await conn.query('SELECT code FROM roles WHERE id = ? FOR UPDATE', [roleId]);
  return rows[0]?.code || null;
}

/**
 * Lấy danh sách quyền theo mảng permissionIds để xác thực tồn tại và quyền hạn hợp lệ.
 */
export async function findPermissionsByIds(conn, permissionIds) {
  const [rows] = await conn.query('SELECT id, code FROM permissions WHERE id IN (?)', [permissionIds]);
  return rows;
}

/**
 * Thay thế toàn bộ tập quyền gán cho một vai trò.
 */
export async function replaceRolePermissions(conn, roleId, permissionIds) {
  await conn.query('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);
  for (const id of permissionIds) {
    await conn.query('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [roleId, id]);
  }
}
