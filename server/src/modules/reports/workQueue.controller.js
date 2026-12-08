import { Errors } from '../../shared/errors.js';
import { sendSuccess } from '../../shared/response.js';
import {
  getWorkQueue as getCounts,
  markWorkQueueSeen as markSeen,
} from './workQueue.service.js';

/**
 * Lấy số lượng đầu việc chưa xem theo từng phân hệ cho nhân viên/quản trị viên hiện tại.
 */
export async function getWorkQueue(req, res, next) {
  try {
    return sendSuccess(res, await getCounts(req.user));
  } catch (err) {
    return next(err);
  }
}

/**
 * Đánh dấu đã xem cho một tab trong hàng đợi công việc quản trị.
 */
export async function markWorkQueueSeen(req, res, next) {
  try {
    if (!(await markSeen(req.user, req.params.tab))) {
      throw Errors.badRequest('Unknown administration tab');
    }
    return sendSuccess(res, { seen: true });
  } catch (err) {
    return next(err);
  }
}
