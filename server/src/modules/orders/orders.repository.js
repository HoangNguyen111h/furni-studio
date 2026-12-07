import { getPool } from '../../config/db.js';
import { findTabViews, markTabViewsSeen, UNSEEN_SINCE_BEGINNING } from '../../shared/tabViews.repository.js';
import { attachReviewImages } from '../media/attachments.repository.js';
import { createPendingRefund } from '../payments/refunds.repository.js';
import { buildOrderActivity } from './orders.activity.js';

export async function findOrderByIdempotency(db, userId, idempotencyKey) {
  const [rows] = await db.query(
    'SELECT id, code, status, total, request_hash FROM orders WHERE user_id = ? AND idempotency_key = ? LIMIT 1',
    [userId, idempotencyKey]
  );
  return rows[0] || null;
}

export async function findUserAddressById(db, addressId, userId) {
  const [rows] = await db.query('SELECT * FROM addresses WHERE id = ? AND user_id = ? LIMIT 1', [addressId, userId]);
  return rows[0] || null;
}

export async function findActiveVariantForOrder(conn, variantId) {
  const [rows] = await conn.query(
    `SELECT v.id, v.sku, v.selling_price, v.length_cm, v.width_cm, v.height_cm,
            p.name AS product_name, c.name AS color_name, m.name AS material_name
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     JOIN colors c ON c.id = v.color_id
     JOIN materials m ON m.id = v.material_id
     WHERE v.id = ? AND v.status = 'ACTIVE' AND p.status = 'ACTIVE'
     LIMIT 1`,
    [variantId]
  );
  return rows[0] || null;
}

export async function lockVariantAvailableStock(conn, variantId) {
  const [rows] = await conn.query(
    'SELECT GREATEST(0, COALESCE(on_hand, 0) - COALESCE(reserved, 0)) AS available_qty FROM inventories WHERE variant_id = ? LIMIT 1 FOR UPDATE',
    [variantId]
  );
  return rows[0] ? Number(rows[0].available_qty) : null;
}

export async function reserveInventoryForOrderItem(conn, { variantId, quantity }) {
  const [res] = await conn.query(
    'UPDATE inventories SET reserved = reserved + ? WHERE variant_id = ? AND on_hand - reserved >= ?',
    [quantity, variantId, quantity]
  );
  return res.affectedRows === 1;
}

export async function findInventorySnapshot(conn, variantId) {
  const [rows] = await conn.query('SELECT on_hand, reserved FROM inventories WHERE variant_id = ? LIMIT 1', [variantId]);
  return rows[0] || null;
}

export async function insertInventoryMovement(
  conn,
  { variantId, orderItemId, actorId, action, onHandDelta, reservedDelta, onHandAfter, reservedAfter, unitCost, eventKey }
) {
  await conn.query(
    'INSERT INTO inventory_movements (variant_id, order_item_id, actor_id, action, on_hand_delta, reserved_delta, on_hand_after, reserved_after, unit_cost, event_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [variantId, orderItemId, actorId, action, onHandDelta, reservedDelta, onHandAfter, reservedAfter, unitCost, eventKey]
  );
}

export async function insertOrder(conn, data) {
  const [result] = await conn.query(
    `INSERT INTO orders
     (user_id, code, status, payment_method, address_snapshot, shipping_method, subtotal, discount_total, shipping_fee, total, currency, expires_at, idempotency_key, request_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VND', ?, ?, ?)`,
    [
      data.userId,
      data.code,
      data.status,
      data.paymentMethod,
      JSON.stringify(data.addressSnapshot),
      data.shippingMethod,
      data.subtotal,
      data.discountTotal,
      data.shippingFee,
      data.total,
      data.expiresAt,
      data.idempotencyKey,
      data.requestHash,
    ]
  );
  return String(result.insertId);
}

