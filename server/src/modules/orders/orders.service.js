import crypto from 'node:crypto';
import { getPool } from '../../config/db.js';
import { env } from '../../config/env.js';
import { audit } from '../../shared/audit.js';
import { Errors } from '../../shared/errors.js';
import { parsePagination } from '../../shared/response.js';
import { withTransaction } from '../../shared/transaction.js';
import { calculateShippingQuote, couponDiscount } from '../cart/pricing.js';
import * as repo from './orders.repository.js';
import { saveWithImages } from '../media/attachments.service.js';
import { insertAttachment } from '../media/attachments.repository.js';
import { encryptBankDetails } from '../payments/manualRefunds.service.js';

// Bảng ánh xạ mã lý do trả hàng sang nhãn tiếng Việt hiển thị cho khách/nhân viên
const RETURN_REASON_LABELS = {
  DAMAGED: 'Hàng hư hại khi nhận',
  DEFECTIVE: 'Sản phẩm bị lỗi hoặc hỏng',
  NOT_AS_DESCRIBED: 'Hàng không đúng mô tả hoặc quảng cáo',
  CHANGED_MIND: 'Đổi ý, không còn nhu cầu mua',
  OTHER: 'Lý do khác',
};

/**
 * Chỉ tính phí thu hồi/trả hàng khi nguyên nhân xuất phát từ phía khách hàng.
 */
export const returnFeeApplies = (category) => ['CHANGED_MIND', 'OTHER'].includes(category);

// Máy trạng thái (state machine) hợp lệ của đơn hàng
export const transitions = Object.freeze({
  PENDING_PAYMENT: ['CANCELLED'],
  PENDING_CONFIRMATION: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['SHIPPING', 'CANCELLED'],
  DELIVERED: ['COMPLETED'],
});

// Máy trạng thái hợp lệ của yêu cầu hoàn/trả hàng
const RETURN_TRANSITIONS = {
  REQUESTED: ['APPROVED', 'REJECTED'],
  APPROVED: ['PICKUP_REQUESTED'],
  PICKUP_REQUESTED: ['PICKED_UP', 'PICKUP_FAILED'],
  PICKUP_FAILED: ['PICKUP_REQUESTED'],
  PICKED_UP: ['RECEIVED'],
  RECEIVED: ['RESOLVED'],
};

/**
 * Kiểm tra xem yêu cầu trả hàng có thể chuyển từ trạng thái `from` sang `to` hay không.
 */
export function canTransitionReturn(from, to) {
  return (RETURN_TRANSITIONS[from] || []).includes(to);
}

/**
 * Kiểm tra quyền thao tác theo từng nhóm bước xử lý hoàn/trả hàng
 * (duyệt yêu cầu, điều phối lấy hàng, hoặc xác nhận nhập kho).
 */
export function canManageReturnStatus(user, status) {
  if (user.role === 'ADMIN' || user.permissions.includes('returns.manage')) {
    return true;
  }

  let permission = 'returns.receive';
  if (['APPROVED', 'REJECTED'].includes(status)) {
    permission = 'returns.review';
  } else if (['PICKUP_REQUESTED', 'PICKUP_FAILED', 'PICKED_UP'].includes(status)) {
    permission = 'returns.pickup';
  }

  return user.permissions.includes(permission);
}

/**
 * Chặn chuyển trạng thái đơn hàng trái quy trình.
 */
export function assertTransition(from, to) {
  if (!transitions[from]?.includes(to)) {
    throw Errors.conflict(`Cannot transition order from ${from} to ${to}`);
  }
}

/**
 * Giữ chỗ (reserve) tồn kho cho từng sản phẩm khi tạo đơn và ghi nhật ký biến động kho.
 */
export async function reserveOrderItemStock(conn, { orderId, orderItemId, variantId, quantity, actorId }) {
  const ok = await repo.reserveInventoryForOrderItem(conn, { variantId, quantity });
  if (!ok) {
    return false;
  }

  const inv = await repo.findInventorySnapshot(conn, variantId);
  await repo.insertInventoryMovement(conn, {
    variantId,
    orderItemId,
    actorId,
    action: 'RESERVE',
    onHandDelta: 0,
    reservedDelta: quantity,
    onHandAfter: inv.on_hand,
    reservedAfter: inv.reserved,
    unitCost: 0,
    eventKey: `order:${orderId}:reserve:${orderItemId}`,
  });

  return true;
}

/**
 * Thực hiện chuyển trạng thái đơn hàng kèm đồng bộ tồn kho:
 * - Xuất kho (trừ on_hand và reserved) khi chuyển từ PREPARING -> SHIPPING.
 * - Hoàn kho từ DELIVERY_FAILED -> CANCELLED chỉ cho phép khi đã xác nhận nhận lại hàng vật lý.
 */
