import { resolveMediaUrl } from '../../services/media.js';

/** Trả về URL ảnh sản phẩm đã tối ưu hoặc ảnh mặc định nếu thiếu. */
export function getProductImageUrl(publicId, version) {
  return resolveMediaUrl(publicId, version, { fallback: '/images/cat-sofa.jpg' });
}

/** Bản đồ nhãn, icon và lớp CSS badge cho các trạng thái đơn hàng. */
export const ORDER_STATUS_META = Object.freeze({
  PENDING_PAYMENT: { label: 'Chờ thanh toán', icon: 'payments', badgeClass: 'bg-warning-container text-on-warning-container' },
  PENDING_CONFIRMATION: { label: 'Chờ xác nhận', icon: 'hourglass_top', badgeClass: 'bg-warning-container text-on-warning-container' },
  CONFIRMED: { label: 'Đã xác nhận', icon: 'task_alt', badgeClass: 'bg-primary-container text-on-primary-container' },
  PREPARING: { label: 'Đang chuẩn bị', icon: 'inventory_2', badgeClass: 'bg-secondary-container text-on-secondary-container' },
  SHIPPING: { label: 'Đang giao hàng', icon: 'local_shipping', badgeClass: 'bg-secondary-container text-on-secondary-container' },
  DELIVERED: { label: 'Đã giao hàng', icon: 'package_2', badgeClass: 'bg-primary-container text-on-primary-container' },
  DELIVERY_FAILED: { label: 'Giao thất bại', icon: 'error', badgeClass: 'bg-error-container text-on-error-container' },
  COMPLETED: { label: 'Hoàn thành', icon: 'check_circle', badgeClass: 'bg-success-container text-on-success-container' },
  CANCELLED: { label: 'Đã hủy', icon: 'cancel', badgeClass: 'bg-error-container text-on-error-container' },
});

/** Bản đồ nhãn và lớp CSS badge cho các trạng thái yêu cầu trả hàng. */
export const RETURN_STATUS_META = Object.freeze({
  REQUESTED: { label: 'Chờ duyệt', badgeClass: 'bg-warning-container text-on-warning-container' },
  APPROVED: { label: 'Đã duyệt', badgeClass: 'bg-primary-container text-on-primary-container' },
  PICKUP_REQUESTED: { label: 'Đơn vị vận chuyển đến lấy hàng', badgeClass: 'bg-primary-container text-on-primary-container' },
  PICKUP_FAILED: { label: 'Lấy hàng chưa thành công', badgeClass: 'bg-warning-container text-on-warning-container' },
  PICKED_UP: { label: 'Đơn vị vận chuyển đã lấy hàng', badgeClass: 'bg-secondary-container text-on-secondary-container' },
  REJECTED: { label: 'Từ chối', badgeClass: 'bg-error-container text-on-error-container' },
  RECEIVED: { label: 'Đã nhận hàng hoàn', badgeClass: 'bg-secondary-container text-on-secondary-container' },
  RESOLVED: { label: 'Hoàn tất trả hàng', badgeClass: 'bg-success-container text-on-success-container' },
});

/** Nhãn hiển thị cho trạng thái thanh toán. */
export const PAYMENT_STATUS_LABELS = Object.freeze({
  PENDING: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  FAILED: 'Thanh toán thất bại',
});

/** Nhãn hiển thị cho trạng thái khoản hoàn tiền. */
export const REFUND_STATUS_LABELS = Object.freeze({
  PENDING: 'Chờ cung cấp tài khoản',
  READY_TO_TRANSFER: 'Chờ chuyển khoản',
  TRANSFER_RECORDED: 'Đã ghi chuyển khoản, cần cập nhật hồ sơ',
  COMPLETED: 'Đã hoàn tiền',
});

/** Nhãn hiển thị cho phương thức thanh toán. */
export const PAYMENT_METHOD_LABELS = Object.freeze({
  COD: 'Thanh toán khi nhận hàng (COD)',
  ONLINE: 'Thanh toán VNPay',
});

/** Nhãn hiển thị cho phương thức giao hàng. */
export const SHIPPING_METHOD_LABELS = Object.freeze({
  STANDARD: 'Giao hàng tiêu chuẩn',
  EXPRESS: 'Giao hàng nhanh',
});

/** Lấy thông tin nhãn và màu badge tương ứng với mã trạng thái. */
export function getStatusMeta(status, map = ORDER_STATUS_META) {
  return map[status] || { label: status || 'Không rõ', badgeClass: 'bg-surface-container-high text-on-surface-variant' };
}

/** Tính nhãn trạng thái tổng hợp cho khách hàng (ưu tiên hiển thị tiến trình trả hàng/hoàn tiền nếu có). */
export function getCustomerOrderStatusMeta(orderStatus, activeReturnStatus, refundStatus) {
  if (activeReturnStatus) {
    const refundLabel = refundStatus && REFUND_STATUS_LABELS[refundStatus];
    const returnLabel = getStatusMeta(activeReturnStatus, RETURN_STATUS_META).label;
    return {
      label: refundLabel ? `Trả hàng · ${refundLabel}` : `Trả hàng · ${returnLabel}`,
      icon: 'assignment_return',
      badgeClass: activeReturnStatus === 'RESOLVED' && refundStatus === 'COMPLETED'
        ? 'bg-success-container text-on-success-container'
        : getStatusMeta(activeReturnStatus, RETURN_STATUS_META).badgeClass,
    };
  }
  return getStatusMeta(orderStatus, ORDER_STATUS_META);
}

/** Parse an toàn một trường JSON chuỗi hoặc object từ API. */
export function parseJsonField(val) {
  if (!val) return null;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return null;
  }
}

/** Chuẩn hóa snapshot địa chỉ giao hàng thành tên người nhận, SĐT và dòng địa chỉ đầy đủ. */
export function formatAddress(snapshot) {
  const addr = parseJsonField(snapshot);
  if (!addr) return 'Chưa có thông tin địa chỉ';
  const parts = [addr.street_address || addr.streetAddress, addr.ward, addr.district, addr.province].filter(Boolean);
  return {
    recipient: addr.recipient_name || addr.recipientName || '',
    phone: addr.phone || '',
    line: parts.join(', '),
  };
}
