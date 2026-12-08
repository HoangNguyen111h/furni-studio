import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Errors } from '../shared/errors.js';
import { getPool } from '../config/db.js';

/**
 * Tách access token từ header `Authorization: Bearer <token>`.
 */
function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim();
}

/**
 * Giải mã và xác thực chữ ký JWT của access token.
 */
function verifiedPayload(token) {
  try {
    return jwt.verify(token, env.jwt.accessSecret);
  } catch {
    throw Errors.unauthorized('Invalid or expired access token');
  }
}

/**
 * Truy vấn thông tin người dùng, vai trò và danh sách quyền hiện tại từ DB
 * để đảm bảo tài khoản chưa bị khóa hoặc thay đổi quyền sau khi cấp token.
 */
async function currentUser(payload) {
  const [rows] = await getPool().query(
    `SELECT u.status, r.code AS role, p.code AS permission
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN role_permissions rp ON rp.role_id = r.id
     LEFT JOIN permissions p ON p.id = rp.permission_id
     WHERE u.id = ?`,
    [String(payload.sub)],
  );

  if (!rows.length || rows[0].status !== 'ACTIVE') {
    throw Errors.unauthorized('Account is unavailable');
  }

  return {
    id: String(payload.sub),
    role: rows[0].role,
    permissions: rows.map((row) => row.permission).filter(Boolean),
  };
}

/**
 * Middleware bắt buộc đăng nhập: từ chối request nếu thiếu hoặc sai access token.
 */
export async function authenticate(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next(Errors.unauthorized('Missing access token'));
  }

  if (!env.jwt.accessSecret) {
    return next(Errors.internal('JWT access secret is not configured'));
  }

  try {
    const payload = verifiedPayload(token);
    req.user = await currentUser(payload);
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Middleware xác thực tùy chọn: cho phép khách vãng lai (`req.user = null`)
 * khi không gửi token, nhưng vẫn báo lỗi nếu client gửi token không hợp lệ.
 */
export async function optionalAuthenticate(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token || !env.jwt.accessSecret) {
    req.user = null;
    return next();
  }

  try {
    const payload = verifiedPayload(token);
    req.user = await currentUser(payload);
  } catch (err) {
    return next(err);
  }
  return next();
}
