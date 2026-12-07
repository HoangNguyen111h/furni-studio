import { Errors } from '../../shared/errors.js';
import { parsePagination } from '../../shared/response.js';
import * as repo from './support.repository.js';
import { saveWithImages } from '../media/attachments.service.js';
import { insertAttachment, attachReviewImages } from '../media/attachments.repository.js';

export async function listCustomerSupport(userId, query) {
  const { page, limit, offset } = parsePagination(query);
  const rows = await repo.findCustomerSupportRequests(userId, { limit, offset });
  return { rows, meta: { page, limit } };
}

export async function createCustomerSupport(userId, body) {
  if (body.type === 'REFUND_ISSUE') {
    const refund = await repo.findCustomerRefundForComplaint(body.refundId, userId);
    if (!refund) throw Errors.notFound('Refund not found');
    if (refund.status !== 'COMPLETED') throw Errors.conflict('Only a completed refund can be disputed');
    const id = await repo.insertSupportRequest(userId, {
      ...body,
      orderId: String(refund.order_id),
      subject: `Khiếu nại hoàn tiền #${refund.id} - ${refund.order_code}`,
      description: body.description.trim(),
    }, null);
    return { id };
  }
  const consentAt = body.visualizationId && body.sharedImageConsent ? new Date() : null;
  const id = await repo.insertSupportRequest(userId, body, consentAt);
  return { id };
}

export async function listCustomerSupportMessages(requestId, userId) {
  const owned = await repo.findCustomerSupportById(requestId, userId);
  if (!owned) throw Errors.notFound('Support request not found');
  return repo.findSupportMessages(requestId);
}

export async function postCustomerSupportMessage(requestId, userId, content) {
  const owned = await repo.findOpenCustomerSupportById(requestId, userId);
  if (!owned) throw Errors.notFound('Open support request not found');
  const id = await repo.insertSupportMessage(requestId, userId, content);
  return { id };
}

export async function listAdminSupport(query) {
  const { page, limit, offset } = parsePagination(query);
  const status = typeof query.status === 'string' && ['OPEN', 'IN_PROGRESS', 'CLOSED'].includes(query.status) ? query.status : null;
  const q = typeof query.q === 'string' && query.q.trim() ? query.q.trim() : null;
  const { rows, total } = await repo.findAdminSupportRequests({ limit, offset, status, q });
  return { rows, meta: { page, limit, total } };
}

export async function listAdminSupportMessages(requestId) {
  return repo.findSupportMessages(requestId);
}

export async function postAdminSupportMessage(requestId, staffId, content) {
  const open = await repo.findOpenSupportById(requestId);
  if (!open) throw Errors.notFound('Open support request not found');
  const id = await repo.insertSupportMessage(requestId, staffId, content);
  return { id };
}

export async function updateSupportStatus(requestId, status, staffId) {
  const affected = await repo.updateSupportStatus(requestId, status, staffId);
  if (!affected) throw Errors.notFound('Support request not found');
  return { updated: true };
}

export async function listNotifications(userId, query) {
  const { page, limit, offset } = parsePagination(query);
  const rows = await repo.findNotifications(userId, { limit, offset });
  return { rows, meta: { page, limit } };
}

export async function readNotification(notificationId, userId) {
  const affected = await repo.markNotificationRead(notificationId, userId);
  if (affected === 0) throw Errors.notFound('Notification not found');
  return { read: true };
}

export async function listProductReviews(productId) {
  return attachReviewImages(await repo.findPublishedProductReviews(productId));
}

export async function createReview(userId, { orderItemId, rating, content }, files = []) {
  const item = await repo.findCompletedOrderItemForReview(orderItemId, userId);
  if (!item) throw Errors.conflict('Chỉ có thể đánh giá đơn đã hoàn thành và không có yêu cầu trả hàng đang hiệu lực');
  const id = await saveWithImages({
    files, ownerUserId: userId, purpose: 'REVIEW_IMAGE',
    folder: `honloang/reviews/${orderItemId}`,
    persist: async (conn, uploads) => {
      if (!await repo.findCompletedOrderItemForReview(orderItemId, userId, conn)) {
        throw Errors.conflict('Không thể đánh giá đơn hàng đang hoặc đã trả hàng');
      }
      const reviewId = await repo.insertReview(conn, { userId, orderItemId, productId: item.product_id, rating, content });
      for (const upload of uploads) {
        const mediaId = await insertAttachment(conn, { ownerUserId: userId, purpose: 'REVIEW_IMAGE', uploaded: upload });
        await repo.insertReviewImage(conn, reviewId, mediaId);
      }
      return reviewId;
    },
  });
  return { id, status: 'PUBLISHED' };
}

export async function listAdminReviews(query = {}) {
  const { page, limit, offset } = parsePagination(query);
  const status = typeof query.status === 'string' && ['PUBLISHED', 'REJECTED'].includes(query.status) ? query.status : null;
  const rating = Number.isInteger(Number(query.rating)) && Number(query.rating) >= 1 && Number(query.rating) <= 5 ? Number(query.rating) : null;
  const { rows, total } = await repo.findAdminReviews({ limit, offset, status, rating });
  return { rows: await attachReviewImages(rows), meta: { page, limit, total } };
}

export async function moderateReview(reviewId, body) {
  const affected = await repo.updateReviewModeration(reviewId, body);
  if (!affected) throw Errors.notFound('Review not found');
  return { updated: true };
}
