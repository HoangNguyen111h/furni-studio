import { env } from '../../config/env.js';
import { sendCreated, sendSuccess } from '../../shared/response.js';
import * as service from './auth.service.js';

const REFRESH_COOKIE = 'refresh_token';

/**
 * Gắn refresh token vào HttpOnly cookie giới hạn đường dẫn `/api/v1/auth`.
 */
function setRefreshCookie(res, token, expiresAt) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    // Production dùng cross-site cookie (none), dev dùng lax để test trên localhost
    sameSite: env.isProd ? 'none' : 'lax',
    expires: expiresAt,
    path: '/api/v1/auth',
  });
}

/**
 * Xử lý đăng ký tài khoản khách hàng mới và cấp cặp access/refresh token.
 */
export async function register(req, res, next) {
  try {
    const result = await service.register(req.body);
    setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    return sendCreated(res, { user: result.user, accessToken: result.accessToken });
  } catch (err) {
    return next(err);
  }
}

/**
 * Xử lý đăng nhập bằng email/mật khẩu và thiết lập refresh cookie.
 */
export async function login(req, res, next) {
  try {
    const result = await service.login(req.body);
    setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    return sendSuccess(res, { user: result.user, accessToken: result.accessToken });
  } catch (err) {
    return next(err);
  }
}

/**
 * Xoay vòng refresh token từ cookie và trả về access token mới.
 */
export async function refresh(req, res, next) {
  try {
    const result = await service.rotateRefreshToken(req.cookies?.[REFRESH_COOKIE]);
    setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    return sendSuccess(res, { accessToken: result.accessToken });
  } catch (err) {
    return next(err);
  }
}

/**
 * Đăng xuất, thu hồi refresh token trong DB và xóa cookie phía client.
 */
export async function logout(req, res, next) {
  try {
    await service.logout(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, {
      path: '/api/v1/auth',
      httpOnly: true,
      secure: env.isProd,
      sameSite: env.isProd ? 'none' : 'lax',
    });
    return sendSuccess(res, { loggedOut: true });
  } catch (err) {
    return next(err);
  }
}

/**
 * Tiếp nhận yêu cầu quên mật khẩu và tạo token đặt lại mật khẩu.
 */
export async function forgotPassword(req, res, next) {
  try {
    return sendSuccess(res, await service.requestPasswordReset(req.body));
  } catch (err) {
    return next(err);
  }
}

/**
 * Đặt lại mật khẩu mới bằng token hợp lệ từ email.
 */
export async function resetPassword(req, res, next) {
  try {
    return sendSuccess(res, await service.resetPassword(req.body));
  } catch (err) {
    return next(err);
  }
}
