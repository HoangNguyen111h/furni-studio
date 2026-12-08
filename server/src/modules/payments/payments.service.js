import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { Errors } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { parsePagination } from '../../shared/response.js';
import { withTransaction } from '../../shared/transaction.js';
import { reserveOrderItemStock } from '../orders/orders.service.js';
import * as repo from './payments.repository.js';
import { createPaymentUrl, verifySignature } from './vnpay.js';

/**
 * Tạo (hoặc tái sử dụng) giao dịch VNPay ở trạng thái PENDING cho đơn hàng trực tuyến
 * và sinh URL chuyển hướng sang cổng thanh toán VNPay.
 */
export async function createOrderVnpayPayment({ orderId, userId, ip, requestId }) {
  if (!env.payment.tmnCode || !env.payment.hashSecret || !env.payment.returnUrl) {
    throw Errors.internal('VNPay sandbox is not configured');
  }

  const payment = await withTransaction(async (conn) => {
    const order = await repo.lockUserOrderById(conn, orderId, userId);
    if (!order) throw Errors.notFound('Order not found');
    if (
      order.payment_method !== 'ONLINE' ||
      order.status !== 'PENDING_PAYMENT' ||
      new Date(order.expires_at) <= new Date()
    ) {
      throw Errors.conflict('Order is not awaiting online payment');
    }
    // Tái sử dụng giao dịch PENDING hiện có nếu khách bấm thanh toán lại để tránh tạo nhiều bản ghi thừa
    const existing = await repo.findPendingVnpayPayment(conn, order.id);
    if (existing) return { ...existing, expires_at: order.expires_at };

    const merchantRef = `PAY${order.id}X${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const paymentId = await repo.insertPendingVnpayPayment(conn, {
      orderId: order.id,
      merchantRef,
      amount: order.total,
    });
    return { id: paymentId, merchant_ref: merchantRef, amount: order.total, expires_at: order.expires_at };
  });

  const paymentUrl = createPaymentUrl({
    amount: payment.amount,
    txnRef: payment.merchant_ref,
    ip,
    expiresAt: payment.expires_at,
    config: env.payment,
  });

  logger.info('VNPay payment URL created', {
    requestId,
    orderId,
    merchantRef: payment.merchant_ref,
    amount: String(payment.amount),
    returnUrl: env.payment.returnUrl,
  });

  return {
    paymentId: String(payment.id),
    merchantRef: payment.merchant_ref,
    amount: String(payment.amount),
    provider: 'vnpay',
    paymentUrl,
  };
}

/**
 * Lấy kết quả thanh toán VNPay theo `merchantRef` cho khách hàng.
 */
export async function getVnpayPaymentResult(merchantRef, userId) {
  const row = await repo.findUserVnpayResultByRef(merchantRef || '', userId);
  if (!row) throw Errors.notFound('Payment not found');
  return row;
}

/**
 * Xử lý callback VNPay (dùng chung cho cả Return URL và IPN webhook):
 * xác thực chữ ký HMAC, kiểm tra số tiền (nhân 100 theo chuẩn VNPay),
 * giữ chỗ tồn kho khi thành công hoặc hủy đơn/tạo hoàn tiền nếu hết hàng/thanh toán trễ.
 */
export async function processVnpayCallback(fields, { source = 'ipn', requestId = '' } = {}) {
  if (
    Object.values(fields).some((value) => typeof value !== 'string') ||
    !verifySignature(fields, env.payment.hashSecret) ||
    fields.vnp_TmnCode !== env.payment.tmnCode
  ) {
    return ['97', 'Invalid signature'];
  }
  if (
    !fields.vnp_TxnRef ||
    !fields.vnp_TransactionNo ||
    !fields.vnp_ResponseCode ||
    !fields.vnp_TransactionStatus ||
    !/^\d+$/.test(fields.vnp_Amount || '') ||
    (fields.vnp_CurrCode && fields.vnp_CurrCode !== 'VND')
  ) {
    return ['99', 'Invalid payment fields'];
  }

  try {
    const result = await withTransaction(async (conn) => {
      const refRow = await repo.findPaymentRefRow(conn, fields.vnp_TxnRef);
      if (!refRow) return ['01', 'Payment not found'];
      const order = await repo.lockOrderById(conn, refRow.order_id);
      if (!order) return ['01', 'Order not found'];
      const payment = await repo.lockPaymentById(conn, refRow.id);
      // VNPay gửi vnp_Amount theo đơn vị đồng * 100
      if (BigInt(fields.vnp_Amount) !== BigInt(payment.amount) * 100n || payment.currency !== 'VND') {
        return ['04', 'Invalid amount'];
      }
      if (payment.status !== 'PENDING') return ['02', 'Already processed'];

      const successful = fields.vnp_ResponseCode === '00' && fields.vnp_TransactionStatus === '00';
      const canConfirm = order.status === 'PENDING_PAYMENT' && new Date(order.expires_at) > new Date();

      await repo.markVnpayPaymentProcessed(conn, {
        paymentId: payment.id,
        successful,
        transactionNo: fields.vnp_TransactionNo,
      });
      await repo.insertPaymentEvent(conn, {
        paymentId: payment.id,
        eventKey: `vnpay:${fields.vnp_TransactionNo}:${fields.vnp_TransactionStatus}`,
        payload: {
          source,
          responseCode: fields.vnp_ResponseCode,
          transactionStatus: fields.vnp_TransactionStatus,
        },
      });

      if (successful && canConfirm) {
        const items = await repo.findOrderItemsForReservation(conn, payment.order_id);
        let allAvailable = true;
        for (const item of items) {
          const stock = await repo.lockInventoryStock(conn, item.variant_id);
          if (!stock || Number(stock.on_hand) - Number(stock.reserved) < item.quantity) {
            allAvailable = false;
            break;
          }
        }
        if (allAvailable) {
          for (const item of items) {
            await reserveOrderItemStock(conn, {
              orderId: payment.order_id,
              orderItemId: item.id,
              variantId: item.variant_id,
              quantity: item.quantity,
              actorId: order.user_id,
            });
          }
          await repo.markOrderConfirmedByPayment(conn, payment.order_id, source);
          await repo.clearPurchasedCartItems(
            conn,
            order.user_id,
            items.map((item) => item.variant_id)
          );
        } else {
          // Trường hợp hết hàng ngay tại thời điểm callback về: hủy đơn và tạo hoàn tiền cho khách
          await repo.cancelPendingOrderFromPayment(
            conn,
            payment.order_id,
            'Insufficient stock on VNPay confirmation'
          );
          await repo.insertPendingRefund(conn, {
            paymentId: payment.id,
            amount: payment.amount,
            reason: 'Insufficient stock on VNPay confirmation',
          });
        }
      }

      if (!successful && order.status === 'PENDING_PAYMENT') {
        await repo.cancelPendingOrderFromPayment(
          conn,
          payment.order_id,
          'VNPay payment failed or cancelled'
        );
      }
      // Nếu tiền về sau khi đơn đã hết hạn hoặc bị hủy trước đó thì tạo khoản hoàn tiền để đối soát
      if (successful && !canConfirm) {
        await repo.insertPendingRefund(conn, {
          paymentId: payment.id,
          amount: payment.amount,
          reason: 'Late VNPay payment requires reconciliation',
        });
      }
      return ['00', 'Confirm Success'];
    });

    logger.info('VNPay callback processed', {
      requestId,
      source,
      txnRef: fields.vnp_TxnRef,
      responseCode: fields.vnp_ResponseCode,
      rspCode: result[0],
      message: result[1],
    });
    return result;
  } catch (err) {
    logger.error('VNPay callback processing error', {
      requestId,
      source,
      txnRef: fields?.vnp_TxnRef || null,
      error: err?.message,
    });
    return ['99', 'Processing error'];
  }
}

/**
 * Lấy danh sách giao dịch thanh toán cho quản trị viên theo bộ lọc và phân trang.
 */
export async function listAdminPayments(query) {
  const { page, limit, offset } = parsePagination(query);
  const q = typeof query.q === 'string' && query.q.trim() ? query.q.trim() : null;
  const status =
    typeof query.status === 'string' && ['PENDING', 'PAID', 'FAILED'].includes(query.status)
      ? query.status
      : null;
  const provider =
    typeof query.provider === 'string' && ['vnpay', 'cod'].includes(query.provider.toLowerCase())
      ? query.provider.toLowerCase()
      : null;
  const { rows, total } = await repo.findAdminPayments({ limit, offset, q, status, provider });
  return { rows, meta: { page, limit, total } };
}

/**
 * Xác nhận đã thu tiền COD cho đơn hàng đã giao/hoàn thành (idempotent).
 */
export async function collectCodPayment(orderId) {
  return withTransaction(async (conn) => {
    const order = await repo.lockOrderById(conn, orderId);
    if (!order) throw Errors.notFound('Order not found');
    if (order.payment_method !== 'COD' || !['DELIVERED', 'COMPLETED'].includes(order.status)) {
      throw Errors.conflict('COD collection is not permitted for this order');
    }
    const existing = await repo.findCodPaymentByOrderId(conn, order.id);
    if (existing) return { id: String(existing.id), alreadyCollected: true };

    const id = await repo.insertPaidCodPayment(conn, {
      orderId: order.id,
      merchantRef: `COD${order.id}`,
      amount: order.total,
    });
    return { id, alreadyCollected: false };
  });
}
