import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { closePool } from '../src/config/db.js';
import { hasValidImageMagicBytes } from '../src/middleware/limits.js';
import { redactObject } from '../src/shared/logger.js';

test('hasValidImageMagicBytes validates JPEG, PNG, WebP and rejects invalid buffers', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'latin1');
  const invalid = Buffer.from('NOT_AN_IMAGE_BUFFER');

  assert.equal(hasValidImageMagicBytes(jpeg), true);
  assert.equal(hasValidImageMagicBytes(png), true);
  assert.equal(hasValidImageMagicBytes(webp), true);
  assert.equal(hasValidImageMagicBytes(invalid), false);
});

test('redactObject hides sensitive keys', () => {
  const redacted = redactObject({
    userId: '1',
    password: 'secret-value',
    accessToken: 'jwt-token',
    nested: { apiSecret: 'xyz', base64: 'AAAA' },
  });
  assert.equal(redacted.userId, '1');
  assert.equal(redacted.password, '[REDACTED]');
  assert.equal(redacted.accessToken, '[REDACTED]');
  assert.equal(redacted.nested.apiSecret, '[REDACTED]');
  assert.equal(redacted.nested.base64, '[REDACTED]');
});

test('GET /health returns 200 and X-Request-Id header', async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('x-request-id'));
    const body = await res.json();
    assert.equal(body.data.status, 'ok');
    assert.equal(typeof body.data.db.configured, 'boolean');

    const notFoundRes = await fetch(`http://127.0.0.1:${port}/api/v1/does-not-exist`);
    assert.equal(notFoundRes.status, 404);
    const errBody = await notFoundRes.json();
    assert.equal(errBody.error.code, 'NOT_FOUND');
    assert.ok(errBody.requestId);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await closePool();
  }
});
