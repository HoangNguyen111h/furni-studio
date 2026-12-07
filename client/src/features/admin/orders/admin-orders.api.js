import { apiRequest } from '../../../services/api.js';

export function fetchAdminOrders({ status = '', q = '', page = 1, limit = 20 } = {}) {
  const qs = new URLSearchParams();
  if (status) qs.set('status', status);
  if (q.trim()) qs.set('q', q.trim());
  if (page > 1) qs.set('page', String(page));
  if (limit !== 20) qs.set('limit', String(limit));
  return apiRequest(`/admin/orders${qs.toString() ? `?${qs.toString()}` : ''}`);
}

export function fetchAdminOrderDetail(id) {
  return apiRequest(`/admin/orders/${id}`);
}

export function updateAdminOrderStatus(id, body) {
  return apiRequest(`/admin/orders/${id}/status`, { method: 'PATCH', body });
}

export function updateAdminOrderShipment(id, body) {
  return apiRequest(`/admin/orders/${id}/shipment`, { method: 'PATCH', body });
}

export function collectAdminCod(id) {
  return apiRequest(`/admin/payments/orders/${id}/collect-cod`, { method: 'POST' });
}

export function fetchAdminReturns(page = 1) {
  return apiRequest(`/admin/returns?page=${page}`);
}

export function fetchAdminReturnDetail(id) {
  return apiRequest(`/admin/returns/${id}`);
}

export function updateAdminReturn(id, body) {
  return apiRequest(`/admin/returns/${id}`, { method: 'PATCH', body });
}

export function fetchAdminPayments({ page = 1, limit = 20 } = {}) {
  const qs = new URLSearchParams();
  if (page > 1) qs.set('page', String(page));
  if (limit !== 20) qs.set('limit', String(limit));
  return apiRequest(`/admin/payments${qs.toString() ? `?${qs.toString()}` : ''}`);
}

export function fetchAdminRefunds(page = 1) {
  return apiRequest(`/admin/payments/refunds?page=${page}`);
}

export function recordAdminRefundTransfer(id, externalRef, bankFingerprint) {
  return apiRequest(`/admin/payments/refunds/${id}/record-transfer`, { method: 'POST', body: { bankReference: externalRef, bankFingerprint } });
}

export function fetchRefundBankDetails(id) {
  return apiRequest(`/admin/payments/refunds/${id}/bank-details`);
}

export function verifyAdminRefund(id, statementReference) {
  return apiRequest(`/admin/payments/refunds/${id}/verify-transfer`, { method: 'POST', body: { statementReference } });
}
