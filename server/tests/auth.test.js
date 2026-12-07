import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { closePool, getPool } from '../src/config/db.js';

function extractCookie(res, name) {
  const raw = res.headers.getSetCookie?.() || [];
  for (const c of raw) {
    if (c.startsWith(`${name}=`)) {
      return c.split(';')[0];
    }
  }
  return null;
}

describe('Auth Module: Validation & Full Lifecycle (Worst-Case -> Best-Case)', () => {
  let server;
  let baseUrl;
  let pool;
  const suffix = Date.now();
  const email = `auth-test-${suffix}@example.com`;
  let createdUserId = null;

  before(async () => {
    server = http.createServer(createApp());
    await new Promise((r) => server.listen(0, r));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
    if (env.db.host && env.db.user) {
      pool = getPool();
    }
  });

  after(async () => {
    if (pool && createdUserId) {
      await pool.query('DELETE FROM password_reset_tokens WHERE user_id = ?', [createdUserId]).catch(() => {});
      await pool.query('DELETE FROM refresh_tokens WHERE user_id = ?', [createdUserId]).catch(() => {});
      await pool.query('DELETE FROM users WHERE id = ?', [createdUserId]).catch(() => {});
    }
    await new Promise((r) => server.close(r));
    if (pool) await closePool();
  });

  const badBodies = [
    ['/auth/register', { email: 'bad-email', password: 'Password123', fullName: 'Test User' }, 'invalid email'],
    ['/auth/register', { email: 'a@b.com', password: '123', fullName: 'Test User' }, 'short password'],
    ['/auth/register', { email: 'a@b.com', password: '12345678', fullName: 'Test User' }, 'digits-only weak password'],
    ['/auth/register', { email: 'a@b.com', password: 'abcdefgh', fullName: 'Test User' }, 'letters-only weak password'],
    ['/auth/register', { email: 'a@b.com', password: 'Password123', fullName: 'Test User', phone: '0123456789' }, 'invalid VN phone prefix 01'],
    ['/auth/register', { email: 'a@b.com', password: 'Password123', fullName: 'Test User', phone: '+1234567890' }, 'non-VN phone +1'],
    ['/auth/register', { email: 'a@b.com', password: 'Password123', fullName: 'A' }, 'short fullName'],
    ['/auth/login', { email: 'bad', password: '123' }, 'invalid login email'],
    ['/auth/forgot-password', { email: 'bad' }, 'invalid forgot-password email'],
    ['/auth/reset-password', { token: 'short', newPassword: 'Password123' }, 'short reset token'],
    ['/auth/reset-password', { token: 'a'.repeat(32), newPassword: '123' }, 'short newPassword'],
    ['/auth/reset-password', { token: 'a'.repeat(32), newPassword: '12345678' }, 'digits-only newPassword'],
  ];

  for (const [path, body, label] of badBodies) {
    it(`returns 400 on POST ${path} (${label})`, async () => {
      const res = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      assert.equal(res.status, 400);
    });
  }

  it('returns 401 when calling /auth/refresh without cookie', async () => {
    const res = await fetch(`${baseUrl}/auth/refresh`, { method: 'POST' });
    assert.equal(res.status, 401);
  });

  it(
    'runs full TiDB auth lifecycle: register, duplicate 409, login, refresh rotation, reset password, logout',
    { skip: !env.db.host || !env.db.user },
    async () => {
      // 1. Register -> 201 + refresh_token cookie
      const regRes = await fetch(`${baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'Password123!', fullName: 'Auth Tester' }),
      });
      assert.equal(regRes.status, 201);
      const regJson = await regRes.json();
      createdUserId = regJson.data.user.id;
      assert.equal(regJson.data.user.role, 'CUSTOMER');
      const cookie1 = extractCookie(regRes, 'refresh_token');
      assert.ok(cookie1);

      // 2. Duplicate register -> 409
      const dupRes = await fetch(`${baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.toUpperCase(), password: 'Password123!', fullName: 'Dup' }),
      });
      assert.equal(dupRes.status, 409);

      // 3. Wrong password -> 401
      const wrongRes = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'WrongPassword' }),
      });
      assert.equal(wrongRes.status, 401);

      // 4. Refresh rotation -> 200 new cookie, old cookie rejected (401)
      const refRes = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { Cookie: cookie1 },
      });
      assert.equal(refRes.status, 200);
      const cookie2 = extractCookie(refRes, 'refresh_token');
      assert.ok(cookie2 && cookie2 !== cookie1);

      const replayRes = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { Cookie: cookie1 },
      });
      assert.equal(replayRes.status, 401);

      // 5. Forgot password (unknown email -> neutral 200 without token; valid -> devResetToken)
      const unknownForgot = await fetch(`${baseUrl}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: `nobody-${suffix}@example.com` }),
      });
      assert.equal(unknownForgot.status, 200);
      assert.equal((await unknownForgot.json()).data.devResetToken, undefined);

      const forgotRes = await fetch(`${baseUrl}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      assert.equal(forgotRes.status, 200);
      const resetToken = (await forgotRes.json()).data.devResetToken;
      assert.ok(resetToken);

      // 6. Invalid reset token -> 400
      const badReset = await fetch(`${baseUrl}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'x'.repeat(64), newPassword: 'NewPassword123!' }),
      });
      assert.equal(badReset.status, 400);

      // 7. Valid reset -> 200, revokes cookie2, old password fails, new password works, token single-use
      const okReset = await fetch(`${baseUrl}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, newPassword: 'NewPassword123!' }),
      });
      assert.equal(okReset.status, 200);

      assert.equal(
        (await fetch(`${baseUrl}/auth/refresh`, { method: 'POST', headers: { Cookie: cookie2 } })).status,
        401
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: resetToken, newPassword: 'AnotherPassword123!' }),
          })
        ).status,
        400
      );

      const newLogin = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'NewPassword123!' }),
      });
      assert.equal(newLogin.status, 200);
      const cookie3 = extractCookie(newLogin, 'refresh_token');

      // 8. Logout -> revokes cookie3
      const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
        method: 'POST',
        headers: { Cookie: cookie3 },
      });
      assert.equal(logoutRes.status, 200);
      assert.equal(
        (await fetch(`${baseUrl}/auth/refresh`, { method: 'POST', headers: { Cookie: cookie3 } })).status,
        401
      );
    }
  );
});
