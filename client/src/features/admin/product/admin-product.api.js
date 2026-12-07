import { apiRequest } from '../../../services/api.js';

export function fetchAdminProducts(params = {}) {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.status) qs.set('status', params.status);
  if (params.categoryId) qs.set('categoryId', params.categoryId);
  if (params.page > 1) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  return apiRequest(`/admin/products?${qs.toString()}`);
}

let productMetaPromise;

export function fetchProductMeta({ force = false } = {}) {
  if (!force && productMetaPromise) return productMetaPromise;
  productMetaPromise = Promise.all([
    apiRequest('/admin/categories'),
    apiRequest('/admin/brands'),
    apiRequest('/admin/styles'),
    apiRequest('/admin/colors'),
    apiRequest('/admin/materials'),
  ]).then(([categories, brands, styles, colors, materials]) => ({
    categories: categories.data || [],
    brands: brands.data || [],
    styles: styles.data || [],
    colors: colors.data || [],
    materials: materials.data || [],
  })).catch((err) => { productMetaPromise = null; throw err; });
  return productMetaPromise;
}

export function createCategory(body) {
  return apiRequest('/admin/categories', { method: 'POST', body });
}

export function updateCategory(id, body) {
  return apiRequest(`/admin/categories/${id}`, { method: 'PATCH', body });
}

export function createAttribute(type, body) {
  return apiRequest(`/admin/${type}`, { method: 'POST', body });
}

export function updateAttribute(type, id, body) {
  return apiRequest(`/admin/${type}/${id}`, { method: 'PATCH', body });
}

export function createProduct(body) {
  return apiRequest('/admin/products', { method: 'POST', body });
}

export function updateProduct(id, body) {
  return apiRequest(`/admin/products/${id}`, { method: 'PATCH', body });
}

export function bulkUpdateProductStatus(ids, status) {
  return apiRequest('/admin/products/bulk-status', { method: 'PATCH', body: { ids: ids.map(String), status } });
}

export function bulkUpdateAttributeStatus(type, ids, status) {
  return apiRequest('/admin/attributes/bulk-status', { method: 'PATCH', body: { type, ids: ids.map(String), status } });
}

export function createVariant(productId, body) {
  return apiRequest(`/admin/products/${productId}/variants`, { method: 'POST', body });
}

export function updateVariant(variantId, body) {
  return apiRequest(`/admin/variants/${variantId}`, { method: 'PATCH', body });
}

export function uploadProductImage(productId, formData) {
  return apiRequest(`/admin/products/${productId}/images`, { method: 'POST', body: formData });
}

export function deleteProductImage(imageId) {
  return apiRequest(`/admin/images/${imageId}`, { method: 'DELETE' });
}
