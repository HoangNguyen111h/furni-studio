import { Router } from 'express';
import { z } from 'zod';
import { getPool } from '../../config/db.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermission, requireRoles } from '../../middleware/permission.js';
import { parsePagination, sendSuccess } from '../../shared/response.js';
import { validate } from '../../middleware/validate.js';
import { withTransaction } from '../../shared/transaction.js';
import { audit } from '../../shared/audit.js';

const router = Router();
const settingsGuard = [authenticate, requireRoles('ADMIN'), requirePermission('settings.manage')];

router.get('/settings', ...settingsGuard, async (_req, res, next) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query('SELECT setting_key, value_json, updated_at FROM system_settings');
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

const storeLocationSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(2).max(150),
  address: z.string().trim().min(3).max(500),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isActive: z.boolean().default(true),
});

const patchSettingSchema = z.discriminatedUnion('key', [
  z.object({
    key: z.enum([
      'shipping_fee_standard',
      'shipping_fee_express',
      'shipping_per_km_standard',
      'shipping_per_km_express',
    ]),
    value: z.number().int().min(0).max(10_000_000),
  }),
  z.object({
    key: z.literal('return_customer_fee_percent'),
    // Giới hạn tối đa 2 chữ số thập phân để tránh sai số làm tròn tiền hoàn
    value: z
      .number()
      .min(0)
      .max(100)
      .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6),
  }),
  z.object({
    key: z.literal('shipping_free_km'),
    value: z.number().min(0).max(100),
  }),
  z.object({
    key: z.literal('store_locations'),
    value: z.array(storeLocationSchema).min(1).max(50),
  }),
]);

router.patch('/settings', ...settingsGuard, validate({ body: patchSettingSchema }), async (req, res, next) => {
  try {
    await withTransaction(async (conn) => {
      let previousValue;
      // Ghi lại giá trị cũ của phí hoàn trả để phục vụ lịch sử thay đổi cho quản trị viên
      if (req.body.key === 'return_customer_fee_percent') {
        const [previous] = await conn.query(
          'SELECT value_json FROM system_settings WHERE setting_key = ? FOR UPDATE',
          [req.body.key],
        );
        previousValue = previous.length ? Number(previous[0].value_json) : 5;
      }
      await conn.query(
        `INSERT INTO system_settings (setting_key, value_json, updated_by)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
           value_json = VALUES(value_json),
           updated_by = VALUES(updated_by)`,
        [req.body.key, JSON.stringify(req.body.value), req.user.id],
      );
      await audit(conn, req, 'SETTING_UPDATE', 'setting', req.body.key, {
        value: req.body.value,
        ...(previousValue === undefined ? {} : { previousValue }),
      });
    });
    return sendSuccess(res, { updated: true });
  } catch (err) {
    return next(err);
  }
});

router.get('/settings/return-fee/history', ...settingsGuard, async (req, res, next) => {
  try {
    const pool = getPool();
    const { page, limit, offset } = parsePagination(req.query);
    const [[count]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM audit_logs
       WHERE action = 'SETTING_UPDATE'
         AND entity_type = 'setting'
         AND entity_id = 'return_customer_fee_percent'`,
    );
    const [rows] = await pool.query(
      `SELECT a.id, a.actor_id, u.full_name AS actor_name, a.metadata_redacted, a.created_at
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.action = 'SETTING_UPDATE'
         AND a.entity_type = 'setting'
         AND a.entity_id = 'return_customer_fee_percent'
       ORDER BY a.id DESC
       LIMIT ? OFFSET ?`,
      [limit, offset],
    );
    return sendSuccess(res, rows, { page, limit, total: Number(count.total) });
  } catch (err) {
    return next(err);
  }
});

router.get('/audit-logs', ...settingsGuard, async (req, res, next) => {
  try {
    const pool = getPool();
    const { page, limit, offset } = parsePagination(req.query);
    const [[count]] = await pool.query('SELECT COUNT(*) AS total FROM audit_logs');
    const [rows] = await pool.query('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ? OFFSET ?', [
      limit,
      offset,
    ]);
    return sendSuccess(res, rows, { page, limit, total: Number(count.total) });
  } catch (err) {
    return next(err);
  }
});

/** Router quản trị cấu hình hệ thống và nhật ký kiểm toán. */
export default router;
