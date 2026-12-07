import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOrderActivity } from '../src/modules/orders/orders.activity.js';

test('order activity continues through return receipt, transfer, and completed refund', () => {
  const at = (day) => `2026-12-${String(day).padStart(2, '0')}T09:00:00Z`;
  const activity = buildOrderActivity({
    history: [{ to_status: 'COMPLETED', created_at: at(1), reason: null, actor_name: 'Staff' }],
    returns: [{ id: 20, status: 'RESOLVED', created_at: at(2), updated_at: at(6) }],
    returnAudit: [
      { entity_id: '20', metadata_redacted: JSON.stringify({ to: 'APPROVED' }), created_at: at(3) },
      { entity_id: '20', metadata_redacted: { to: 'RECEIVED' }, created_at: at(4) },
      { entity_id: '20', metadata_redacted: { to: 'RESOLVED' }, created_at: at(6) },
    ],
    refunds: [{ id: 30, amount: '95000', created_at: at(4), transfer_recorded_at: at(5), verified_at: at(6) }],
  });
  assert.deepEqual(activity.map(({ kind, status }) => `${kind}:${status}`), [
    'ORDER:COMPLETED', 'RETURN:REQUESTED', 'RETURN:APPROVED', 'RETURN:RECEIVED',
    'REFUND:CREATED', 'REFUND:TRANSFER_RECORDED', 'RETURN:RESOLVED', 'REFUND:COMPLETED',
  ]);
  assert.equal(activity.find((event) => event.kind === 'REFUND').amount, '95000');
});

test('historical returns without audit records still show their current status once', () => {
  const activity = buildOrderActivity({ history: [],
    returns: [{ id: 7, status: 'REJECTED', created_at: '2026-12-01', updated_at: '2026-12-02' }],
    returnAudit: [], refunds: [] });
  assert.deepEqual(activity.map((event) => event.status), ['REQUESTED', 'REJECTED']);
});

test('immediately completed transfer shows one completion event', () => {
  const at = '2026-12-05T09:00:00Z';
  const activity = buildOrderActivity({ history: [], returns: [], returnAudit: [],
    refunds: [{ id: 30, amount: '95000', created_at: '2026-12-04T09:00:00Z', transfer_recorded_at: at, refunded_at: at }] });
  assert.deepEqual(activity.map(({ kind, status }) => `${kind}:${status}`), ['REFUND:CREATED', 'REFUND:COMPLETED']);
});
