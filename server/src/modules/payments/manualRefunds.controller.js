import { parsePagination, sendSuccess } from '../../shared/response.js';
import * as service from './manualRefunds.service.js';

/** Bọc handler async để chuyển lỗi về middleware xử lý lỗi chung. */
const handle = (work) => async (req, res, next) => {
  try {
    return sendSuccess(res, await work(req));
  } catch (err) {
    return next(err);
  }
};

/** Lấy danh sách khoản hoàn tiền thủ công của khách hàng hiện tại. */
export const listCustomer = handle((req) => service.customerRefunds(req.user.id));

/**
 * Lấy danh sách khoản hoàn tiền thủ công có phân trang cho nhân viên quản trị.
 */
export async function listStaff(req, res, next) {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { rows, total } = await service.staffRefunds({ limit, offset });
    return sendSuccess(res, rows, { page, limit, total });
  } catch (err) {
    return next(err);
  }
}

/** Lưu thông tin tài khoản ngân hàng nhận hoàn tiền từ phía khách hàng. */
export const saveBankDetails = handle((req) =>
  service.saveBankDetails(req.user.id, req.params.id, req.body)
);

/** Giải mã và trả về thông tin ngân hàng nhận hoàn tiền cho nhân viên (có ghi audit log). */
export const getBankDetails = handle((req) => service.getBankDetails(req, req.params.id));

/** Ghi nhận giao dịch chuyển khoản hoàn tiền thủ công đã thực hiện. */
export const recordTransfer = handle((req) =>
  service.recordTransfer(req, req.params.id, req.body.bankReference, req.body.bankFingerprint)
);

/** Xác minh đối soát sao kê cho khoản hoàn tiền đã ghi nhận chuyển khoản. */
export const verifyTransfer = handle((req) =>
  service.verifyTransfer(req, req.params.id, req.body.statementReference)
);
