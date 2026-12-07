import test from 'node:test';
import assert from 'node:assert/strict';
import { requireRoles, requirePermission, requireAnyPermission } from '../src/middleware/permission.js';

function pass(middleware, user) {
  let result;
  middleware({ user }, null, (error) => { result = error || null; });
  return result;
}

test('internal roles enter only their permitted backend areas', () => {
  const finance = { role: 'FINANCE', permissions: ['payments.manage', 'returns.view'] };
  assert.equal(pass(requireRoles('ADMIN', 'STAFF'), finance), null);
  assert.equal(pass(requireAnyPermission('returns.manage', 'returns.view'), finance), null);
  assert.equal(pass(requirePermission('payments.manage'), finance), null);
  assert.equal(pass(requirePermission('returns.manage'), finance).statusCode, 403);
  assert.equal(pass(requirePermission('orders.manage'), finance).statusCode, 403);
  assert.equal(pass(requireRoles('ADMIN'), finance).statusCode, 403);
  assert.equal(pass(requireRoles('ADMIN', 'STAFF'), { role: 'CUSTOMER', permissions: [] }).statusCode, 403);
});
