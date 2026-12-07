import { Router } from 'express';
import { z } from 'zod';
import { getPool } from '../../config/db.js';
import { authenticate, optionalAuthenticate } from '../../middleware/auth.js';
import { requirePermission, requireRoles } from '../../middleware/permission.js';
import { validate } from '../../middleware/validate.js';
import { Errors } from '../../shared/errors.js';
import { parsePagination, sendCreated, sendSuccess } from '../../shared/response.js';
import * as chatController from './ai.controller.js';

export const aiRouter = Router();
export const adminAiRouter = Router();

aiRouter.post(
  '/sessions',
  optionalAuthenticate,
  validate({ body: z.object({ title: z.string().max(150).optional() }).optional() }),
  chatController.createSession
);

aiRouter.get('/sessions', authenticate, chatController.listSessions);
aiRouter.get('/sessions/:id', optionalAuthenticate, chatController.getSession);

aiRouter.post(
  '/sessions/:id/messages',
  optionalAuthenticate,
  validate({
    body: z.object({
      content: z.string().min(1).max(2000),
      clientMessageId: z.string().max(100).optional(),
      variantId: z.string().regex(/^\d{1,20}$/).optional(),
    }),
  }),
  chatController.sendMessage
);

aiRouter.delete('/rooms/:id', authenticate, async (req, res, next) => {
  try {
    const pool = getPool();
    const [result] = await pool.query(
      "UPDATE room_images SET status = 'DELETED' WHERE id = ? AND user_id = ?",
      [req.params.id, req.user.id]
    );
    if (result.affectedRows === 0) throw Errors.notFound('Room image not found');
    await pool.query(
      "UPDATE ai_visualizations SET status = 'DELETED' WHERE room_image_id = ? AND user_id = ?",
      [req.params.id, req.user.id]
    );
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});

aiRouter.post(
  '/feedback',
  authenticate,
  validate({
    body: z.object({
      messageId: z.string(),
      rating: z.number().int().min(1).max(5),
      comment: z.string().max(1000).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { messageId, rating, comment } = req.body;
      const pool = getPool();
      const [result] = await pool.query(
        'INSERT INTO ai_feedback (user_id, message_id, visualization_id, rating, comment) VALUES (?, ?, ?, ?, ?)',
        [req.user.id, messageId, null, rating, comment || null]
      );
      return sendCreated(res, { id: String(result.insertId) });
    } catch (err) {
      return next(err);
    }
  }
);

// Admin AI routes
adminAiRouter.use(authenticate, requireRoles('ADMIN'), requirePermission('ai.manage'));
adminAiRouter.get('/settings', async (_req, res, next) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query('SELECT setting_key, value_json, updated_at FROM ai_settings');
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminAiRouter.get('/usage', async (req, res, next) => {
  try {
    const pool = getPool();
    const { page, limit, offset } = parsePagination(req.query);
    const [rows] = await pool.query('SELECT * FROM ai_usage_logs ORDER BY id DESC LIMIT ? OFFSET ?', [
      limit,
      offset,
    ]);
    return sendSuccess(res, rows, { page, limit });
  } catch (err) {
    return next(err);
  }
});