export async function reserveCouponForOrder(conn, couponId, orderId, userId) {
  await conn.query("INSERT INTO coupon_redemptions (coupon_id, order_id, user_id, status) VALUES (?, ?, ?, 'RESERVED')", [
    couponId,
    orderId,
    userId,
  ]);
}

export async function insertOrderItem(conn, data) {
  const [result] = await conn.query(
    `INSERT INTO order_items
     (order_id, variant_id, sku_snapshot, name_snapshot, variant_snapshot, quantity, unit_price, discount_allocated, ai_session_id, visualization_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.orderId,
      data.variantId,
      data.skuSnapshot,
      data.nameSnapshot,
      JSON.stringify(data.variantSnapshot),
      data.quantity,
      data.unitPrice,
      data.discountAllocated,
      data.aiSessionId || null,
      data.visualizationId || null,
    ]
  );
  return String(result.insertId);
}

export async function insertOrderStatusHistory(conn, { orderId, actorId, fromStatus, toStatus, reason }) {
  await conn.query(
    'INSERT INTO order_status_history (order_id, actor_id, from_status, to_status, reason) VALUES (?, ?, ?, ?, ?)',
    [orderId, actorId, fromStatus, toStatus, reason ?? null]
  );
}

export async function insertOrderNotification(conn, { userId, orderId, type = 'ORDER_STATUS', title, body }) {
  await conn.query(
    'INSERT INTO notifications (user_id, type, title, body, order_id) VALUES (?, ?, ?, ?, ?)',
    [userId, type, title, body, orderId ?? null]
  );
}

export async function deletePurchasedCartItems(conn, userId, variantIds) {
  if (!variantIds.length) return;
  await conn.query(
    'DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id = ?) AND variant_id IN (?)',
    [userId, variantIds]
  );
}

export async function findOrderItemsByOrderId(conn, orderId) {
  const [rows] = await conn.query('SELECT * FROM order_items WHERE order_id = ? ORDER BY variant_id ASC', [orderId]);
  return rows;
}

export async function lockInventoryForVariant(conn, variantId) {
  const [rows] = await conn.query('SELECT * FROM inventories WHERE variant_id = ? FOR UPDATE', [variantId]);
  return rows[0] || null;
}

export async function shipInventoryItem(conn, variantId, quantity) {
  await conn.query('UPDATE inventories SET on_hand = on_hand - ?, reserved = reserved - ? WHERE variant_id = ?', [
    quantity,
    quantity,
    variantId,
  ]);
}

export async function updateOrderItemUnitCost(conn, orderItemId, avgUnitCost) {
  await conn.query('UPDATE order_items SET unit_cost_snapshot = ? WHERE id = ?', [avgUnitCost, orderItemId]);
}

export async function upsertShipmentShipping(conn, orderId) {
  await conn.query("INSERT INTO shipments (order_id, status, shipped_at) VALUES (?, 'SHIPPING', NOW(3)) ON DUPLICATE KEY UPDATE status = 'SHIPPING'", [
    orderId,
  ]);
}

export async function updateShipmentStatus(conn, orderId, status) {
  const sql =
    status === 'DELIVERED'
      ? "UPDATE shipments SET status = 'DELIVERED', delivered_at = NOW(3) WHERE order_id = ?"
      : 'UPDATE shipments SET status = ? WHERE order_id = ?';
  const params = status === 'DELIVERED' ? [orderId] : [status, orderId];
  await conn.query(sql, params);
}

export async function restockOnHandInventory(conn, variantId, quantity) {
  await conn.query('UPDATE inventories SET on_hand = on_hand + ? WHERE variant_id = ?', [quantity, variantId]);
}

export async function releaseReservedInventory(conn, variantId, quantity) {
  await conn.query('UPDATE inventories SET reserved = reserved - ? WHERE variant_id = ?', [quantity, variantId]);
}

export async function updateCouponRedemptionStatus(conn, orderId, status) {
  await conn.query("UPDATE coupon_redemptions SET status = ? WHERE order_id = ? AND status = 'RESERVED'", [status, orderId]);
}

export async function findLatestPaidPaymentForOrder(conn, orderId) {
  const [rows] = await conn.query("SELECT id, amount FROM payments WHERE order_id = ? AND status = 'PAID' ORDER BY id DESC LIMIT 1", [
    orderId,
  ]);
  return rows[0] || null;
}

export async function findAnyPaidPaymentForOrder(conn, orderId) {
  const [rows] = await conn.query("SELECT id FROM payments WHERE order_id = ? AND status = 'PAID' LIMIT 1", [orderId]);
  return rows[0] || null;
}

export async function insertPendingRefund(conn, options) {
  return createPendingRefund(conn, options);
}

export async function updateOrderStatusRow(conn, orderId, toStatus, completedAt) {
  await conn.query('UPDATE orders SET status = ?, completed_at = ? WHERE id = ?', [toStatus, completedAt, orderId]);
}

export async function findCustomerOrders(userId, { status, limit, offset }) {
  const pool = getPool();
  const where = status === 'RETURNS'
    ? `WHERE o.user_id = ? AND (EXISTS (SELECT 1 FROM return_requests rr WHERE rr.order_id = o.id)
      OR EXISTS (SELECT 1 FROM payments p JOIN refunds rf ON rf.payment_id = p.id
        WHERE p.order_id = o.id AND rf.return_id IS NULL))`
    : ['COMPLETED', 'DELIVERED'].includes(status)
      ? "WHERE o.user_id = ? AND o.status = ? AND NOT EXISTS (SELECT 1 FROM return_requests rr WHERE rr.order_id = o.id AND rr.status <> 'REJECTED')"
      : status ? 'WHERE o.user_id = ? AND o.status = ?' : 'WHERE o.user_id = ?';
  const params = status && status !== 'RETURNS' ? [userId, status] : [userId];

  const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM orders o ${where}`, params);
  const [rows] = await pool.query(
    `SELECT o.id, o.code, o.status, o.payment_method, o.shipping_method, o.total, o.currency, o.created_at,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
            (SELECT oi.name_snapshot FROM order_items oi WHERE oi.order_id = o.id ORDER BY oi.id LIMIT 1) AS first_item_name,
            (SELECT ma.public_id
             FROM order_items oi
             JOIN product_variants pv ON pv.id = oi.variant_id
             JOIN product_images pi ON pi.product_id = pv.product_id
             JOIN media_assets ma ON ma.id = pi.media_id AND ma.status = 'ACTIVE'
             WHERE oi.order_id = o.id
             ORDER BY oi.id ASC, (pi.variant_id = pv.id) DESC, pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
             LIMIT 1) AS first_item_image_public_id,
            (SELECT ma.version
             FROM order_items oi
             JOIN product_variants pv ON pv.id = oi.variant_id
             JOIN product_images pi ON pi.product_id = pv.product_id
             JOIN media_assets ma ON ma.id = pi.media_id AND ma.status = 'ACTIVE'
             WHERE oi.order_id = o.id
             ORDER BY oi.id ASC, (pi.variant_id = pv.id) DESC, pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
             LIMIT 1) AS first_item_image_version,
            (SELECT p.status FROM payments p WHERE p.order_id = o.id ORDER BY p.id DESC LIMIT 1) AS payment_status,
            (SELECT rr.status FROM return_requests rr WHERE rr.order_id = o.id ORDER BY rr.id DESC LIMIT 1) AS return_status,
            (SELECT rr.status FROM return_requests rr WHERE rr.order_id = o.id AND rr.status <> 'REJECTED' ORDER BY rr.id DESC LIMIT 1) AS active_return_status,
            (SELECT rf.status FROM refunds rf JOIN payments p ON p.id = rf.payment_id
             WHERE p.order_id = o.id ORDER BY rf.id DESC LIMIT 1) AS refund_status,
            CASE WHEN EXISTS (SELECT 1 FROM return_requests rr WHERE rr.order_id = o.id AND rr.status <> 'REJECTED')
              THEN 0 ELSE (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id
                AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.order_item_id = oi.id)) END AS unreviewed_count
     FROM orders o ${where}
     ORDER BY o.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return { rows, total: Number(countRow.total) };
}

const ORDER_TAB_STATUSES = [
  'PENDING_PAYMENT', 'PENDING_CONFIRMATION', 'CONFIRMED', 'PREPARING',
  'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED',
];

export async function findCustomerOrderTabCounts(userId, db = getPool()) {
  const views = await findTabViews(userId, db);
  const fields = [];
  const params = [];
  for (const status of ORDER_TAB_STATUSES) {
    const visibility = ['DELIVERED', 'COMPLETED'].includes(status)
      ? "AND NOT EXISTS (SELECT 1 FROM return_requests rr WHERE rr.order_id = o.id AND rr.status <> 'REJECTED')"
      : '';
    fields.push(`(SELECT COUNT(*) FROM orders o WHERE o.user_id = ? AND o.status = ?
      AND o.updated_at > ? ${visibility}) AS \`${status}\``);
    params.push(userId, status, views.get(`orders.${status}`) || UNSEEN_SINCE_BEGINNING);
  }
  fields.push(`(SELECT COUNT(*) FROM orders o WHERE o.user_id = ? AND (
    EXISTS (SELECT 1 FROM return_requests rr WHERE rr.order_id = o.id AND (
      rr.updated_at > ? OR EXISTS (SELECT 1 FROM refunds rf WHERE rf.return_id = rr.id AND rf.updated_at > ?)))
    OR EXISTS (SELECT 1 FROM payments p JOIN refunds rf ON rf.payment_id = p.id
      WHERE p.order_id = o.id AND rf.return_id IS NULL AND rf.updated_at > ?))) AS \`RETURNS\``);
  const returnsSeen = views.get('orders.RETURNS') || UNSEEN_SINCE_BEGINNING;
  params.push(userId, returnsSeen, returnsSeen, returnsSeen);
  const [rows] = await db.query(`SELECT ${fields.join(', ')}`, params);
  return Object.fromEntries(Object.entries(rows[0]).map(([key, value]) => [key, Number(value)]));
}

