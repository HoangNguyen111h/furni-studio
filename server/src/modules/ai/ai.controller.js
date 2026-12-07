import { parsePagination, sendCreated, sendSuccess } from '../../shared/response.js';
import * as chat from './ai.chat.service.js';

export async function createSession(req, res, next) {
  try { return sendCreated(res, await chat.createSession({ userId: req.user?.id || null, title: req.body?.title })); }
  catch (err) { return next(err); }
}

export async function listSessions(req, res, next) {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    return sendSuccess(res, await chat.listSessions(req.user.id, limit, offset), { page, limit });
  } catch (err) { return next(err); }
}

export async function getSession(req, res, next) {
  try { return sendSuccess(res, await chat.getSession(req.params.id, req.user?.id || null, req.get('X-Guest-Session-Token'))); }
  catch (err) { return next(err); }
}

export async function sendMessage(req, res, next) {
  try {
    return sendCreated(res, await chat.sendMessage({
      sessionId: req.params.id, userId: req.user?.id || null,
      guestToken: req.get('X-Guest-Session-Token'), content: req.body.content,
      clientMessageId: req.body.clientMessageId, variantId: req.body.variantId, ip: req.ip,
    }));
  } catch (err) { return next(err); }
}