export async function changeOrderStatus(conn, order, toStatus, actorId, reason, { receivedBack = false } = {}) {
  assertTransition(order.status, toStatus);
  if (toStatus === 'CANCELLED' && order.status === 'DELIVERY_FAILED' && !receivedBack) {
    throw Errors.conflict('Confirm physical receipt before restocking a failed delivery');
  }

  if (toStatus === 'SHIPPING' && order.status === 'PREPARING') {
    const items = await repo.findOrderItemsByOrderId(conn, order.id);
    for (const item of items) {
      const stock = await repo.lockInventoryForVariant(conn, item.variant_id);
      if (!stock || Number(stock.reserved) < item.quantity || Number(stock.on_hand) < item.quantity) {
        throw Errors.conflict('Reserved stock is inconsistent');
      }
      await repo.shipInventoryItem(conn, item.variant_id, item.quantity);
      await repo.updateOrderItemUnitCost(conn, item.id, stock.avg_unit_cost);
      await repo.insertInventoryMovement(conn, {
        variantId: item.variant_id,
        orderItemId: item.id,
        actorId,
        action: 'SHIP',
        onHandDelta: -item.quantity,
        reservedDelta: -item.quantity,
        onHandAfter: Number(stock.on_hand) - item.quantity,
        reservedAfter: Number(stock.reserved) - item.quantity,
        unitCost: stock.avg_unit_cost,
        eventKey: `order:${order.id}:ship:${item.id}`,
      });
    }
    await repo.upsertShipmentShipping(conn, order.id);
  }

  if (toStatus === 'SHIPPING' && order.status === 'DELIVERY_FAILED') {
    await repo.updateShipmentStatus(conn, order.id, 'SHIPPING');
  }

  if (toStatus === 'CANCELLED') {
    if (order.status !== 'PENDING_PAYMENT') {
      const items = await repo.findOrderItemsByOrderId(conn, order.id);
      for (const item of items) {
        const stock = await repo.lockInventoryForVariant(conn, item.variant_id);
        if (!stock || (order.status !== 'DELIVERY_FAILED' && Number(stock.reserved) < item.quantity)) {
          throw Errors.conflict('Reserved stock is inconsistent');
        }
        const isFailedReturn = order.status === 'DELIVERY_FAILED';
        if (isFailedReturn) await repo.restockOnHandInventory(conn, item.variant_id, item.quantity);
        else await repo.releaseReservedInventory(conn, item.variant_id, item.quantity);

        await repo.insertInventoryMovement(conn, {
          variantId: item.variant_id,
          orderItemId: item.id,
          actorId,
          action: isFailedReturn ? 'RETURN' : 'RELEASE',
          onHandDelta: isFailedReturn ? item.quantity : 0,
          reservedDelta: isFailedReturn ? 0 : -item.quantity,
          onHandAfter: Number(stock.on_hand) + (isFailedReturn ? item.quantity : 0),
          reservedAfter: Number(stock.reserved) - (isFailedReturn ? 0 : item.quantity),
          unitCost: stock.avg_unit_cost,
          eventKey: `order:${order.id}:release:${item.id}`,
        });
      }
    }
    await repo.updateCouponRedemptionStatus(conn, order.id, 'RELEASED');
    const paid = await repo.findLatestPaidPaymentForOrder(conn, order.id);
    if (paid) {
      await repo.insertPendingRefund(conn, {
        paymentId: paid.id,
        amount: paid.amount,
        reason: reason || 'Order cancelled',
      });
    }
    if (order.status === 'DELIVERY_FAILED') {
      await repo.updateShipmentStatus(conn, order.id, 'RETURNED');
    }
  }

  if (toStatus === 'DELIVERED') await repo.updateShipmentStatus(conn, order.id, 'DELIVERED');
  if (toStatus === 'DELIVERY_FAILED') await repo.updateShipmentStatus(conn, order.id, 'DELIVERY_FAILED');

  if (toStatus === 'COMPLETED') {
    const paid = await repo.findAnyPaidPaymentForOrder(conn, order.id);
    if (!paid) throw Errors.conflict('Confirm payment collection before completing the order');
    await repo.updateCouponRedemptionStatus(conn, order.id, 'USED');
  }

  await repo.updateOrderStatusRow(conn, order.id, toStatus, toStatus === 'COMPLETED' ? new Date() : null);
  await repo.insertOrderStatusHistory(conn, {
    orderId: order.id,
    actorId,
    fromStatus: order.status,
    toStatus,
    reason,
  });
  if (order.user_id) {
    const notif = buildOrderStatusNotification(toStatus, order.code || `#${order.id}`, reason);
    await repo.insertOrderNotification(conn, {
      userId: order.user_id,
      orderId: order.id,
      title: notif.title,
      body: notif.body,
    });
  }
}

