import test from 'node:test';
import assert from 'node:assert/strict';
import { findWorkCounts } from '../src/modules/reports/workQueue.repository.js';
import { findCustomerOrderTabCounts } from '../src/modules/orders/orders.repository.js';
import { markTabViewsSeen } from '../src/shared/tabViews.repository.js';

test('admin badge counts only accessible work updated since the viewer last opened the tab', async () => {
  const seen = new Date('2026-12-01T00:00:00.000Z');
  const db = { async query(sql, params) {
    assert.equal((sql.match(/\?/g) || []).length, params.length);
    assert.match(sql, /products WHERE status = 'DRAFT' AND updated_at > \?/);
    assert.match(sql, /NULL AS `payments`/);
    assert.deepEqual(params, [seen]);
    return [[{ products: 2, payments: null }]];
  } };
  const counts = await findWorkCounts(new Set(['products']), new Map([['admin.products', seen]]), db);
  assert.equal(counts.products, 2);
  assert.equal(counts.payments, null);
});

test('customer order tabs count new returns and refund changes without counting older status rows', async () => {
  const seen = new Date('2026-12-02T00:00:00.000Z');
  let queries = 0;
  const db = { async query(sql, params) {
    queries += 1;
    if (queries === 1) {
      assert.deepEqual(params, ['7']);
      return [[{ tab_key: 'orders.RETURNS', last_seen_at: seen }]];
    }
    assert.equal((sql.match(/\?/g) || []).length, params.length);
    assert.match(sql, /AS `RETURNS`/);
    assert.match(sql, /rf\.updated_at > \?/);
    assert.deepEqual(params.slice(-4), ['7', seen, seen, seen]);
    return [[{ RETURNS: 1, COMPLETED: 0 }]];
  } };
  assert.deepEqual(await findCustomerOrderTabCounts('7', db), { RETURNS: 1, COMPLETED: 0 });
});

test('marking multiple admin queues as seen uses one write for the current user', async () => {
  const db = { async query(sql, params) {
    assert.match(sql, /ON DUPLICATE KEY UPDATE last_seen_at = GREATEST/);
    assert.deepEqual(params, ['7', 'admin.low_stock', '7', 'admin.stock_documents']);
  } };
  await markTabViewsSeen('7', ['admin.low_stock', 'admin.stock_documents'], db);
});
