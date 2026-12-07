import { sendSuccess } from '../../shared/response.js';
import { getWorkQueue as getCounts } from './workQueue.service.js';
import { markWorkQueueSeen as markSeen } from './workQueue.service.js';
import { Errors } from '../../shared/errors.js';

export async function getWorkQueue(req, res, next) {
  try { return sendSuccess(res, await getCounts(req.user)); }
  catch (err) { return next(err); }
}

export async function markWorkQueueSeen(req, res, next) {
  try {
    if (!await markSeen(req.user, req.params.tab)) throw Errors.badRequest('Unknown administration tab');
    return sendSuccess(res, { seen: true });
  } catch (err) { return next(err); }
}
