import { getPool } from '../../config/db.js';

/**
 * Truy vấn song song toàn bộ chỉ số doanh thu, giá vốn, tồn kho, khách hàng
 * và biểu đồ phân tích trong `days` ngày gần nhất cho dashboard quản trị.
 */
export async function loadDashboard(days) {
  const db = getPool();
  // Tính số ngày lùi lại (gồm cả hôm nay) để đủ đúng cửa sổ `days` ngày
  const from = days - 1;
  const queries = [
    db.query(
      `SELECT COUNT(*) AS completed_orders,
              COALESCE(SUM(subtotal - discount_total), 0) AS goods_revenue
       FROM orders
       WHERE status = 'COMPLETED'`
    ),
    db.query(
      `SELECT COALESCE(SUM(oi.quantity * oi.unit_cost_snapshot), 0) AS amount
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.status = 'COMPLETED'`
    ),
    db.query(
      `SELECT COALESCE(SUM(r.amount), 0) AS amount
       FROM refunds r
       JOIN payments p ON p.id = r.payment_id
       JOIN orders o ON o.id = p.order_id
       WHERE r.status = 'COMPLETED' AND o.status = 'COMPLETED'`
    ),
    db.query(
      `SELECT COALESCE(SUM(ri.restock_quantity * oi.unit_cost_snapshot), 0) AS amount
       FROM return_items ri
       JOIN order_items oi ON oi.id = ri.order_item_id
       JOIN return_requests rr ON rr.id = ri.return_id
       JOIN orders o ON o.id = rr.order_id
       JOIN refunds r ON r.return_id = rr.id AND r.status = 'COMPLETED'
       WHERE o.status = 'COMPLETED'`
    ),
    db.query(
      `SELECT COUNT(*) AS total_skus,
              COALESCE(SUM(on_hand), 0) AS total_on_hand,
              COALESCE(SUM(reserved), 0) AS total_reserved,
              COALESCE(SUM(on_hand - reserved <= low_stock_threshold), 0) AS low_stock_skus
       FROM inventories`
    ),
    db.query(
      `SELECT COUNT(*) AS customers,
              (SELECT COUNT(DISTINCT user_id) FROM orders WHERE status = 'COMPLETED') AS buyers
       FROM users
       WHERE role_id IN (SELECT id FROM roles WHERE code = 'CUSTOMER')`
    ),
    db.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS order_count
       FROM orders
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY day
       ORDER BY day`,
      [from]
    ),
    db.query(
      `SELECT DATE_FORMAT(completed_at, '%Y-%m-%d') AS day,
              COALESCE(SUM(subtotal - discount_total), 0) AS revenue
       FROM orders
       WHERE status = 'COMPLETED' AND completed_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY day
       ORDER BY day`,
      [from]
    ),
    db.query(
      `SELECT status, COUNT(*) AS count
       FROM orders
       GROUP BY status
       ORDER BY count DESC`
    ),
    db.query(
      `SELECT COALESCE(pc.name, c.name) AS category_name,
              SUM(oi.quantity) AS units_sold,
              COALESCE(SUM(oi.quantity * oi.unit_price - oi.discount_allocated), 0) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id AND o.status = 'COMPLETED'
       JOIN product_variants pv ON pv.id = oi.variant_id
       JOIN products p ON p.id = pv.product_id
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories pc ON pc.id = c.parent_id
       GROUP BY COALESCE(pc.id, c.id), COALESCE(pc.name, c.name)
       ORDER BY revenue DESC
       LIMIT 8`
    ),
    db.query(
      `SELECT p.id, p.name, SUM(oi.quantity) AS units_sold,
              COALESCE(SUM(oi.quantity * oi.unit_price - oi.discount_allocated), 0) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id AND o.status = 'COMPLETED'
       JOIN product_variants pv ON pv.id = oi.variant_id
       JOIN products p ON p.id = pv.product_id
       GROUP BY p.id, p.name
       ORDER BY units_sold DESC, revenue DESC
       LIMIT 6`
    ),
    db.query(
      `SELECT payment_method, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total_amount
       FROM orders
       WHERE status = 'COMPLETED'
       GROUP BY payment_method`
    ),
  ];
  return (await Promise.all(queries)).map(([rows]) => rows);
}
