import test from 'node:test';
import assert from 'node:assert/strict';
import { updateReturnStatusSchema } from '../src/modules/orders/orders.schema.js';
import { canTransitionReturn, canManageReturnStatus } from '../src/modules/orders/orders.service.js';
import { buildOrderActivity } from '../src/modules/orders/orders.activity.js';

test('return pickup must be arranged and completed before staff receives the goods', () => {
  assert.equal(canTransitionReturn('APPROVED', 'RECEIVED'), false);
  assert.equal(canTransitionReturn('APPROVED', 'PICKUP_REQUESTED'), true);
  assert.equal(canTransitionReturn('PICKUP_REQUESTED', 'PICKED_UP'), true);
  assert.equal(canTransitionReturn('PICKUP_REQUESTED', 'PICKUP_FAILED'), true);
  assert.equal(canTransitionReturn('PICKUP_FAILED', 'PICKUP_REQUESTED'), true);
  assert.equal(canTransitionReturn('PICKUP_FAILED', 'RECEIVED'), false);
  assert.equal(canTransitionReturn('PICKED_UP', 'RECEIVED'), true);
  assert.equal(canTransitionReturn('PICKED_UP', 'RESOLVED'), false);
  assert.equal(updateReturnStatusSchema.safeParse({ status: 'PICKUP_REQUESTED', carrier: 'GHN', trackingCode: 'GHN-1234' }).success, true);
});

test('order activity includes both carrier pickup milestones', () => {
  const activity = buildOrderActivity({ history: [], returns: [{ id: 7, status: 'PICKED_UP', created_at: '2026-12-01', updated_at: '2026-12-04' }], refunds: [], returnAudit: [
    { entity_id: '7', metadata_redacted: { to: 'APPROVED' }, created_at: '2026-12-02' },
    { entity_id: '7', metadata_redacted: { to: 'PICKUP_REQUESTED' }, created_at: '2026-12-03' },
    { entity_id: '7', metadata_redacted: { to: 'PICKED_UP' }, created_at: '2026-12-04' },
  ] });
  assert.deepEqual(activity.map(({ status }) => status), ['REQUESTED', 'APPROVED', 'PICKUP_REQUESTED', 'PICKED_UP']);
});

test('sales reviews requests, warehouse handles pickup and receipt, finance views only', () => {
  const sales = { role: 'SALES', permissions: ['returns.review', 'returns.view'] };
  const warehouse = { role: 'WAREHOUSE', permissions: ['returns.pickup', 'returns.receive', 'returns.view'] };
  const finance = { role: 'FINANCE', permissions: ['returns.view', 'payments.manage'] };
  assert.equal(canManageReturnStatus(sales, 'APPROVED'), true);
  assert.equal(canManageReturnStatus(sales, 'RECEIVED'), false);
  assert.equal(canManageReturnStatus(warehouse, 'APPROVED'), false);
  assert.equal(canManageReturnStatus(warehouse, 'PICKED_UP'), true);
  assert.equal(canManageReturnStatus(warehouse, 'RECEIVED'), true);
  assert.equal(canManageReturnStatus(finance, 'RECEIVED'), false);
});

test('failed pickup reason stays in the order timeline while the carrier is rescheduled', () => {
  const activity = buildOrderActivity({ history: [], returns: [{ id: 9, status: 'PICKUP_REQUESTED', created_at: '2026-12-01', updated_at: '2026-12-05' }], refunds: [], returnAudit: [
    { entity_id: '9', metadata_redacted: { to: 'APPROVED' }, created_at: '2026-12-02' },
    { entity_id: '9', metadata_redacted: { to: 'PICKUP_REQUESTED' }, created_at: '2026-12-03' },
    { entity_id: '9', metadata_redacted: { to: 'PICKUP_FAILED', note: 'Khách không có mặt khi shipper đến' }, created_at: '2026-12-04' },
    { entity_id: '9', metadata_redacted: { to: 'PICKUP_REQUESTED' }, created_at: '2026-12-05' },
  ] });
  assert.equal(activity.find((entry) => entry.status === 'PICKUP_FAILED').reason, 'Khách không có mặt khi shipper đến');
  assert.equal(activity.filter((entry) => entry.status === 'PICKUP_REQUESTED').length, 2);
});
