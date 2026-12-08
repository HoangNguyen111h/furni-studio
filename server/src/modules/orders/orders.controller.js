import { Errors } from '../../shared/errors.js';
import { sendCreated, sendSuccess } from '../../shared/response.js';
import { parseImagePayload } from '../media/attachments.service.js';
import * as service from './orders.service.js';
import { createReturnSchema } from './orders.schema.js';

/**
 * Tạo đơn hàng mới cho khách hàng; bắt buộc có Idempotency-Key để chống tạo trùng khi gửi lại request.
 */
export async function createOrder(req, res, next) {
  try {
    const idempotencyKey = req.headers['idempotency-key'];
    if (
      typeof idempotencyKey !== 'string' ||
      !idempotencyKey.trim() ||
      idempotencyKey.trim().length > 100
    ) {
      throw Errors.badRequest('Idempotency-Key must be 1–100 characters');
    }
    const result = await service.createCustomerOrder({
      userId: req.user.id,
      body: req.body,
      idempotencyKey,
    });
    return sendCreated(res, result);
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy danh sách đơn hàng của khách hàng hiện tại (có lọc trạng thái và phân trang).
 */
export async function listCustomerOrders(req, res, next) {
  try {
    const { rows, meta } = await service.listCustomerOrders(req.user.id, req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy số lượng đơn hàng và trạng thái chưa xem theo từng tab trên trang đơn hàng của khách.
 */
export async function listCustomerOrderTabCounts(req, res, next) {
  try {
    return sendSuccess(res, await service.listCustomerOrderTabCounts(req.user.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Đánh dấu đã xem cho một tab đơn hàng của khách hàng.
 */
export async function markCustomerOrderTabSeen(req, res, next) {
  try {
    if (!(await service.markCustomerOrderTabSeen(req.user.id, req.params.tab))) {
      throw Errors.badRequest('Unknown order tab');
    }
    return sendSuccess(res, { seen: true });
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy chi tiết một đơn hàng thuộc quyền sở hữu của khách hàng.
 */
export async function getCustomerOrder(req, res, next) {
  try {
    return sendSuccess(res, await service.getCustomerOrder(req.user.id, req.params.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Hủy đơn hàng từ phía khách hàng (chỉ áp dụng khi đơn chưa được xác nhận/đóng gói).
 */
export async function cancelCustomerOrder(req, res, next) {
  try {
    return sendSuccess(
      res,
      await service.cancelCustomerOrder(req.user.id, req.params.id, req.body?.reason)
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * Khách hàng xác nhận đã nhận hàng thành công để hoàn tất đơn hàng.
 */
export async function confirmCustomerReceipt(req, res, next) {
  try {
    return sendSuccess(res, await service.confirmCustomerReceipt(req.user.id, req.params.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy danh sách đơn hàng cho trang quản trị kèm bộ lọc và số liệu tổng hợp.
 */
export async function listAdminOrders(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminOrders(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy chi tiết đơn hàng cho nhân viên quản trị.
 */
export async function getAdminOrder(req, res, next) {
  try {
    return sendSuccess(res, await service.getAdminOrder(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Cập nhật trạng thái đơn hàng từ phía quản trị viên/nhân viên.
 */
export async function updateAdminOrderStatus(req, res, next) {
  try {
    return sendSuccess(res, await service.updateAdminOrderStatus(req, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/**
 * Cập nhật đơn vị vận chuyển và mã vận đơn cho đơn hàng đã xuất kho.
 */
export async function updateOrderShipment(req, res, next) {
  try {
    return sendSuccess(res, await service.updateOrderShipment(req, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy danh sách yêu cầu trả hàng/hoàn tiền của khách hàng.
 */
export async function listCustomerReturns(req, res, next) {
  try {
    return sendSuccess(res, await service.listCustomerReturns(req.user.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Trả về cấu hình chính sách phí trả hàng hiện hành cho khách hàng.
 */
export async function getReturnPolicy(_req, res, next) {
  try {
    return sendSuccess(res, await service.getReturnPolicy());
  } catch (err) {
    return next(err);
  }
}

/**
 * Tiếp nhận yêu cầu trả hàng kèm ảnh minh chứng (multipart/form-data).
 */
export async function createCustomerReturn(req, res, next) {
  try {
    // Parse JSON payload được gửi kèm trong multipart form trước khi validate bằng Zod
    const payload = parseImagePayload(req.body);
    const body = createReturnSchema.parse(payload);
    return sendCreated(
      res,
      await service.createCustomerReturn(req.user.id, body, req.files || [])
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy danh sách yêu cầu trả hàng cho quản trị viên.
 */
export async function listAdminReturns(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminReturns(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy chi tiết một yêu cầu trả hàng cho quản trị viên.
 */
export async function getAdminReturnDetail(req, res, next) {
  try {
    return sendSuccess(res, await service.getAdminReturnDetail(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Cập nhật trạng thái xử lý yêu cầu trả hàng (duyệt, lấy hàng, nhận hàng, hoàn tất).
 */
export async function updateAdminReturnStatus(req, res, next) {
  try {
    return sendSuccess(res, await service.updateAdminReturnStatus(req, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}
