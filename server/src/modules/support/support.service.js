import { Errors } from '../../shared/errors.js';
import { parsePagination } from '../../shared/response.js';
import * as repo from './support.repository.js';
import { saveWithImages } from '../media/attachments.service.js';
import { insertAttachment, attachReviewImages } from '../media/attachments.repository.js';

/**
 * Lấy danh sách yêu cầu hỗ trợ của khách hàng theo phân trang.
 */
export async function listCustomerSupport(userId, query) {
  const { page, limit, offset } = parsePagination(query);
  const rows = await repo.findCustomerSupportRequests(userId, { limit, offset });
  return { rows, meta: { page, limit } };
}

/**
 * Tạo yêu cầu hỗ trợ cho khách hàng; nếu là khiếu nại hoàn tiền (`REFUND_ISSUE`)
 * thì tự động gắn thông tin đơn hàng và tiêu đề chuẩn hóa từ khoản hoàn đã hoàn tất.
 */
export async function createCustomerSupport(userId, body) {
  if (body.type === 'REFUND_ISSUE') {
    const refund = await repo.findCustomerRefundForComplaint(body.refundId, userId);
    if (!refund) throw Errors.notFound('Refund not found');
    if (refund.status !== 'COMPLETED') {
      throw Errors.conflict('Only a completed refund can be disputed');
    }
    const id = await repo.insertSupportRequest(
      userId,
      {
        ...body,
        orderId: String(refund.order_id),
        subject: `Khiếu nại hoàn tiền #${refund.id} - ${refund.order_code}`,
        description: body.description.trim(),
      },
      null
    );
    return { id };
  }
  // Chỉ lưu thời điểm đồng ý chia sẻ ảnh AI khi có đính kèm visualizationId và khách xác nhận đồng ý
  const consentAt = body.visualizationId && body.sharedImageConsent ? new Date() : null;
  const id = await repo.insertSupportRequest(userId, body, consentAt);
  return { id };
}

/**
 * Lấy danh sách tin nhắn trong yêu cầu hỗ trợ thuộc sở hữu khách hàng.
 */
export async function listCustomerSupportMessages(requestId, userId) {
  const owned = await repo.findCustomerSupportById(requestId, userId);
  if (!owned) throw Errors.notFound('Support request not found');
  return repo.findSupportMessages(requestId);
}

/**
 * Gửi tin nhắn mới từ khách hàng vào yêu cầu hỗ trợ đang mở.
 */
export async function postCustomerSupportMessage(requestId, userId, content) {
  const owned = await repo.findOpenCustomerSupportById(requestId, userId);
  if (!owned) throw Errors.notFound('Open support request not found');
  const id = await repo.insertSupportMessage(requestId, userId, content);
  return { id };
}

/**
 * Lấy danh sách yêu cầu hỗ trợ cho quản trị viên theo bộ lọc trạng thái và từ khóa.
 */
export async function listAdminSupport(query) {
  const { page, limit, offset } = parsePagination(query);
  const status =
    typeof query.status === 'string' && ['OPEN', 'IN_PROGRESS', 'CLOSED'].includes(query.status)
      ? query.status
      : null;
  const q = typeof query.q === 'string' && query.q.trim() ? query.q.trim() : null;
  const { rows, total } = await repo.findAdminSupportRequests({ limit, offset, status, q });
  return { rows, meta: { page, limit, total } };
}

/**
 * Lấy danh sách tin nhắn trong yêu cầu hỗ trợ cho nhân viên quản trị.
 */
export async function listAdminSupportMessages(requestId) {
  return repo.findSupportMessages(requestId);
}

/**
 * Nhân viên gửi phản hồi vào yêu cầu hỗ trợ đang mở.
 */
export async function postAdminSupportMessage(requestId, staffId, content) {
  const open = await repo.findOpenSupportById(requestId);
  if (!open) throw Errors.notFound('Open support request not found');
  const id = await repo.insertSupportMessage(requestId, staffId, content);
  return { id };
}

