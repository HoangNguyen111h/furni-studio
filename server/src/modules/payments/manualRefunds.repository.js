import { getPool } from '../../config/db.js';

export async function listForCustomer(userId) {
  const [rows] = await getPool().query(`SELECT r.id, r.return_id, r.amount, r.gross_amount, r.fee_amount,
    r.fee_rate_bps, r.status, r.bank_name, r.bank_account_last4, r.beneficiary_name, r.created_at, o.id AS order_id
    FROM refunds r JOIN payments p ON p.id = r.payment_id JOIN orders o ON o.id = p.order_id
    WHERE o.user_id = ? ORDER BY r.id DESC LIMIT 100`, [userId]);
  return rows;
}

export async function listForStaff({ limit = 20, offset = 0 } = {}) {
  const [[count]] = await getPool().query('SELECT COUNT(*) AS total FROM refunds');
  const [rows] = await getPool().query(`SELECT r.id, r.payment_id, r.return_id, r.amount, r.gross_amount,
    r.fee_amount, r.fee_rate_bps, r.status, r.reason, r.bank_name, r.bank_account_last4,
    r.beneficiary_name, r.external_ref, r.transfer_recorded_by, r.created_at,
    o.code AS order_code, p.provider
    FROM refunds r JOIN payments p ON p.id = r.payment_id JOIN orders o ON o.id = p.order_id
    ORDER BY r.id DESC LIMIT ? OFFSET ?`, [limit, offset]);
  return { rows, total: Number(count.total) };
}

export async function lockForCustomer(conn, id, userId) {
  const [rows] = await conn.query(`SELECT r.*, o.user_id FROM refunds r
    JOIN payments p ON p.id = r.payment_id JOIN orders o ON o.id = p.order_id
    WHERE r.id = ? AND o.user_id = ? FOR UPDATE`, [id, userId]);
  return rows[0];
}

export async function lockForStaff(conn, id) {
  const [rows] = await conn.query('SELECT * FROM refunds WHERE id = ? FOR UPDATE', [id]);
  return rows[0];
}
