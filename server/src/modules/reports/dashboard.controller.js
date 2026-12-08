import { sendSuccess } from '../../shared/response.js';
import { getDashboard } from './dashboard.service.js';

/**
 * Lấy dữ liệu tổng hợp cho bảng điều khiển quản trị theo khoảng ngày yêu cầu.
 */
export async function dashboard(req, res, next) {
  try {
    return sendSuccess(res, await getDashboard(req.query.days));
  } catch (err) {
    return next(err);
  }
}
