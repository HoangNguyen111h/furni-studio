import { getPool } from '../../config/db.js';
import { UNSEEN_SINCE_BEGINNING } from '../../shared/tabViews.repository.js';

// Câu truy vấn đếm số mục cần xử lý phát sinh sau lần xem gần nhất của từng phân hệ
const QUERIES = {
  products: "SELECT COUNT(*) FROM products WHERE status = 'DRAFT' AND updated_at > ?",
  orders:
    "SELECT COUNT(*) FROM orders WHERE status IN ('PENDING_CONFIRMATION', 'DELIVERY_FAILED') AND updated_at > ?",
  returns:
    "SELECT COUNT(*) FROM return_requests WHERE status IN ('REQUESTED', 'APPROVED', 'PICKUP_REQUESTED', 'PICKUP_FAILED', 'PICKED_UP', 'RECEIVED') AND updated_at > ?",
  payments:
    "SELECT COUNT(*) FROM refunds WHERE status IN ('READY_TO_TRANSFER', 'TRANSFER_RECORDED') AND updated_at > ?",
  low_stock:
    'SELECT COUNT(*) FROM inventories WHERE on_hand - reserved <= low_stock_threshold AND updated_at > ?',
  stock_documents:
    "SELECT COUNT(*) FROM stock_documents WHERE status = 'DRAFT' AND updated_at > ?",
  support:
    "SELECT COUNT(*) FROM support_requests WHERE status IN ('OPEN', 'IN_PROGRESS') AND updated_at > ?",
};

/**
 * Đếm số lượng công việc tồn đọng mới trên các phân hệ mà người dùng có quyền truy cập;
 * trả về `NULL` cho các phân hệ không được cấp quyền.
 */
export async function findWorkCounts(allowedKeys, views, db = getPool()) {
  const entries = Object.entries(QUERIES);
  const fields = entries.map(
    ([key, query]) => `${allowedKeys.has(key) ? `(${query})` : 'NULL'} AS \`${key}\``
  );
  const params = entries
    .filter(([key]) => allowedKeys.has(key))
    .map(([key]) => views.get(`admin.${key}`) || UNSEEN_SINCE_BEGINNING);
  const [rows] = await db.query(`SELECT ${fields.join(', ')}`, params);
  return rows[0];
}
