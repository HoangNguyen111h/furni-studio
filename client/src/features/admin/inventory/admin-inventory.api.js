import { apiRequest } from '../../../services/api.js';

/**
 * Lấy danh sách tồn kho theo phân trang và tùy chọn lọc sắp hết hàng.
 */
export function fetchInventories({ lowStock = false, page = 1, limit = 20 } = {}) {
  return apiRequest(
    `/admin/inventory?page=${page}&limit=${limit}${lowStock ? '&lowStock=true' : ''}`
  );
}

/**
 * Lấy danh sách phiếu nhập/xuất/kiểm kho theo trang.
 */
export function fetchStockDocuments(page = 1) {
  return apiRequest(`/admin/inventory/stock-documents?page=${page}`);
}

/**
 * Lấy nhật ký biến động tồn kho theo trang.
 */
export function fetchMovements(page = 1) {
  return apiRequest(`/admin/inventory/movements?page=${page}`);
}

/**
 * Lấy danh sách nhà cung cấp theo trang.
 */
export function fetchSuppliers(page = 1, limit = 20) {
  return apiRequest(`/admin/suppliers?page=${page}&limit=${limit}`);
}

/**
 * Tạo mới một nhà cung cấp.
 */
export function createSupplier(body) {
  return apiRequest('/admin/suppliers', { method: 'POST', body });
}

/**
 * Cập nhật thông tin nhà cung cấp theo ID.
 */
export function updateSupplier(id, body) {
  return apiRequest(`/admin/suppliers/${id}`, { method: 'PATCH', body });
}

/**
 * Tạo phiếu kho mới (nhập, xuất hoặc điều chỉnh tồn kho).
 */
export function createStockDocument(body) {
  return apiRequest('/admin/inventory/stock-documents', { method: 'POST', body });
}

/**
 * Ghi sổ (chốt) phiếu kho để cập nhật tồn kho thực tế.
 */
export function postStockDocument(id) {
  return apiRequest(`/admin/inventory/stock-documents/${id}/post`, { method: 'POST' });
}
