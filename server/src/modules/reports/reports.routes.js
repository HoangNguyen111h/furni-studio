import { Router } from 'express';
import { getPool } from '../../config/db.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermission, requireRoles } from '../../middleware/permission.js';
import { sendSuccess } from '../../shared/response.js';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { dashboard } from './dashboard.controller.js';

/** Router báo cáo thống kê dành cho quản trị viên/nhân viên có quyền `reports.view`. */
const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'STAFF'), requirePermission('reports.view'));

router.get(
  '/dashboard',
  validate({
    query: z.object({
      days: z.coerce
        .number()
        .int()
        .refine((day) => [7, 14, 30].includes(day))
        .default(14),
    }),
  }),
  dashboard
);

router.get('/sales', async (_req, res, next) => {
  try {
    const pool = getPool();
    const [[orders], [cost], [refunds], [returnedCost]] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) AS completed_orders,
                COALESCE(SUM(subtotal - discount_total), 0) AS goods_revenue,
                COALESCE(SUM(shipping_fee), 0) AS shipping_revenue
         FROM orders
         WHERE status = 'COMPLETED'`
      ),
      pool.query(
        `SELECT COALESCE(SUM(oi.quantity * oi.unit_cost_snapshot), 0) AS cost_of_goods
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status = 'COMPLETED'`
      ),
      pool.query(
        `SELECT COALESCE(SUM(r.amount), 0) AS completed_refunds
         FROM refunds r
         JOIN payments p ON p.id = r.payment_id
         JOIN orders o ON o.id = p.order_id
         WHERE r.status = 'COMPLETED' AND o.status = 'COMPLETED'`
      ),
      pool.query(
        `SELECT COALESCE(SUM(ri.restock_quantity * oi.unit_cost_snapshot), 0) AS returned_cost
         FROM return_items ri
         JOIN order_items oi ON oi.id = ri.order_item_id
         JOIN return_requests rr ON rr.id = ri.return_id
         JOIN orders o ON o.id = rr.order_id
         JOIN refunds r ON r.return_id = rr.id AND r.status = 'COMPLETED'
         WHERE o.status = 'COMPLETED'`
      ),
    ]);
    const gross = BigInt(orders[0].goods_revenue);
    const returned = BigInt(refunds[0].completed_refunds);
    // Trừ giá vốn của hàng hoàn đã nhập kho lại để tránh đội chi phí giá vốn
    const netCost = BigInt(cost[0].cost_of_goods) - BigInt(returnedCost[0].returned_cost);
    return sendSuccess(res, {
      completed_orders: orders[0].completed_orders,
      gross_revenue: String(gross),
      net_goods_revenue: String(gross - returned),
      shipping_revenue: orders[0].shipping_revenue,
      completed_refunds: refunds[0].completed_refunds,
      cost_of_goods: String(netCost),
      gross_profit: String(gross - returned - netCost),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/inventory', async (_req, res, next) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT COUNT(*) AS total_skus,
              COALESCE(SUM(on_hand), 0) AS total_on_hand,
              COALESCE(SUM(reserved), 0) AS total_reserved,
              SUM(CASE WHEN on_hand - reserved <= low_stock_threshold THEN 1 ELSE 0 END) AS low_stock_skus
       FROM inventories`
    );
    return sendSuccess(res, rows[0]);
  } catch (err) {
    return next(err);
  }
});

router.get('/ai', async (_req, res, next) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT operation, status, COUNT(*) AS call_count,
              COALESCE(SUM(image_count), 0) AS total_images,
              COALESCE(SUM(estimated_cost_usd), 0) AS total_estimated_cost_usd
       FROM ai_usage_logs
       GROUP BY operation, status`
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

router.get('/customers', async (_req, res, next) => {
  try {
    const [[counts], [buyers]] = await Promise.all([
      getPool().query(
        "SELECT COUNT(*) AS customers FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'CUSTOMER'"
      ),
      getPool().query("SELECT COUNT(DISTINCT user_id) AS buyers FROM orders WHERE status = 'COMPLETED'"),
    ]);
    return sendSuccess(res, { customers: counts[0].customers, buyers: buyers[0].buyers });
  } catch (err) {
    return next(err);
  }
});

router.get('/vouchers', async (_req, res, next) => {
  try {
    const [rows] = await getPool().query(
      `SELECT c.code, COUNT(cr.id) AS uses
       FROM coupons c
       LEFT JOIN coupon_redemptions cr ON cr.coupon_id = c.id AND cr.status = 'USED'
       GROUP BY c.id, c.code
       ORDER BY uses DESC
       LIMIT 100`
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

router.get('/overview', async (req, res, next) => {
  try {
    const pool = getPool();
    const daysParam = Number.parseInt(req.query.days, 10);
    const days = [7, 14, 30].includes(daysParam) ? daysParam : 14;

    const [
      [dailyRows],
      [statusRows],
      [categoryRows],
      [topProducts],
      [paymentMethodRows],
      [voucherRows],
    ] = await Promise.all([
      pool.query(
        `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day,
                COUNT(*) AS order_count,
                COALESCE(SUM(CASE WHEN status <> 'CANCELLED' THEN total ELSE 0 END), 0) AS revenue,
                COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN total ELSE 0 END), 0) AS completed_revenue
         FROM orders
         WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
         GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
         ORDER BY day ASC`,
        [days - 1]
      ),
      pool.query(
        `SELECT status, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total_amount
         FROM orders
         GROUP BY status
         ORDER BY count DESC`
      ),
      pool.query(
        `SELECT COALESCE(pc.name, c.name) AS category_name,
                COALESCE(SUM(oi.quantity), 0) AS units_sold,
                COALESCE(SUM(oi.quantity * oi.unit_price - oi.discount_allocated), 0) AS revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id AND o.status <> 'CANCELLED'
         JOIN product_variants pv ON pv.id = oi.variant_id
         JOIN products p ON p.id = pv.product_id
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN categories pc ON pc.id = c.parent_id
         GROUP BY COALESCE(pc.id, c.id), COALESCE(pc.name, c.name)
         ORDER BY revenue DESC
         LIMIT 8`
      ),
      pool.query(
        `SELECT p.id, p.name,
                COALESCE(SUM(oi.quantity), 0) AS units_sold,
                COALESCE(SUM(oi.quantity * oi.unit_price - oi.discount_allocated), 0) AS revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id AND o.status <> 'CANCELLED'
         JOIN product_variants pv ON pv.id = oi.variant_id
         JOIN products p ON p.id = pv.product_id
         GROUP BY p.id, p.name
         ORDER BY units_sold DESC, revenue DESC
         LIMIT 6`
      ),
      pool.query(
        `SELECT payment_method, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total_amount
         FROM orders
         WHERE status <> 'CANCELLED'
         GROUP BY payment_method`
      ),
      pool.query(
        `SELECT c.code, COUNT(cr.id) AS uses
         FROM coupons c
         LEFT JOIN coupon_redemptions cr ON cr.coupon_id = c.id AND cr.status IN ('RESERVED', 'USED')
         GROUP BY c.id, c.code
         ORDER BY uses DESC
         LIMIT 6`
      ),
    ]);

    return sendSuccess(res, {
      days,
      dailyRevenue: dailyRows,
      ordersByStatus: statusRows,
      revenueByCategory: categoryRows,
      topProducts,
      paymentMethods: paymentMethodRows,
      topVouchers: voucherRows,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
