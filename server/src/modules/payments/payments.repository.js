import { getPool } from '../../config/db.js';
import { createPendingRefund } from './refunds.repository.js';

export async function lockUserOrderById(conn, orderId, userId) {
  const [rows] = await conn.query('SELECT * FROM orders WHERE id = ? AND user_id = ? LIMIT 1 FOR UPDATE', [orderId, userId]);
  return rows[0] || null;
}

export async function findPendingVnpayPayment(conn, orderId) {
  const [rows] = await conn.query(
    "SELECT * FROM payments WHERE order_id = ? AND provider = 'vnpay' AND status = 'PENDING' ORDER BY id DESC LIMIT 1",
    [orderId]
  );
  return rows[0] || null;
}

export async function insertPendingVnpayPayment(conn, { orderId, merchantRef, amount }) {
  const [result] = await conn.query(
    "INSERT INTO payments (order_id, provider, merchant_ref, amount, currency, status) VALUES (?, 'vnpay', ?, ?, 'VND', 'PENDING')",
    [orderId, merchantRef, amount]
  );
  return String(result.insertId);
}

export async function findUserVnpayResultByRef(merchantRef, userId) {
  const [rows] = await getPool().query(
    'SELECT p.id AS payment_id, p.status AS payment_status, o.id AS order_id, o.status AS order_status FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.merchant_ref = ? AND o.user_id = ? LIMIT 1',
    [merchantRef, userId]
  );
  return rows[0] || null;
}

export async function findPaymentRefRow(conn, merchantRef) {
  const [rows] = await conn.query('SELECT id, order_id FROM payments WHERE merchant_ref = ? AND provider = ? LIMIT 1', [
    merchantRef,
    'vnpay',
  ]);
  return rows[0] || null;
}

export async function lockOrderById(conn, orderId) {
  const [rows] = await conn.query('SELECT * FROM orders WHERE id = ? LIMIT 1 FOR UPDATE', [orderId]);
  return rows[0] || null;
}

export async function lockPaymentById(conn, paymentId) {
  const [rows] = await conn.query('SELECT * FROM payments WHERE id = ? LIMIT 1 FOR UPDATE', [paymentId]);
  return rows[0] || null;
}

export async function markVnpayPaymentProcessed(conn, { paymentId, successful, transactionNo }) {
  await conn.query('UPDATE payments SET status = ?, provider_transaction_id = ?, paid_at = ? WHERE id = ?', [
    successful ? 'PAID' : 'FAILED',
    transactionNo,
    successful ? new Date() : null,
    paymentId,
  ]);
}

export async function insertPaymentEvent(conn, { paymentId, eventKey, payload }) {
  await conn.query(
    'INSERT INTO payment_events (payment_id, provider_event_key, verified, payload_redacted, processed_at) VALUES (?, ?, TRUE, ?, NOW(3))',
    [paymentId, eventKey, JSON.stringify(payload)]
  );
}

export async function findOrderItemsForReservation(conn, orderId) {
  const [items] = await conn.query('SELECT id, variant_id, quantity FROM order_items WHERE order_id = ? ORDER BY variant_id ASC', [
    orderId,
  ]);
  return items;
}

export async function lockInventoryStock(conn, variantId) {
  const [rows] = await conn.query('SELECT on_hand, reserved FROM inventories WHERE variant_id = ? LIMIT 1 FOR UPDATE', [variantId]);
  return rows[0] || null;
}

export async function markOrderConfirmedByPayment(conn, orderId, source) {
  await conn.query("UPDATE orders SET status = 'PENDING_CONFIRMATION' WHERE id = ?", [orderId]);
  await conn.query(
    "INSERT INTO order_status_history (order_id, from_status, to_status, reason) VALUES (?, 'PENDING_PAYMENT', 'PENDING_CONFIRMATION', ?)",
    [orderId, `VNPay ${source} verified`]
  );
}

export async function clearPurchasedCartItems(conn, userId, variantIds) {
  if (!variantIds.length) return;
  await conn.query('DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id = ?) AND variant_id IN (?)', [
    userId,
    variantIds,
  ]);
}

export async function cancelPendingOrderFromPayment(conn, orderId, reason) {
  await conn.query("UPDATE orders SET status = 'CANCELLED' WHERE id = ?", [orderId]);
  await conn.query("UPDATE coupon_redemptions SET status = 'RELEASED' WHERE order_id = ? AND status = 'RESERVED'", [orderId]);
  await conn.query(
    "INSERT INTO order_status_history (order_id, from_status, to_status, reason) VALUES (?, 'PENDING_PAYMENT', 'CANCELLED', ?)",
    [orderId, reason]
  );
}

export async function insertPendingRefund(conn, { paymentId, amount, reason }) {
  return createPendingRefund(conn, { paymentId, amount, reason });
}

export async function findAdminPayments({ limit, offset, q = null, status = null, provider = null }) {
  const clauses = [];
  const params = [];
  if (q) {
    const term = `%${q}%`;
    clauses.push('(merchant_ref LIKE ? OR CAST(order_id AS CHAR) LIKE ?)');
    params.push(term, term);
  }
  if (status) {
    clauses.push('status = ?');
    params.push(status);
  }
  if (provider) {
    clauses.push('provider = ?');
    params.push(provider);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [[count]] = await getPool().query(`SELECT COUNT(*) AS total FROM payments ${where}`, params);
  const [rows] = await getPool().query(`SELECT * FROM payments ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  return { rows, total: Number(count.total) };
}


export async function findCodPaymentByOrderId(conn, orderId) {
  const [rows] = await conn.query("SELECT id FROM payments WHERE order_id = ? AND provider = 'cod' LIMIT 1", [orderId]);
  return rows[0] || null;
}

export async function insertPaidCodPayment(conn, { orderId, merchantRef, amount }) {
  const [result] = await conn.query(
    "INSERT INTO payments (order_id, provider, merchant_ref, amount, currency, status, paid_at) VALUES (?, 'cod', ?, ?, 'VND', 'PAID', NOW(3))",
    [orderId, merchantRef, amount]
  );
  return String(result.insertId);
}

