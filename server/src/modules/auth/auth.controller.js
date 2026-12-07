import { env } from '../../config/env.js';
import { sendCreated, sendSuccess } from '../../shared/response.js';
import * as service from './auth.service.js';

const REFRESH_COOKIE = 'refresh_token';

function setRefreshCookie(res, token, expiresAt) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'none' : 'lax',
    expires: expiresAt,
    path: '/api/v1/auth',
  });
}

export async function register(req, res, next) {
  try {
    const result = await service.register(req.body);
    setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    return sendCreated(res, { user: result.user, accessToken: result.accessToken });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const result = await service.login(req.body);
    setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    return sendSuccess(res, { user: result.user, accessToken: result.accessToken });
  } catch (err) {
    return next(err);
  }
}

export async function refresh(req, res, next) {
  try {
    const result = await service.rotateRefreshToken(req.cookies?.[REFRESH_COOKIE]);
    setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    return sendSuccess(res, { accessToken: result.accessToken });
  } catch (err) {
    return next(err);
  }
}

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

export async function forgotPassword(req, res, next) {
  try {
    return sendSuccess(res, await service.requestPasswordReset(req.body));
  } catch (err) {
    return next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    return sendSuccess(res, await service.resetPassword(req.body));
  } catch (err) {
    return next(err);
  }
}
