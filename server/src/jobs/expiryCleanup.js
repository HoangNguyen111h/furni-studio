import { getPool } from '../config/db.js';
import { logger } from '../shared/logger.js';
import { withTransaction } from '../shared/transaction.js';
import { changeOrderStatus } from '../modules/orders/orders.service.js';

/**
 * Cancel expired PENDING_PAYMENT online orders and release reserved inventory.
 */
export async function expireUnpaidOrders() {
  const pool = getPool();
  const [expired] = await pool.query(
    `SELECT id FROM orders
     WHERE status = 'PENDING_PAYMENT' AND expires_at IS NOT NULL AND expires_at <= NOW(3)
     LIMIT 50`
  );

  for (const row of expired) {
    try {
      await withTransaction(async (conn) => {
        const [orders] = await conn.query(
          "SELECT * FROM orders WHERE id = ? AND status = 'PENDING_PAYMENT' LIMIT 1 FOR UPDATE",
          [row.id]
        );
        if (orders.length === 0) return;

        await changeOrderStatus(conn, orders[0], 'CANCELLED', null, 'Payment expired');
      });
    } catch (err) {
      logger.error('Failed to expire order', { orderId: String(row.id), error: err.message });
    }
  }
}