/**
 * Tạo nội dung thông báo tiếng Việt gửi cho khách hàng tương ứng với từng trạng thái đơn hàng.
 */
function buildOrderStatusNotification(status, orderCode, reason) {
  const code = orderCode || '';
  switch (status) {
    case 'PENDING_PAYMENT':
      return {
        title: `Đơn hàng ${code} chờ thanh toán`,
        body: `Đơn hàng ${code} đã được tạo. Vui lòng hoàn tất thanh toán trực tuyến.`,
      };
    case 'PENDING_CONFIRMATION':
      return {
        title: `Đặt hàng thành công ${code}`,
        body: `Đơn hàng ${code} đã được tiếp nhận và đang chờ nhân viên xác nhận.`,
      };
    case 'CONFIRMED':
      return {
        title: `Đơn hàng ${code} đã được xác nhận`,
        body: `Đơn hàng ${code} đã được xác nhận và sẽ sớm được chuẩn bị.`,
      };
    case 'PREPARING':
      return {
        title: `Đang chuẩn bị đơn hàng ${code}`,
        body: `FURNI STUDIO đang đóng gói sản phẩm cho đơn hàng ${code}.`,
      };
    case 'SHIPPING':
      return {
        title: `Đơn hàng ${code} đang được giao`,
        body: `Đơn hàng ${code} đã bàn giao cho đơn vị vận chuyển.`,
      };
    case 'DELIVERED':
      return {
        title: `Đơn hàng ${code} đã giao thành công`,
        body: `Đơn hàng ${code} đã giao tới bạn. Vui lòng kiểm tra và xác nhận đã nhận hàng.`,
      };
    case 'DELIVERY_FAILED':
      return {
        title: `Giao đơn hàng ${code} chưa thành công`,
        body: `Đơn hàng ${code} giao chưa thành công. Nhân viên sẽ liên hệ hỗ trợ bạn.`,
      };
    case 'COMPLETED':
      return {
        title: `Đơn hàng ${code} đã hoàn thành`,
        body: `Cảm ơn bạn đã mua sắm! Đơn hàng ${code} đã hoàn tất.`,
      };
    case 'CANCELLED':
      return {
        title: `Đơn hàng ${code} đã bị hủy`,
        body: reason ? `Đơn hàng ${code} đã bị hủy: ${reason}` : `Đơn hàng ${code} đã được hủy.`,
      };
    default:
      return {
        title: `Cập nhật đơn hàng ${code}`,
        body: `Đơn hàng ${code} đã chuyển sang trạng thái ${status}.`,
      };
  }
}

/**
 * Phân bổ tổng tiền giảm giá theo tỷ lệ giá trị từng dòng sản phẩm.
 * Phần dư làm tròn được dồn vào dòng cuối cùng để tổng phân bổ khớp chính xác với `discountTotal`.
 */
export function allocateLineDiscounts(items, subtotal, discountTotal) {
  let allocated = 0;
  return items.map((item, index) => {
    if (subtotal === 0 || discountTotal === 0) return 0;
    const share =
      index === items.length - 1
        ? discountTotal - allocated
        : Number((BigInt(discountTotal) * BigInt(item.variant.selling_price) * BigInt(item.quantity)) / BigInt(subtotal));
    allocated += share;
    return share;
  });
}

/**
 * Tạo đơn hàng mới cho khách hàng trong transaction:
 * kiểm tra idempotency, khóa tồn kho theo thứ tự variantId tăng dần (tránh deadlock),
 * tính phí vận chuyển/giảm giá và giữ chỗ tồn kho ngay nếu thanh toán COD.
 */
