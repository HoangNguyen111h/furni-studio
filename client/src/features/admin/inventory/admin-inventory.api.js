import { apiRequest } from '../../../services/api.js';

export function fetchInventories({ lowStock = false, page = 1, limit = 20 } = {}) {
  return apiRequest(`/admin/inventory?page=${page}&limit=${limit}${lowStock ? '&lowStock=true' : ''}`);
}

export function fetchStockDocuments(page = 1) {
  return apiRequest(`/admin/inventory/stock-documents?page=${page}`);
}

export function fetchMovements(page = 1) {
  return apiRequest(`/admin/inventory/movements?page=${page}`);
}

export function fetchSuppliers(page = 1, limit = 20) {
  return apiRequest(`/admin/suppliers?page=${page}&limit=${limit}`);
}

export function createSupplier(body) {
  return apiRequest('/admin/suppliers', { method: 'POST', body });
}

export function updateSupplier(id, body) {
  return apiRequest(`/admin/suppliers/${id}`, { method: 'PATCH', body });
}

export function createStockDocument(body) {
  return apiRequest('/admin/inventory/stock-documents', { method: 'POST', body });
}

export function postStockDocument(id) {
  return apiRequest(`/admin/inventory/stock-documents/${id}/post`, { method: 'POST' });
}
