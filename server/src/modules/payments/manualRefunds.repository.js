import { getPool } from '../../config/db.js';

/**
 * Lấy danh sách yêu cầu hoàn tiền thủ công của một khách hàng (giới hạn 100 bản ghi mới nhất).
 */
export async function listForCustomer(userId) {
  const [rows] = await getPool().query(
    `SELECT
       r.id, r.return_id, r.amount, r.gross_amount, r.fee_amount,
       r.fee_rate_bps, r.status, r.bank_name, r.bank_account_last4,
       r.beneficiary_name, r.created_at, o.id AS order_id
     FROM refunds r
     JOIN payments p ON p.id = r.payment_id
     JOIN orders o ON o.id = p.order_id
     WHERE o.user_id = ?
     ORDER BY r.id DESC
     LIMIT 100`,
    [userId],
  );
  return rows;
}

/**
 * Lấy danh sách toàn bộ yêu cầu hoàn tiền phục vụ nhân viên/quản trị viên có phân trang.
 */
export async function listForStaff({ limit = 20, offset = 0 } = {}) {
  const [[count]] = await getPool().query('SELECT COUNT(*) AS total FROM refunds');

  const [rows] = await getPool().query(
    `SELECT
       r.id, r.payment_id, r.return_id, r.amount, r.gross_amount,
       r.fee_amount, r.fee_rate_bps, r.status, r.reason, r.bank_name,
       r.bank_account_last4, r.beneficiary_name, r.external_ref,
       r.transfer_recorded_by, r.created_at, o.code AS order_code, p.provider
     FROM refunds r
     JOIN payments p ON p.id = r.payment_id
     JOIN orders o ON o.id = p.order_id
     ORDER BY r.id DESC
     LIMIT ? OFFSET ?`,
    [limit, offset],
  );

  return { rows, total: Number(count.total) };
}

/**
 * Khóa bi quan (FOR UPDATE) bản ghi hoàn tiền thuộc về khách hàng trong transaction
 * để tránh xung đột khi cập nhật thông tin ngân hàng hoặc trạng thái.
 */
export async function lockForCustomer(conn, id, userId) {
  const [rows] = await conn.query(
    `SELECT r.*, o.user_id
     FROM refunds r
     JOIN payments p ON p.id = r.payment_id
     JOIN orders o ON o.id = p.order_id
     WHERE r.id = ? AND o.user_id = ?
     FOR UPDATE`,
    [id, userId],
  );
  return rows[0];
}

/**
 * Khóa bi quan (FOR UPDATE) bản ghi hoàn tiền để nhân viên xử lý chuyển khoản an toàn.
 */
export async function lockForStaff(conn, id) {
  const [rows] = await conn.query(
    'SELECT * FROM refunds WHERE id = ? FOR UPDATE',
    [id],
  );
  return rows[0];
}
