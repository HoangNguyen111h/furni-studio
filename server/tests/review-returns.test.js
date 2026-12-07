import test from 'node:test';
import assert from 'node:assert/strict';
import { findCompletedOrderItemForReview } from '../src/modules/support/support.repository.js';

test('a completed order can be reviewed only when it has no effective return request', async () => {
  const orderItem = { order_id: '10', variant_id: '20', product_id: '30' };
  let activeReturns = [];
  const conn = {
    async query(sql, params) {
      if (sql.includes('FROM order_items oi')) {
        assert.deepEqual(params, ['40', '50']);
        assert.match(sql, /FOR UPDATE$/);
        return [[orderItem]];
      }
      assert.match(sql, /status <> 'REJECTED'/);
      assert.match(sql, /FOR UPDATE$/);
      return [activeReturns];
    },
  };

  assert.equal((await findCompletedOrderItemForReview('40', '50', conn))?.product_id, '30');
  activeReturns = [{ id: '60' }];
  assert.equal(await findCompletedOrderItemForReview('40', '50', conn), null);
});
