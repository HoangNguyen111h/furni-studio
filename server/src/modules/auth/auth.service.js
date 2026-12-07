import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getPool } from '../../config/db.js';
import { env } from '../../config/env.js';
import { Errors } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { withTransaction } from '../../shared/transaction.js';
import * as repo from './auth.repository.js';
import { normalizeVnPhone } from '../../shared/phone.js';

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function signAccessToken(userId, roleCode, permissions) {
  if (!env.jwt.accessSecret) {
    throw Errors.internal('JWT access secret is not configured');
  }
  return jwt.sign({ sub: String(userId), role: roleCode, permissions }, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpiresIn,
  });
}

async function issueTokenPair(conn, { userId, roleId, roleCode }) {
  const permissions = await repo.findUserPermissions(conn, roleId);
  const accessToken = signAccessToken(userId, roleCode, permissions);
  const refreshToken = crypto.randomBytes(48).toString('hex');
  const refreshExpiresAt = new Date(Date.now() + env.jwt.refreshExpiresDays * 86400 * 1000);
  await repo.insertRefreshToken(conn, { userId, tokenHash: sha256(refreshToken), expiresAt: refreshExpiresAt });
  return { accessToken, refreshToken, refreshExpiresAt };
}

export async function register({ email, password, fullName, phone }) {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = phone ? normalizeVnPhone(phone) : null;
  const passwordHash = await bcrypt.hash(password, 10);

  return withTransaction(async (conn) => {
    const existing = await repo.findUserByEmail(conn, normalizedEmail);
    if (existing) {
      throw Errors.conflict('Email is already registered');
    }
    if (normalizedPhone && await repo.findUserByPhone(conn, normalizedPhone)) {
      throw Errors.conflict('Phone number is already registered');
    }

    const role = await repo.findRoleByCode(conn, 'CUSTOMER');
    if (!role) {
      throw Errors.internal('Default CUSTOMER role is missing; run migrations first');
    }

    const userId = await repo.insertUser(conn, {
      roleId: role.id,
      email: normalizedEmail,
      passwordHash,
      fullName: fullName.trim(),
      phone: normalizedPhone,
    });

    const tokens = await issueTokenPair(conn, { userId, roleId: role.id, roleCode: role.code });
    return {
      user: { id: userId, email: normalizedEmail, fullName: fullName.trim(), role: role.code, permissions: [] },
      ...tokens,
    };
  });
}

export async function login({ email, password }) {
  const pool = getPool();
  const normalizedEmail = email.trim().toLowerCase();

  const user = await repo.findUserByEmail(pool, normalizedEmail);
  if (!user) {
    throw Errors.unauthorized('Invalid email or password');
  }
  if (user.status !== 'ACTIVE') {
    throw Errors.forbidden('Account is locked or inactive');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    throw Errors.unauthorized('Invalid email or password');
  }

  const tokens = await issueTokenPair(pool, {
    userId: String(user.id),
    roleId: user.role_id,
    roleCode: user.role_code,
  });

  return {
    user: { id: String(user.id), email: user.email, fullName: user.full_name, role: user.role_code, permissions: await repo.findUserPermissions(pool, user.role_id) },
    ...tokens,
  };
}

export async function rotateRefreshToken(rawRefresh) {
  if (!rawRefresh) {
    throw Errors.unauthorized('Missing refresh token');
  }

  const tokenHash = sha256(rawRefresh);
  return withTransaction(async (conn) => {
    const tokenRow = await repo.lockRefreshToken(conn, tokenHash);
    if (!tokenRow) {
      throw Errors.unauthorized('Invalid refresh token');
    }
    if (tokenRow.revoked_at || new Date(tokenRow.expires_at) <= new Date()) {
      throw Errors.unauthorized('Refresh token expired or revoked');
    }
    if (tokenRow.status !== 'ACTIVE') {
      throw Errors.forbidden('Account is locked or inactive');
    }

    await repo.revokeRefreshTokenById(conn, tokenRow.id);
    return issueTokenPair(conn, {
      userId: String(tokenRow.user_id),
      roleId: tokenRow.role_id,
      roleCode: tokenRow.role_code,
    });
  });
}

export async function logout(rawRefresh) {
  if (!rawRefresh) return;
  await repo.revokeRefreshTokenByHash(sha256(rawRefresh));
}

export async function requestPasswordReset({ email }) {
  const pool = getPool();
  const normalizedEmail = email.trim().toLowerCase();
  const user = await repo.findUserByEmail(pool, normalizedEmail);
  if (!user || user.status !== 'ACTIVE') {
    // Neutral response prevents email enumeration
    return { accepted: true };
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await repo.insertPasswordResetToken(pool, {
    userId: user.id,
    tokenHash: sha256(rawToken),
    expiresAt,
  });

  // shortcut: no SMTP configured in MVP; return token only in non-production for dev/test
  logger.info('Password reset requested', { userId: String(user.id) });
  return env.isProd ? { accepted: true } : { accepted: true, devResetToken: rawToken };
}

export async function resetPassword({ token, newPassword }) {
  const tokenHash = sha256(token.trim());
  const passwordHash = await bcrypt.hash(newPassword, 10);

  await withTransaction(async (conn) => {
    const row = await repo.lockPasswordResetToken(conn, tokenHash);
    if (!row || row.used_at || new Date(row.expires_at) <= new Date()) {
      throw Errors.badRequest('Invalid or expired password reset token');
    }

    await repo.markPasswordResetUsedAndUpdatePassword(conn, {
      resetId: row.id,
      userId: row.user_id,
      passwordHash,
    });
    await repo.revokeAllUserRefreshTokens(conn, row.user_id);
  });

  return { reset: true };
}
