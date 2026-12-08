import { sendCreated, sendSuccess } from '../../shared/response.js';
import * as service from './support.service.js';
import { createReviewSchema } from './support.schema.js';
import { parseImagePayload } from '../media/attachments.service.js';

/**
 * Lấy danh sách yêu cầu hỗ trợ của khách hàng hiện tại.
 */
export async function listCustomerSupport(req, res, next) {
  try {
    const { rows, meta } = await service.listCustomerSupport(req.user.id, req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * Tạo yêu cầu hỗ trợ hoặc khiếu nại hoàn tiền mới từ khách hàng.
 */
export async function createCustomerSupport(req, res, next) {
  try {
    return sendCreated(res, await service.createCustomerSupport(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy lịch sử tin nhắn trong một yêu cầu hỗ trợ của khách hàng.
 */
export async function listCustomerSupportMessages(req, res, next) {
  try {
    return sendSuccess(
      res,
      await service.listCustomerSupportMessages(req.params.id, req.user.id)
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * Khách hàng gửi tin nhắn mới vào yêu cầu hỗ trợ đang mở.
 */
export async function postCustomerSupportMessage(req, res, next) {
  try {
    return sendCreated(
      res,
      await service.postCustomerSupportMessage(req.params.id, req.user.id, req.body.content)
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy danh sách yêu cầu hỗ trợ cho nhân viên quản trị (có lọc trạng thái và từ khóa).
 */
export async function listAdminSupport(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminSupport(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy lịch sử tin nhắn của một yêu cầu hỗ trợ cho nhân viên quản trị.
 */
export async function listAdminSupportMessages(req, res, next) {
  try {
    return sendSuccess(res, await service.listAdminSupportMessages(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Nhân viên gửi phản hồi vào yêu cầu hỗ trợ đang mở.
 */
export async function postAdminSupportMessage(req, res, next) {
  try {
    return sendCreated(
      res,
      await service.postAdminSupportMessage(req.params.id, req.user.id, req.body.content)
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * Cập nhật trạng thái xử lý và người phụ trách cho yêu cầu hỗ trợ.
 */
export async function updateSupportStatus(req, res, next) {
  try {
    return sendSuccess(
      res,
      await service.updateSupportStatus(req.params.id, req.body.status, req.user.id)
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy danh sách thông báo của người dùng hiện tại.
 */
export async function listNotifications(req, res, next) {
  try {
    const { rows, meta } = await service.listNotifications(req.user.id, req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * Đánh dấu một thông báo là đã đọc.
 */
export async function readNotification(req, res, next) {
  try {
    return sendSuccess(res, await service.readNotification(req.params.id, req.user.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy danh sách đánh giá đã xuất bản của một sản phẩm.
 */
export async function listProductReviews(req, res, next) {
  try {
    return sendSuccess(res, await service.listProductReviews(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Khách hàng gửi đánh giá sản phẩm kèm ảnh đính kèm (multipart/form-data).
 */
export async function createReview(req, res, next) {
  try {
    const payload = parseImagePayload(req.body);
    return sendCreated(
      res,
      await service.createReview(req.user.id, createReviewSchema.parse(payload), req.files || [])
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * Lấy danh sách đánh giá cho trang kiểm duyệt của quản trị viên.
 */
export async function listAdminReviews(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminReviews(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * Kiểm duyệt trạng thái hiển thị và phản hồi của nhân viên cho một đánh giá.
 */
export async function moderateReview(req, res, next) {
  try {
    return sendSuccess(res, await service.moderateReview(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}