export async function markCustomerOrderTabSeen(userId, tab) {
  if (!ORDER_TAB_STATUSES.includes(tab) && tab !== 'RETURNS') return false;
  await markTabViewsSeen(userId, [`orders.${tab}`]);
  return true;
}

export async function findCustomerOrderById(orderId, userId) {
  const [rows] = await getPool().query('SELECT * FROM orders WHERE id = ? AND user_id = ? LIMIT 1', [orderId, userId]);
  return rows[0] || null;
}

export async function lockCustomerOrderById(conn, orderId, userId) {
  const [rows] = await conn.query('SELECT * FROM orders WHERE id = ? AND user_id = ? LIMIT 1 FOR UPDATE', [orderId, userId]);
  return rows[0] || null;
}

export async function findOrderDetails(orderId) {
  const pool = getPool();
  const [[items], [shipments], [payments], [history], [returns], [reviews], [refunds]] = await Promise.all([
    pool.query(
      `SELECT oi.*,
              (SELECT ma.public_id
               FROM product_variants pv
               JOIN product_images pi ON pi.product_id = pv.product_id
               JOIN media_assets ma ON ma.id = pi.media_id AND ma.status = 'ACTIVE'
               WHERE pv.id = oi.variant_id
               ORDER BY (pi.variant_id = pv.id) DESC, pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
               LIMIT 1) AS image_public_id,
              (SELECT ma.version
               FROM product_variants pv
               JOIN product_images pi ON pi.product_id = pv.product_id
               JOIN media_assets ma ON ma.id = pi.media_id AND ma.status = 'ACTIVE'
               WHERE pv.id = oi.variant_id
               ORDER BY (pi.variant_id = pv.id) DESC, pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
               LIMIT 1) AS image_version
       FROM order_items oi WHERE oi.order_id = ? ORDER BY oi.id`,
      [orderId]
    ),
    pool.query('SELECT carrier, tracking_code, status, shipped_at, delivered_at FROM shipments WHERE order_id = ?', [orderId]),
    pool.query('SELECT id, provider, merchant_ref, status, amount, paid_at FROM payments WHERE order_id = ? ORDER BY id DESC', [orderId]),
    pool.query(
      `SELECT h.from_status, h.to_status, h.reason, h.created_at, u.full_name AS actor_name
       FROM order_status_history h LEFT JOIN users u ON u.id = h.actor_id
       WHERE h.order_id = ? ORDER BY h.id`,
      [orderId]
    ),
    pool.query(`SELECT rr.id, rr.status, rr.reason, rr.reason_category, rr.refund_bank_name,
    rr.refund_bank_account_last4, rr.refund_beneficiary_name, rr.decision_note, rr.inspection_note,
      rr.pickup_carrier, rr.pickup_tracking_code, rr.pickup_requested_at, rr.picked_up_at, rr.pickup_failure_reason,
      rr.created_at, rr.updated_at, rr.resolved_at,
      (SELECT rf.status FROM refunds rf WHERE rf.return_id = rr.id ORDER BY rf.id DESC LIMIT 1) AS refund_status
      FROM return_requests rr WHERE rr.order_id = ? ORDER BY rr.id DESC`, [orderId]),
    pool.query('SELECT id, order_item_id, rating, status FROM reviews WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)', [orderId]),
    pool.query(`SELECT r.id, r.return_id, r.status, r.amount, r.created_at, r.transfer_recorded_at, r.verified_at, r.refunded_at
      FROM refunds r JOIN payments p ON p.id = r.payment_id WHERE p.order_id = ? ORDER BY r.id`, [orderId]),
  ]);
  const [returnAudit] = returns.length ? await pool.query(`SELECT al.entity_id, al.metadata_redacted, al.created_at,
    u.full_name AS actor_name FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_id
    WHERE al.entity_type = 'return' AND al.action = 'RETURN_STATUS' AND al.entity_id IN (?) ORDER BY al.id`,
    [returns.map((request) => String(request.id))]) : [[]];
  const [[proofs], [claimedItems]] = returns.length ? await Promise.all([pool.query(
    `SELECT ri.return_id, ri.media_id AS id FROM return_images ri
     JOIN return_requests rr ON rr.id = ri.return_id
     JOIN media_assets ma ON ma.id = ri.media_id AND ma.status = 'ACTIVE'
     WHERE rr.order_id = ? ORDER BY ri.sort_order, ri.id`, [orderId]
  ), pool.query(`SELECT ri.return_id, ri.order_item_id, ri.quantity FROM return_items ri
     JOIN return_requests rr ON rr.id = ri.return_id WHERE rr.order_id = ?`, [orderId])]) : [[[]], [[]]];
  return {
    items, shipment: shipments[0] || null, payments, history,
    activity: buildOrderActivity({ history, returns, refunds, returnAudit }),
    returns: returns.map((item) => ({ ...item,
      images: proofs.filter((image) => String(image.return_id) === String(item.id)),
      items: claimedItems.filter((claimed) => String(claimed.return_id) === String(item.id)),
    })),
    reviews: await attachReviewImages(reviews),
  };
}

