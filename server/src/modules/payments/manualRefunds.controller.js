import { parsePagination, sendSuccess } from '../../shared/response.js';
import * as service from './manualRefunds.service.js';

const handle = (work) => async (req, res, next) => {
  try { return sendSuccess(res, await work(req)); }
  catch (err) { return next(err); }
};

export const listCustomer = handle((req) => service.customerRefunds(req.user.id));
export async function listStaff(req, res, next) {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { rows, total } = await service.staffRefunds({ limit, offset });
    return sendSuccess(res, rows, { page, limit, total });
  } catch (err) { return next(err); }
}
export const saveBankDetails = handle((req) => service.saveBankDetails(req.user.id, req.params.id, req.body));
export const getBankDetails = handle((req) => service.getBankDetails(req, req.params.id));
export const recordTransfer = handle((req) => service.recordTransfer(req, req.params.id, req.body.bankReference, req.body.bankFingerprint));
export const verifyTransfer = handle((req) => service.verifyTransfer(req, req.params.id, req.body.statementReference));
