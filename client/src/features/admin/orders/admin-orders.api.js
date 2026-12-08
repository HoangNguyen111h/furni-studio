import { apiRequest } from '../../../services/api.js';

/**
 * Lấy danh sách đơn hàng quản trị theo trạng thái, từ khóa và phân trang.
 */
export function fetchAdminOrders({ status = '', q = '', page = 1, limit = 20 } = {}) {
  const qs = new URLSearchParams();
  if (status) qs.set('status', status);
  if (q.trim()) qs.set('q', q.trim());
  if (page > 1) qs.set('page', String(page));
  if (limit !== 20) qs.set('limit', String(limit));
  return apiRequest(`/admin/orders${qs.toString() ? `?${qs.toString()}` : ''}`);
}

/**
 * Lấy thông tin chi tiết của một đơn hàng theo ID.
 */
export function fetchAdminOrderDetail(id) {
  return apiRequest(`/admin/orders/${id}`);
}

/**
 * Cập nhật trạng thái xử lý đơn hàng.
 */
export function updateAdminOrderStatus(id, body) {
  return apiRequest(`/admin/orders/${id}/status`, { method: 'PATCH', body });
}

/**
 * Cập nhật đơn vị vận chuyển và mã vận đơn cho đơn hàng.
 */
export function updateAdminOrderShipment(id, body) {
  return apiRequest(`/admin/orders/${id}/shipment`, { method: 'PATCH', body });
}

/**
 * Xác nhận đã thu tiền mặt COD cho đơn hàng.
 */
export function collectAdminCod(id) {
  return apiRequest(`/admin/payments/orders/${id}/collect-cod`, { method: 'POST' });
}

/**
 * Lấy danh sách yêu cầu trả hàng & hoàn tiền theo trang.
 */
export function fetchAdminReturns(page = 1) {
  return apiRequest(`/admin/returns?page=${page}`);
}

/**
 * Lấy chi tiết một hồ sơ trả hàng theo ID.
 */
export function fetchAdminReturnDetail(id) {
  return apiRequest(`/admin/returns/${id}`);
}

/**
 * Cập nhật trạng thái hoặc thông tin xử lý hồ sơ trả hàng.
 */
export function updateAdminReturn(id, body) {
  return apiRequest(`/admin/returns/${id}`, { method: 'PATCH', body });
}

/**
 * Lấy danh sách giao dịch thanh toán theo phân trang.
 */
export function fetchAdminPayments({ page = 1, limit = 20 } = {}) {
  const qs = new URLSearchParams();
  if (page > 1) qs.set('page', String(page));
  if (limit !== 20) qs.set('limit', String(limit));
  return apiRequest(`/admin/payments${qs.toString() ? `?${qs.toString()}` : ''}`);
}

/**
 * Lấy danh sách yêu cầu hoàn tiền theo trang.
 */
export function fetchAdminRefunds(page = 1) {
  return apiRequest(`/admin/payments/refunds?page=${page}`);
}

/**
 * Ghi nhận đã chuyển khoản hoàn tiền cho khách.
 */
export function recordAdminRefundTransfer(id, externalRef, bankFingerprint) {
  return apiRequest(`/admin/payments/refunds/${id}/record-transfer`, {
    method: 'POST',
    body: { bankReference: externalRef, bankFingerprint },
  });
}

/**
 * Lấy thông tin tài khoản ngân hàng nhận hoàn tiền của khách.
 */
export function fetchRefundBankDetails(id) {
  return apiRequest(`/admin/payments/refunds/${id}/bank-details`);
}

/**
 * Đối soát xác nhận giao dịch hoàn tiền với sao kê ngân hàng.
 */
export function verifyAdminRefund(id, statementReference) {
  return apiRequest(`/admin/payments/refunds/${id}/verify-transfer`, {
    method: 'POST',
    body: { statementReference },
  });
}
