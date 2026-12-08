import { getPool } from '../../config/db.js';

/**
 * Tìm người dùng theo email kèm mã vai trò.
 */
export async function findUserByEmail(conn, email) {
  const [rows] = await conn.query(
    `SELECT u.id, u.email, u.password_hash, u.full_name, u.status, u.role_id, r.code AS role_code
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.email = ?
     LIMIT 1`,
    [email],
  );
  return rows[0] || null;
}

/**
 * Kiểm tra số điện thoại đã tồn tại ở người dùng khác (so khớp các biến thể 0/84/+84).
 */
export async function findUserByPhone(conn, phone, excludeUserId = null) {
  const suffix = phone.slice(1);
  const [rows] = await conn.query(
    `SELECT id
     FROM users
     WHERE REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '.', '') IN (?, ?, ?)
       AND (? IS NULL OR id <> ?)
     LIMIT 1`,
    [phone, `84${suffix}`, `+84${suffix}`, excludeUserId, excludeUserId],
  );
  return rows[0] || null;
}

/**
 * Tìm thông tin vai trò theo mã code.
 */
export async function findRoleByCode(conn, code) {
  const [rows] = await conn.query('SELECT id, code FROM roles WHERE code = ? LIMIT 1', [code]);
  return rows[0] || null;
}

/**
 * Lấy danh sách mã quyền gắn với roleId.
 */
export async function findUserPermissions(conn, roleId) {
  const [rows] = await conn.query(
    `SELECT p.code
     FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ?`,
    [roleId],
  );
  return rows.map((r) => r.code);
}

/**
 * Tạo mới bản ghi người dùng ở trạng thái ACTIVE.
 */
export async function insertUser(conn, { roleId, email, passwordHash, fullName, phone }) {
  const [result] = await conn.query(
    `INSERT INTO users (role_id, email, password_hash, full_name, phone, status)
     VALUES (?, ?, ?, ?, ?, 'ACTIVE')`,
    [roleId, email, passwordHash, fullName, phone || null],
  );
  return String(result.insertId);
}

/**
 * Lưu hash refresh token mới vào cơ sở dữ liệu.
 */
export async function insertRefreshToken(conn, { userId, tokenHash, expiresAt }) {
  await conn.query(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
    [userId, tokenHash, expiresAt],
  );
}

/**
 * Khóa bản ghi refresh token theo hash để xoay vòng an toàn (FOR UPDATE).
 */
export async function lockRefreshToken(conn, tokenHash) {
  const [rows] = await conn.query(
    `SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at, u.status, u.role_id, r.code AS role_code
     FROM refresh_tokens rt
     JOIN users u ON u.id = rt.user_id
     JOIN roles r ON r.id = u.role_id
     WHERE rt.token_hash = ?
     LIMIT 1 FOR UPDATE`,
    [tokenHash],
  );
  return rows[0] || null;
}

/**
 * Thu hồi một refresh token theo ID.
 */
export async function revokeRefreshTokenById(conn, id) {
  await conn.query('UPDATE refresh_tokens SET revoked_at = NOW(3) WHERE id = ?', [id]);
}

/**
 * Thu hồi refresh token theo hash khi người dùng đăng xuất.
 */
export async function revokeRefreshTokenByHash(tokenHash) {
  await getPool().query(
    'UPDATE refresh_tokens SET revoked_at = NOW(3) WHERE token_hash = ? AND revoked_at IS NULL',
    [tokenHash],
  );
}

/**
 * Thu hồi toàn bộ refresh token đang hoạt động của người dùng (khi phát hiện tái sử dụng token).
 */
export async function revokeAllUserRefreshTokens(conn, userId) {
  await conn.query(
    'UPDATE refresh_tokens SET revoked_at = NOW(3) WHERE user_id = ? AND revoked_at IS NULL',
    [userId],
  );
}

/**
 * Lưu token đặt lại mật khẩu đã băm kèm thời điểm hết hạn.
 */
export async function insertPasswordResetToken(conn, { userId, tokenHash, expiresAt }) {
  await conn.query(
    'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
    [userId, tokenHash, expiresAt],
  );
}

/**
 * Khóa token đặt lại mật khẩu để kiểm tra và đánh dấu đã dùng trong transaction.
 */
export async function lockPasswordResetToken(conn, tokenHash) {
  const [rows] = await conn.query(
    `SELECT id, user_id, expires_at, used_at
     FROM password_reset_tokens
     WHERE token_hash = ?
     LIMIT 1 FOR UPDATE`,
    [tokenHash],
  );
  return rows[0] || null;
}

/**
 * Đánh dấu token đặt lại mật khẩu đã dùng và cập nhật mật khẩu mới.
 */
export async function markPasswordResetUsedAndUpdatePassword(conn, { resetId, userId, passwordHash }) {
  await conn.query('UPDATE password_reset_tokens SET used_at = NOW(3) WHERE id = ?', [resetId]);
  await conn.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
}