export async function findAdminOrders({ status, q, limit, offset }) {
  const pool = getPool();
  const clauses = [];
  const params = [];
  if (status === 'RETURNS') {
    clauses.push("EXISTS (SELECT 1 FROM return_requests rr WHERE rr.order_id = o.id AND rr.status <> 'REJECTED')");
  } else if (status) {
    clauses.push('o.status = ?');
    params.push(status);
    if (status === 'COMPLETED') clauses.push("NOT EXISTS (SELECT 1 FROM return_requests rr WHERE rr.order_id = o.id AND rr.status <> 'REJECTED')");
  }
  if (q) {
    const term = `%${q}%`;
    clauses.push('(o.code LIKE ? OR u.full_name LIKE ? OR u.email LIKE ?)');
    params.push(term, term, term);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM orders o JOIN users u ON u.id = o.user_id ${where}`, params);
  const [rows] = await pool.query(
    `SELECT o.id, o.user_id, o.code, o.status, o.payment_method, o.shipping_method, o.total, o.created_at,
            u.full_name AS customer_name, u.email AS customer_email,
            (SELECT p.status FROM payments p WHERE p.order_id = o.id ORDER BY p.id DESC LIMIT 1) AS payment_status,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
            (SELECT rr.status FROM return_requests rr WHERE rr.order_id = o.id AND rr.status <> 'REJECTED' ORDER BY rr.id DESC LIMIT 1) AS active_return_status,
            (SELECT rf.status FROM refunds rf
              WHERE rf.return_id = (SELECT rr.id FROM return_requests rr
                WHERE rr.order_id = o.id AND rr.status <> 'REJECTED' ORDER BY rr.id DESC LIMIT 1)
              ORDER BY rf.id DESC LIMIT 1) AS refund_status
     FROM orders o JOIN users u ON u.id = o.user_id
     ${where}
     ORDER BY o.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const [[summary]] = await pool.query(
    `SELECT COALESCE(SUM(status IN ('PREPARING', 'SHIPPING')), 0) AS preparing_or_shipping,
            COALESCE(SUM(status = 'COMPLETED' AND NOT EXISTS (SELECT 1 FROM return_requests rr WHERE rr.order_id = orders.id AND rr.status <> 'REJECTED')), 0) AS completed
     FROM orders`
  );
  return {
    rows,
    total: Number(countRow.total),
    summary: {
      preparingOrShipping: Number(summary?.preparing_or_shipping || 0),
      completed: Number(summary?.completed || 0),
    },
  };
}

export async function findAdminOrderById(orderId) {
  const [rows] = await getPool().query(
    `SELECT o.*, u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
     FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ? LIMIT 1`,
    [orderId]
  );
  return rows[0] || null;
}

export async function lockOrderById(conn, orderId) {
  const [rows] = await conn.query('SELECT * FROM orders WHERE id = ? LIMIT 1 FOR UPDATE', [orderId]);
  return rows[0] || null;
}

export async function lockShippableOrder(conn, orderId) {
  const [rows] = await conn.query(
    "SELECT id FROM orders WHERE id = ? AND status IN ('SHIPPING', 'DELIVERY_FAILED', 'DELIVERED') FOR UPDATE",
    [orderId]
  );
  return rows[0] || null;
}

export async function updateShipmentTracking(conn, orderId, carrier, trackingCode) {
  const [result] = await conn.query('UPDATE shipments SET carrier = ?, tracking_code = ? WHERE order_id = ?', [
    carrier,
    trackingCode,
    orderId,
  ]);
  return result.affectedRows;
}

// Returns queries
export async function findCustomerReturns(userId) {
  const pool = getPool();
  const [rows] = await pool.query(`SELECT rr.id, rr.order_id, rr.reason, rr.reason_code,
    rr.reason_category, rr.customer_fee_rate_bps, rr.refund_bank_name, rr.refund_bank_account_last4,
    rr.refund_beneficiary_name, rr.decision_note, rr.inspection_note,
    rr.pickup_carrier, rr.pickup_tracking_code, rr.pickup_requested_at, rr.picked_up_at, rr.pickup_failure_reason, rr.status, rr.created_at,
    rr.resolved_at, o.code AS order_code, o.payment_method
    FROM return_requests rr JOIN orders o ON o.id = rr.order_id
    WHERE rr.user_id = ? ORDER BY rr.id DESC LIMIT 100`, [userId]);
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const [[items], [images]] = await Promise.all([
    pool.query(`SELECT ri.return_id, ri.order_item_id, ri.quantity, oi.name_snapshot, oi.sku_snapshot
      FROM return_items ri JOIN order_items oi ON oi.id = ri.order_item_id
      WHERE ri.return_id IN (?) ORDER BY ri.id`, [ids]),
    pool.query(`SELECT ri.return_id, ri.media_id AS id FROM return_images ri
      JOIN media_assets ma ON ma.id = ri.media_id AND ma.status = 'ACTIVE'
      WHERE ri.return_id IN (?) ORDER BY ri.sort_order, ri.id`, [ids]),
  ]);
  return rows.map((row) => ({ ...row,
    items: items.filter((item) => String(item.return_id) === String(row.id)),
    images: images.filter((image) => String(image.return_id) === String(row.id)),
  }));
}

export async function findOrderItemForReturn(conn, orderItemId, orderId) {
  const [rows] = await conn.query('SELECT id, quantity FROM order_items WHERE id = ? AND order_id = ?', [orderItemId, orderId]);
  return rows[0] || null;
}

export async function sumClaimedReturnQty(conn, orderItemId) {
  const [rows] = await conn.query(
    "SELECT COALESCE(SUM(ri.quantity), 0) AS quantity FROM return_items ri JOIN return_requests rr ON rr.id = ri.return_id WHERE ri.order_item_id = ? AND rr.status <> 'REJECTED'",
    [orderItemId]
  );
  return Number(rows[0].quantity);
}

export async function insertReturnRequest(conn, { orderId, userId, reason, reasonCode, reasonCategory, feeRateBps, refundBank }) {
  const [result] = await conn.query("INSERT INTO return_requests (order_id, user_id, reason, reason_code, reason_category, customer_fee_rate_bps, refund_bank_details_ciphertext, refund_bank_name, refund_bank_account_last4, refund_beneficiary_name, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'REQUESTED')", [
    orderId,
    userId,
    reason,
    reasonCode,
    reasonCategory,
    feeRateBps,
    refundBank.ciphertext,
    refundBank.bankName,
    refundBank.accountLast4,
    refundBank.accountHolder,
  ]);
  return String(result.insertId);
}

export async function insertReturnImage(conn, returnId, mediaId, sortOrder) {
  await conn.query('INSERT INTO return_images (return_id, media_id, sort_order) VALUES (?, ?, ?)', [returnId, mediaId, sortOrder]);
}

export async function findReturnImages(returnId) {
  const [rows] = await getPool().query(
    `SELECT ri.media_id AS id FROM return_images ri
     JOIN media_assets ma ON ma.id = ri.media_id AND ma.status = 'ACTIVE'
     WHERE ri.return_id = ? ORDER BY ri.sort_order, ri.id`, [returnId]);
  return rows;
}

export async function insertReturnItem(conn, { returnId, orderItemId, quantity }) {
  await conn.query('INSERT INTO return_items (return_id, order_item_id, quantity) VALUES (?, ?, ?)', [
    returnId,
    orderItemId,
    quantity,
  ]);
}

export async function findAdminReturns({ limit, offset }) {
  const [[count]] = await getPool().query('SELECT COUNT(*) AS total FROM return_requests');
  const [rows] = await getPool().query(
    `SELECT rr.id, rr.order_id, rr.user_id, rr.reason, rr.reason_code, rr.reason_category,
       rr.customer_fee_rate_bps, rr.refund_bank_name, rr.refund_bank_account_last4,
       rr.refund_beneficiary_name, rr.decision_note, rr.inspection_note,
       rr.pickup_carrier, rr.pickup_tracking_code, rr.pickup_requested_at, rr.picked_up_at, rr.pickup_failure_reason,
       rr.status, rr.created_at, rr.resolved_at, o.code AS order_code, u.full_name AS customer_name
     FROM return_requests rr
     JOIN orders o ON o.id = rr.order_id
     JOIN users u ON u.id = rr.user_id
     ORDER BY rr.id DESC LIMIT ? OFFSET ?`, [limit, offset]
  );
  return { rows, total: Number(count.total) };
}

export async function findAdminReturnById(id) {
  const pool = getPool();
  const [rows] = await pool.query(`SELECT rr.*, o.payment_method, o.code AS order_code,
    u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone,
    (SELECT COUNT(*) FROM payments p WHERE p.order_id = o.id AND p.status = 'PAID') AS has_paid_payment
    FROM return_requests rr JOIN orders o ON o.id = rr.order_id JOIN users u ON u.id = rr.user_id WHERE rr.id = ?`, [id]);
  if (!rows.length) return null;
  const [items] = await pool.query(
    'SELECT ri.*, oi.sku_snapshot, oi.unit_price, oi.variant_id FROM return_items ri JOIN order_items oi ON oi.id = ri.order_item_id WHERE ri.return_id = ?',
    [id]
  );
  const { refund_bank_details_ciphertext: _privateBank, ...request } = rows[0];
  const [refunds] = await pool.query('SELECT id, status, amount, gross_amount, fee_amount, bank_account_last4, external_ref, transfer_recorded_by FROM refunds WHERE return_id = ? LIMIT 1', [id]);
  return { ...request, items, refund: refunds[0] || null, images: await findReturnImages(id) };
}

export async function lockReturnById(conn, id) {
  const [rows] = await conn.query('SELECT * FROM return_requests WHERE id = ? FOR UPDATE', [id]);
  return rows[0] || null;
}

export async function findReturnItemsWithOrderInfo(conn, returnId) {
  const [items] = await conn.query(
    'SELECT ri.*, oi.variant_id, oi.unit_price, oi.discount_allocated, oi.quantity AS purchased_quantity FROM return_items ri JOIN order_items oi ON oi.id = ri.order_item_id WHERE ri.return_id = ? ORDER BY oi.variant_id ASC',
    [returnId]
  );
  return items;
}

export async function sumPriorReceivedReturnQty(conn, orderItemId) {
  const [rows] = await conn.query(
    "SELECT COALESCE(SUM(ri.quantity), 0) AS quantity FROM return_items ri JOIN return_requests rr ON rr.id = ri.return_id WHERE ri.order_item_id = ? AND rr.status IN ('RECEIVED', 'RESOLVED')",
    [orderItemId]
  );
  return BigInt(rows[0].quantity);
}

export async function updateReturnItemRestock(conn, itemId, quantity, refundAmount) {
  await conn.query('UPDATE return_items SET restock_quantity = ?, refund_amount = ? WHERE id = ?', [
    quantity,
    String(refundAmount),
    itemId,
  ]);
}

export async function findOrderPaymentMethod(conn, orderId) {
  const [rows] = await conn.query('SELECT payment_method FROM orders WHERE id = ?', [orderId]);
  return rows[0]?.payment_method || null;
}

export async function sumReturnRefundAmount(conn, returnId) {
  const [rows] = await conn.query('SELECT SUM(refund_amount) AS amount FROM return_items WHERE return_id = ?', [returnId]);
  return rows[0].amount;
}

export async function getReturnFeePercent(conn) {
  const [rows] = await conn.query("SELECT value_json FROM system_settings WHERE setting_key = 'return_customer_fee_percent'");
  return Number(rows[0]?.value_json ?? 5);
}

export async function hasUnresolvedRefundForReturn(conn, returnId) {
  const [rows] = await conn.query("SELECT id FROM refunds WHERE return_id = ? AND status <> 'COMPLETED' LIMIT 1", [returnId]);
  return rows.length > 0;
}

export async function updateReturnStatus(conn, id, status) {
  await conn.query('UPDATE return_requests SET status = ?, resolved_at = ? WHERE id = ?', [
    status,
    status === 'RESOLVED' ? new Date() : null,
    id,
  ]);
}