/**
 * Cập nhật trạng thái và nhân viên xử lý của yêu cầu hỗ trợ.
 */
export async function updateSupportStatus(requestId, status, staffId) {
  const affected = await repo.updateSupportStatus(requestId, status, staffId);
  if (!affected) throw Errors.notFound('Support request not found');
  return { updated: true };
}

/**
 * Lấy danh sách thông báo của người dùng theo phân trang.
 */
export async function listNotifications(userId, query) {
  const { page, limit, offset } = parsePagination(query);
  const rows = await repo.findNotifications(userId, { limit, offset });
  return { rows, meta: { page, limit } };
}

/**
 * Đánh dấu thông báo đã đọc cho người dùng.
 */
export async function readNotification(notificationId, userId) {
  const affected = await repo.markNotificationRead(notificationId, userId);
  if (affected === 0) throw Errors.notFound('Notification not found');
  return { read: true };
}

/**
 * Lấy các đánh giá đã xuất bản của sản phẩm kèm danh sách ảnh đính kèm.
 */
export async function listProductReviews(productId) {
  return attachReviewImages(await repo.findPublishedProductReviews(productId));
}

/**
 * Tạo đánh giá sản phẩm mới kèm ảnh đính kèm:
 * chỉ cho phép đánh giá sản phẩm thuộc đơn hàng đã hoàn thành và không có yêu cầu trả hàng đang hiệu lực.
 */
export async function createReview(userId, { orderItemId, rating, content }, files = []) {
  const item = await repo.findCompletedOrderItemForReview(orderItemId, userId);
  if (!item) {
    throw Errors.conflict(
      'Chỉ có thể đánh giá đơn đã hoàn thành và không có yêu cầu trả hàng đang hiệu lực'
    );
  }
  const id = await saveWithImages({
    files,
    ownerUserId: userId,
    purpose: 'REVIEW_IMAGE',
    folder: `honloang/reviews/${orderItemId}`,
    persist: async (conn, uploads) => {
      // Khóa và kiểm tra lại trong transaction để tránh đánh giá lọt khi khách vừa gửi yêu cầu trả hàng song song
      if (!(await repo.findCompletedOrderItemForReview(orderItemId, userId, conn))) {
        throw Errors.conflict('Không thể đánh giá đơn hàng đang hoặc đã trả hàng');
      }
      const reviewId = await repo.insertReview(conn, {
        userId,
        orderItemId,
        productId: item.product_id,
        rating,
        content,
      });
      for (const upload of uploads) {
        const mediaId = await insertAttachment(conn, {
          ownerUserId: userId,
          purpose: 'REVIEW_IMAGE',
          uploaded: upload,
        });
        await repo.insertReviewImage(conn, reviewId, mediaId);
      }
      return reviewId;
    },
  });
  return { id, status: 'PUBLISHED' };
}

/**
 * Lấy danh sách đánh giá kèm ảnh cho trang kiểm duyệt của quản trị viên.
 */
export async function listAdminReviews(query = {}) {
  const { page, limit, offset } = parsePagination(query);
  const status =
    typeof query.status === 'string' && ['PUBLISHED', 'REJECTED'].includes(query.status)
      ? query.status
      : null;
  const rating =
    Number.isInteger(Number(query.rating)) &&
    Number(query.rating) >= 1 &&
    Number(query.rating) <= 5
      ? Number(query.rating)
      : null;
  const { rows, total } = await repo.findAdminReviews({ limit, offset, status, rating });
  return { rows: await attachReviewImages(rows), meta: { page, limit, total } };
}

/**
 * Cập nhật kết quả kiểm duyệt đánh giá (ẩn/hiện và phản hồi từ nhân viên).
 */
export async function moderateReview(reviewId, body) {
  const affected = await repo.updateReviewModeration(reviewId, body);
  if (!affected) throw Errors.notFound('Review not found');
  return { updated: true };
}
