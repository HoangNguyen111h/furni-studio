import { sendSuccess } from '../../shared/response.js';
import { getDashboard } from './dashboard.service.js';

export async function dashboard(req, res, next) {
  try { return sendSuccess(res, await getDashboard(req.query.days)); }
  catch (err) { return next(err); }
}
