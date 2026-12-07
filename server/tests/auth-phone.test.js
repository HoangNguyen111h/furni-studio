import test from 'node:test';
import assert from 'node:assert/strict';
import { registerSchema } from '../src/modules/auth/auth.schema.js';
import { updateProfileSchema } from '../src/modules/users/users.schema.js';
import { findUserByPhone } from '../src/modules/auth/auth.repository.js';

test('registration and profile updates store the same canonical phone for 0, 84 and +84', () => {
  const phones = ['0901 234 567', '84901234567', '+84-901-234-567'];
  for (const phone of phones) {
    assert.equal(registerSchema.parse({ fullName: 'Test User', email: 'test@example.com', password: 'Password123', phone }).phone, '0901234567');
    assert.equal(updateProfileSchema.parse({ phone }).phone, '0901234567');
  }
  assert.equal(updateProfileSchema.parse({ phone: '' }).phone, '');
  assert.equal(registerSchema.safeParse({ fullName: 'Test User', email: 'test@example.com', password: 'Password123', phone: '0123456789' }).success, false);
});

test('phone lookup finds legacy prefixes and excludes the user editing their own profile', async () => {
  const calls = [];
  const conn = { query: async (sql, params) => { calls.push({ sql, params }); return [[{ id: '42' }]]; } };
  assert.deepEqual(await findUserByPhone(conn, '0901234567', '7'), { id: '42' });
  assert.deepEqual(calls[0].params, ['0901234567', '84901234567', '+84901234567', '7', '7']);
  assert.match(calls[0].sql, /id <> \?/);
});
