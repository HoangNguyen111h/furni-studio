import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDashboard } from '../src/modules/reports/dashboard.service.js';

test('dashboard combines orders and completed sales by day without treating pending orders as revenue', () => {
  const data = buildDashboard(7, [
    [{ completed_orders: 2, goods_revenue: '5000000' }],
    [{ amount: '2000000' }], [{ amount: '500000' }], [{ amount: '100000' }],
    [{ total_skus: 2, total_on_hand: 8, low_stock_skus: 1 }],
    [{ customers: 3, buyers: 1 }],
    [{ day: '2026-12-01', order_count: 4 }],
    [{ day: '2026-12-02', revenue: '3000000' }],
    [{ status: 'COMPLETED', count: 2 }], [], [], [],
  ]);
  assert.equal(data.sales.net_goods_revenue, '4500000');
  assert.equal(data.sales.gross_profit, '2600000');
  assert.deepEqual(data.overview.dailyRevenue, [
    { day: '2026-12-01', order_count: 4, revenue: '0', completed_revenue: '0' },
    { day: '2026-12-02', order_count: 0, revenue: '3000000', completed_revenue: '3000000' },
  ]);
});