export async function createCustomerOrder({ userId, body, idempotencyKey }) {
  const isOnline = body.paymentMethod === 'ONLINE';
  if (isOnline && (!env.payment.tmnCode || !env.payment.hashSecret || !env.payment.returnUrl)) {
    throw Errors.internal('VNPay sandbox is not configured');
  }

  const key = idempotencyKey.trim();
  const requestHash = crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');

  try {
    return await withTransaction(async (conn) => {
      const existing = await repo.findOrderByIdempotency(conn, userId, key);
      if (existing) {
        if (existing.request_hash !== requestHash) {
          throw Errors.conflict('Idempotency-Key reused with different payload');
        }
        return {
          id: String(existing.id),
          code: existing.code,
          status: existing.status,
          total: String(existing.total),
          idempotentReplay: true,
        };
      }

      const address = await repo.findUserAddressById(conn, body.addressId, userId);
      if (!address) throw Errors.notFound('Shipping address not found');

      // Sắp xếp variantId tăng dần để khóa hàng theo thứ tự cố định, tránh deadlock khi nhiều đơn đặt cùng lúc
      const sortedItems = [...body.items].sort((a, b) => Number(a.variantId) - Number(b.variantId));
      let subtotal = 0;
      const hydratedItems = [];

      for (const item of sortedItems) {
        const v = await repo.findActiveVariantForOrder(conn, item.variantId);
        if (!v) throw Errors.notFound(`Variant ${item.variantId} is not available`);

        const available = await repo.lockVariantAvailableStock(conn, item.variantId);
        if (available === null || available < item.quantity) {
          throw Errors.conflict(`Insufficient stock for SKU ${v.sku}`);
        }

        const lineTotal = Number(v.selling_price) * item.quantity;
        if (!Number.isSafeInteger(lineTotal) || !Number.isSafeInteger(subtotal + lineTotal)) {
          throw Errors.badRequest('Order amount exceeds supported range');
        }
        subtotal += lineTotal;
        hydratedItems.push({ ...item, variant: v });
      }

      const { fee } = await calculateShippingQuote(conn, body.shippingMethod, body.deliveryCoords);
      const { coupon, discount: discountTotal } = await couponDiscount(conn, body.couponCode, userId, subtotal, true, fee);
      const total = subtotal - discountTotal + fee;
      if (body.expectedTotal !== undefined && BigInt(body.expectedTotal) !== BigInt(total)) {
        throw Errors.conflict('Order total changed; review the latest quote');
      }

      const initialStatus = isOnline ? 'PENDING_PAYMENT' : 'PENDING_CONFIRMATION';
      const expiresAt = isOnline ? new Date(Date.now() + env.payment.expireMinutes * 60 * 1000) : null;
      const orderCode = `ORD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const orderId = await repo.insertOrder(conn, {
        userId,
        code: orderCode,
        status: initialStatus,
        paymentMethod: body.paymentMethod,
        addressSnapshot: address,
        shippingMethod: body.shippingMethod,
        subtotal,
        discountTotal,
        shippingFee: fee,
        total,
        expiresAt,
        idempotencyKey: key,
        requestHash,
      });

      if (coupon) await repo.reserveCouponForOrder(conn, coupon.id, orderId, userId);

      const allocatedList = allocateLineDiscounts(
        hydratedItems,
        subtotal,
        coupon?.apply_to === 'SHIPPING' ? 0 : discountTotal
      );
      for (const [index, item] of hydratedItems.entries()) {
        const orderItemId = await repo.insertOrderItem(conn, {
          orderId,
          variantId: item.variantId,
          skuSnapshot: item.variant.sku,
          nameSnapshot: item.variant.product_name,
          variantSnapshot: {
            color: item.variant.color_name,
            material: item.variant.material_name,
            dimensions: `${item.variant.length_cm}x${item.variant.width_cm}x${item.variant.height_cm}cm`,
          },
          quantity: item.quantity,
          unitPrice: item.variant.selling_price,
          discountAllocated: allocatedList[index],
          aiSessionId: item.aiSessionId,
          visualizationId: item.visualizationId,
        });

        if (!isOnline) {
          const reserved = await reserveOrderItemStock(conn, {
            orderId,
            orderItemId,
            variantId: item.variantId,
            quantity: item.quantity,
            actorId: userId,
          });
          if (!reserved) throw Errors.conflict(`Insufficient stock for SKU ${item.variant.sku}`);
        }
      }

      await repo.insertOrderStatusHistory(conn, {
        orderId,
        actorId: userId,
        fromStatus: null,
        toStatus: initialStatus,
        reason: isOnline ? 'Awaiting VNPay payment' : 'Order created',
      });
      const notif = buildOrderStatusNotification(initialStatus, orderCode);
      await repo.insertOrderNotification(conn, {
        userId,
        orderId,
        title: notif.title,
        body: notif.body,
      });
      if (!isOnline) {
        await repo.deletePurchasedCartItems(conn, userId, sortedItems.map((i) => i.variantId));
      }

      return { id: orderId, code: orderCode, status: initialStatus, total: String(total) };
    });
  } catch (err) {
    // Xử lý race condition khi hai request cùng Idempotency-Key chạy song song và cùng vượt qua bước kiểm tra ban đầu
    if (err.code === 'ER_DUP_ENTRY') {
      const existing = await repo.findOrderByIdempotency(getPool(), userId, key);
      if (existing) {
        if (existing.request_hash !== requestHash) {
          throw Errors.conflict('Idempotency-Key reused with different payload');
        }
        return {
          id: String(existing.id),
          code: existing.code,
          status: existing.status,
          total: String(existing.total),
          idempotentReplay: true,
        };
      }
    }
    throw err;
  }
}

/**
 * Lấy danh sách đơn hàng của khách hàng theo trang và trạng thái tùy chọn.
 */
export async function listCustomerOrders(userId, query) {
  const { page, limit, offset } = parsePagination(query);
  const status = typeof query.status === 'string' && query.status.trim() ? query.status.trim() : null;
  const { rows, total } = await repo.findCustomerOrders(userId, { status, limit, offset });
  return { rows, meta: { page, limit, total } };
}

/** Lấy số lượng đơn hàng theo từng tab của khách hàng. */
export const listCustomerOrderTabCounts = (userId) => repo.findCustomerOrderTabCounts(userId);
/** Đánh dấu đã xem cho một tab đơn hàng của khách hàng. */
export const markCustomerOrderTabSeen = (userId, tab) => repo.markCustomerOrderTabSeen(userId, tab);

/**
 * Lấy chi tiết đơn hàng của khách hàng (bao gồm sản phẩm, lịch sử, hoàn trả và vận chuyển).
 */
export async function getCustomerOrder(userId, orderId) {
  const order = await repo.findCustomerOrderById(orderId, userId);
  if (!order) throw Errors.notFound('Order not found');
  return { ...order, ...(await repo.findOrderDetails(orderId)) };
}

/**
 * Khách hàng hủy đơn hàng khi đơn còn ở trạng thái PENDING_PAYMENT hoặc PENDING_CONFIRMATION.
 */
export async function cancelCustomerOrder(userId, orderId, reason) {
  await withTransaction(async (conn) => {
    const order = await repo.lockCustomerOrderById(conn, orderId, userId);
    if (!order) throw Errors.notFound('Order not found');
    if (!['PENDING_PAYMENT', 'PENDING_CONFIRMATION'].includes(order.status)) {
      throw Errors.conflict(`Cannot cancel order in status ${order.status}`);
    }
    await changeOrderStatus(conn, order, 'CANCELLED', userId, reason || 'Cancelled by customer');
  });
  return { id: orderId, status: 'CANCELLED' };
}

/**
 * Khách hàng xác nhận đã nhận hàng để chuyển đơn từ DELIVERED sang COMPLETED.
 */
export async function confirmCustomerReceipt(userId, orderId) {
  await withTransaction(async (conn) => {
    const order = await repo.lockCustomerOrderById(conn, orderId, userId);
    if (!order) throw Errors.notFound('Order not found');
    if (order.status !== 'DELIVERED') {
      throw Errors.conflict(`Cannot confirm receipt in status ${order.status}`);
    }
    await changeOrderStatus(conn, order, 'COMPLETED', userId, 'Confirmed by customer');
  });
  return { id: orderId, status: 'COMPLETED' };
}

/**
 * Lấy danh sách đơn hàng cho quản trị viên kèm bộ lọc trạng thái, từ khóa và phân trang.
 */
export async function listAdminOrders(query) {
  const { page, limit, offset } = parsePagination(query);
  const status = typeof query.status === 'string' && query.status.trim() ? query.status.trim() : null;
  const q = typeof query.q === 'string' && query.q.trim() ? query.q.trim() : null;
  const { rows, total, summary } = await repo.findAdminOrders({ status, q, limit, offset });
  return { rows, meta: { page, limit, total, summary } };
}

/**
 * Lấy chi tiết một đơn hàng bất kỳ cho quản trị viên.
 */
export async function getAdminOrder(orderId) {
  const order = await repo.findAdminOrderById(orderId);
  if (!order) throw Errors.notFound('Order not found');
  return { ...order, ...(await repo.findOrderDetails(orderId)) };
}

/**
 * Quản trị viên cập nhật trạng thái đơn hàng kèm ghi nhận audit log.
 */
export async function updateAdminOrderStatus(req, orderId, { toStatus, reason, receivedBack }) {
  await withTransaction(async (conn) => {
    const order = await repo.lockOrderById(conn, orderId);
    if (!order) throw Errors.notFound('Order not found');
    await changeOrderStatus(conn, order, toStatus, req.user.id, reason, { receivedBack });
    await audit(conn, req, 'ORDER_STATUS', 'order', order.id, { from: order.status, to: toStatus });
  });
  return { id: orderId, status: toStatus };
}

/**
 * Cập nhật thông tin đơn vị vận chuyển và mã vận đơn cho đơn hàng đang giao.
 */
export async function updateOrderShipment(req, orderId, { carrier, trackingCode }) {
  await withTransaction(async (conn) => {
    const order = await repo.lockShippableOrder(conn, orderId);
    if (!order) throw Errors.conflict('Order has not shipped');
    const affected = await repo.updateShipmentTracking(conn, orderId, carrier, trackingCode);
    if (!affected) throw Errors.notFound('Shipment not found');
    await audit(conn, req, 'SHIPMENT_UPDATE', 'order', orderId, { carrier, trackingCode });
  });
  return { updated: true };
}

// Nghiệp vụ hoàn trả hàng (Return operations)

/**
 * Lấy danh sách yêu cầu trả hàng của khách hàng.
 */
export async function listCustomerReturns(userId) {
  return repo.findCustomerReturns(userId);
}

/**
 * Lấy phần trăm phí trả hàng áp dụng cho trường hợp lỗi/đổi ý từ phía khách hàng.
 */
export async function getReturnPolicy() {
  return { customerFeePercent: await repo.getReturnFeePercent(getPool()) };
}

/**
 * Tính phí trả hàng và số tiền hoàn thực nhận theo basis points (làm tròn nửa lên).
 */
export function calculateReturnRefund(gross, rateBps) {
  const amount = BigInt(gross);
  if (amount < 0n || !Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10000) {
    throw Errors.badRequest('Invalid return refund calculation');
  }
  const fee = (amount * BigInt(rateBps) + 5000n) / 10000n;
  return { fee, net: amount - fee };
}

/**
 * Tạo yêu cầu trả hàng cho khách hàng: tải ảnh minh chứng, mã hóa thông tin tài khoản nhận hoàn tiền,
 * kiểm tra số lượng hợp lệ và phí trả hàng (nếu do khách hàng đổi ý) trước khi lưu DB.
 */
export async function createCustomerReturn(
  userId,
  { orderId, reason, reasonCategory, acceptedFeePercent, feeAccepted, items, refundBank },
  files = []
) {
  if (files.length < 1 || files.length > 5) {
    throw Errors.badRequest('Vui lòng đính kèm từ 1 đến 5 ảnh minh chứng');
  }
  const existing = await repo.findCustomerOrderById(orderId, userId);
  if (!existing || !['DELIVERED', 'COMPLETED'].includes(existing.status)) {
    throw Errors.conflict('Order is not eligible for return');
  }
  const reasonCode = returnFeeApplies(reasonCategory) ? 'CUSTOMER_REASON' : 'STORE_FAULT';
  const description = reason.trim()
    ? `${RETURN_REASON_LABELS[reasonCategory]}: ${reason.trim()}`
    : RETURN_REASON_LABELS[reasonCategory];
  const bank = {
    ciphertext: encryptBankDetails(refundBank),
    bankName: refundBank.bankName,
    accountLast4: refundBank.accountNumber.slice(-4),
    accountHolder: refundBank.accountHolder,
  };
  const id = await saveWithImages({
    files,
    ownerUserId: userId,
    purpose: 'RETURN_EVIDENCE',
    folder: `honloang/returns/${orderId}`,
    privateImages: true,
    persist: async (conn, uploads) => {
      const order = await repo.lockCustomerOrderById(conn, orderId, userId);
      if (!order || !['DELIVERED', 'COMPLETED'].includes(order.status)) {
        throw Errors.conflict('Order is not eligible for return');
      }
      if (new Set(items.map((i) => i.orderItemId)).size !== items.length) {
        throw Errors.badRequest('Duplicate return item');
      }
      for (const item of items) {
        const orderItem = await repo.findOrderItemForReturn(conn, item.orderItemId, orderId);
        if (!orderItem) throw Errors.notFound('Order item not found');
        const claimed = await repo.sumClaimedReturnQty(conn, item.orderItemId);
        if (claimed + item.quantity > orderItem.quantity) {
          throw Errors.conflict('Return quantity exceeds purchased quantity');
        }
      }
      const rate = reasonCode === 'CUSTOMER_REASON' ? await repo.getReturnFeePercent(conn) : 0;
      // Chặn trường hợp chính sách phí vừa thay đổi giữa lúc khách mở form và lúc gửi yêu cầu
      if (reasonCode === 'CUSTOMER_REASON' && (!feeAccepted || acceptedFeePercent !== rate)) {
        throw Errors.conflict('Return fee changed; review and accept the current fee');
      }
      const returnId = await repo.insertReturnRequest(conn, {
        orderId,
        userId,
        reason: description,
        reasonCode,
        reasonCategory,
        feeRateBps: Math.round(rate * 100),
        refundBank: bank,
      });
      for (const item of items) {
        await repo.insertReturnItem(conn, {
          returnId,
          orderItemId: item.orderItemId,
          quantity: item.quantity,
        });
      }
      for (const [index, upload] of uploads.entries()) {
        const mediaId = await insertAttachment(conn, {
          ownerUserId: userId,
          purpose: 'RETURN_EVIDENCE',
          uploaded: upload,
        });
        await repo.insertReturnImage(conn, returnId, mediaId, index);
      }
      return returnId;
    },
  });
  return { id, status: 'REQUESTED' };
}

/**
 * Lấy danh sách yêu cầu trả hàng phân trang cho quản trị viên.
 */
export async function listAdminReturns(query = {}) {
  const { page, limit, offset } = parsePagination(query);
  const { rows, total } = await repo.findAdminReturns({ limit, offset });
  return { rows, meta: { page, limit, total } };
}

/**
 * Lấy chi tiết một yêu cầu trả hàng cho quản trị viên.
 */
export async function getAdminReturnDetail(id) {
  const detail = await repo.findAdminReturnById(id);
  if (!detail) throw Errors.notFound('Return not found');
  return detail;
}

/**
 * Quản trị viên/nhân viên chuyển trạng thái yêu cầu trả hàng:
 * kiểm tra quyền theo từng mốc, cập nhật vận chuyển thu hồi, nhập kho hàng hoàn
 * và tạo yêu cầu hoàn tiền thủ công khi hàng đã được nhận lại (RECEIVED).
 */
export async function updateAdminReturnStatus(
  req,
  returnId,
  { status, restock, reasonCode, note, carrier, trackingCode }
) {
  if (!canManageReturnStatus(req.user, status)) throw Errors.forbidden('Role cannot update this return milestone');
  await withTransaction(async (conn) => {
    const row = await repo.lockReturnById(conn, returnId);
    if (!row) throw Errors.notFound('Return not found');
    const from = row.status;
    if (!canTransitionReturn(from, status)) {
      throw Errors.conflict('Invalid return transition');
    }
    if (status === 'REJECTED' && (!note || note.length < 10)) {
      throw Errors.badRequest('Vui lòng nêu rõ lý do từ chối (ít nhất 10 ký tự)');
    }
    if (status === 'RECEIVED' && (!note || note.length < 10)) {
      throw Errors.badRequest('Vui lòng ghi lại tình trạng hàng nhận (ít nhất 10 ký tự)');
    }
    if (status === 'PICKUP_REQUESTED' && (!carrier || !trackingCode)) {
      throw Errors.badRequest('Cần tên đơn vị vận chuyển và mã vận đơn trả hàng');
    }
    if (status === 'PICKED_UP' && (!row.pickup_carrier || !row.pickup_tracking_code || !note || note.length < 10)) {
      throw Errors.badRequest('Cần ghi nhận bằng chứng lấy hàng và mã vận đơn trước khi xác nhận');
    }
    if (status === 'PICKUP_FAILED' && (!note || note.length < 10)) {
      throw Errors.badRequest('Cần nêu rõ lý do đơn vị vận chuyển chưa lấy được hàng');
    }
    if (status === 'PICKUP_REQUESTED') {
      await conn.query(
        `UPDATE return_requests
         SET pickup_carrier = ?, pickup_tracking_code = ?, pickup_failure_reason = NULL, pickup_requested_at = NOW(3)
         WHERE id = ?`,
        [carrier, trackingCode, returnId]
      );
    }
    if (status === 'PICKUP_FAILED') {
      await conn.query('UPDATE return_requests SET pickup_failure_reason = ? WHERE id = ?', [note, returnId]);
    }
    if (status === 'PICKED_UP') {
      await conn.query('UPDATE return_requests SET picked_up_at = NOW(3) WHERE id = ?', [returnId]);
    }

    if (status === 'APPROVED') {
      if (!reasonCode) throw Errors.badRequest('Staff must confirm the reason for returning goods');
      if (reasonCode === 'CUSTOMER_REASON' && row.reason_code !== 'CUSTOMER_REASON') {
        throw Errors.conflict('Customer must accept the return fee before approval');
      }
      await conn.query('UPDATE return_requests SET reason_code = ? WHERE id = ?', [reasonCode, returnId]);
    }
    if (['APPROVED', 'REJECTED'].includes(status)) {
      await conn.query('UPDATE return_requests SET decision_note = ? WHERE id = ?', [note || null, returnId]);
    }
    if (status === 'RECEIVED') {
      await conn.query('UPDATE return_requests SET inspection_note = ? WHERE id = ?', [note || null, returnId]);
    }

    if (status === 'RECEIVED') {
      const items = await repo.findReturnItemsWithOrderInfo(conn, returnId);
      const restockMap = new Map((restock || []).map((i) => [i.orderItemId, i.quantity]));
      if (restockMap.size !== items.length || (restock || []).length !== items.length) {
        throw Errors.badRequest('Specify restock quantity for every return item');
      }
      for (const item of items) {
        const quantity = restockMap.get(String(item.order_item_id));
        if (quantity === undefined || quantity > item.quantity) {
          throw Errors.badRequest('Invalid restock quantity');
        }
        const previousQty = await repo.sumPriorReceivedReturnQty(conn, item.order_item_id);
        const purchasedQty = BigInt(item.purchased_quantity);
        const allocated = BigInt(item.discount_allocated);
        // Tính phần giảm giá đã phân bổ tương ứng với số lượng trả bằng hiệu lũy kế để không bị lệch làm tròn khi trả nhiều lần
        const discountShare =
          (allocated * (previousQty + BigInt(item.quantity))) / purchasedQty -
          (allocated * previousQty) / purchasedQty;
        const refundAmount = BigInt(item.unit_price) * BigInt(item.quantity) - discountShare;
        await repo.updateReturnItemRestock(conn, item.id, quantity, refundAmount);
        if (!quantity) continue;

        const stock = await repo.lockInventoryForVariant(conn, item.variant_id);
        if (!stock) throw Errors.conflict('Inventory record missing');
        await repo.restockOnHandInventory(conn, item.variant_id, quantity);
        await repo.insertInventoryMovement(conn, {
          variantId: item.variant_id,
          orderItemId: item.order_item_id,
          actorId: req.user.id,
          action: 'RETURN',
          onHandDelta: quantity,
          reservedDelta: 0,
          onHandAfter: Number(stock.on_hand) + quantity,
          reservedAfter: stock.reserved,
          unitCost: stock.avg_unit_cost,
          eventKey: `return:${returnId}:item:${item.id}`,
        });
      }

      const paid = await repo.findLatestPaidPaymentForOrder(conn, row.order_id);
      const paymentMethod = await repo.findOrderPaymentMethod(conn, row.order_id);
      if (paymentMethod === 'COD' && !paid) {
        throw Errors.conflict('Confirm COD collection before receiving the return');
      }
      if (!paid) throw Errors.conflict('Confirm payment collection before receiving the return');
      const gross = BigInt(await repo.sumReturnRefundAmount(conn, returnId) || 0);
      const rate = row.reason_code === 'CUSTOMER_REASON' ? Number(row.customer_fee_rate_bps) / 100 : 0;
      if (!Number.isFinite(rate) || rate < 0 || rate > 100 || Math.abs(rate * 100 - Math.round(rate * 100)) >= 1e-6) {
        throw Errors.conflict('Return fee configuration is invalid');
      }
      const feeRateBps = Math.round(rate * 100);
      const { fee, net } = calculateReturnRefund(gross, feeRateBps);
      if (net > 0n) {
        await repo.insertPendingRefund(conn, {
          paymentId: paid.id,
          returnId,
          amount: net.toString(),
          grossAmount: gross.toString(),
          feeAmount: fee.toString(),
          feeRateBps,
          reason: row.reason,
          refundBank: {
            ciphertext: row.refund_bank_details_ciphertext,
            bankName: row.refund_bank_name,
            accountLast4: row.refund_bank_account_last4,
            accountHolder: row.refund_beneficiary_name,
          },
        });
      }
    }

    if (status === 'RESOLVED' && (await repo.hasUnresolvedRefundForReturn(conn, returnId))) {
      throw Errors.conflict('Confirm refund before resolving the return');
    }

    await repo.updateReturnStatus(conn, returnId, status);
    await audit(conn, req, 'RETURN_STATUS', 'return', returnId, {
      from, to: status, note: note || null,
      ...(status === 'PICKUP_REQUESTED' ? { carrier, trackingCode } : {}),
    });
    if (['PICKUP_REQUESTED', 'PICKED_UP', 'PICKUP_FAILED'].includes(status)) {
      const title =
        status === 'PICKUP_REQUESTED'
          ? 'Đơn vị vận chuyển đến lấy hàng hoàn'
          : status === 'PICKUP_FAILED'
            ? 'Chưa lấy được hàng hoàn'
            : 'Đơn vị vận chuyển đã lấy hàng hoàn';
      const body =
        status === 'PICKUP_REQUESTED'
          ? `Đơn vị ${carrier} sẽ đến lấy hàng hoàn. Mã vận đơn: ${trackingCode}.`
          : status === 'PICKUP_FAILED'
            ? `Chưa lấy được hàng hoàn: ${note}. Cửa hàng sẽ sắp xếp lại.`
            : `Đơn vị ${row.pickup_carrier} đã lấy hàng hoàn. Mã vận đơn: ${row.pickup_tracking_code}.`;
      await conn.query(
        `INSERT INTO notifications (user_id, type, title, body, order_id)
         VALUES (?, 'ORDER_STATUS', ?, ?, ?)`,
        [row.user_id, title, body, row.order_id]
      );
    }
  });
  return { id: returnId, status };
}
