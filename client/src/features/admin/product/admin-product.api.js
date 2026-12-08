import { apiRequest } from '../../../services/api.js';

/**
 * Lấy danh sách sản phẩm quản trị theo từ khóa, trạng thái, danh mục và phân trang.
 */
export function fetchAdminProducts(params = {}) {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.status) qs.set('status', params.status);
  if (params.categoryId) qs.set('categoryId', params.categoryId);
  if (params.page > 1) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  return apiRequest(`/admin/products?${qs.toString()}`);
}

// Cache promise metadata dùng chung để tránh gọi lặp lại 5 endpoint khi chuyển trang.
let productMetaPromise;

/**
 * Tải đồng thời danh mục, thương hiệu, phong cách, màu sắc và chất liệu cho form sản phẩm.
 * @param {object} [options]
 * @param {boolean} [options.force=false] Bỏ qua cache để tải lại dữ liệu mới nhất.
 */
export function fetchProductMeta({ force = false } = {}) {
  if (!force && productMetaPromise) return productMetaPromise;
  productMetaPromise = Promise.all([
    apiRequest('/admin/categories'),
    apiRequest('/admin/brands'),
    apiRequest('/admin/styles'),
    apiRequest('/admin/colors'),
    apiRequest('/admin/materials'),
  ])
    .then(([categories, brands, styles, colors, materials]) => ({
      categories: categories.data || [],
      brands: brands.data || [],
      styles: styles.data || [],
      colors: colors.data || [],
      materials: materials.data || [],
    }))
    .catch((err) => {
      // Xóa cache khi lỗi để lần gọi sau có thể thử lại.
      productMetaPromise = null;
      throw err;
    });
  return productMetaPromise;
}

/**
 * Tạo mới một danh mục sản phẩm.
 */
export function createCategory(body) {
  return apiRequest('/admin/categories', { method: 'POST', body });
}

/**
 * Cập nhật danh mục sản phẩm theo ID.
 */
export function updateCategory(id, body) {
  return apiRequest(`/admin/categories/${id}`, { method: 'PATCH', body });
}

/**
 * Tạo mới một thuộc tính sản phẩm (brands, styles, colors, materials).
 */
export function createAttribute(type, body) {
  return apiRequest(`/admin/${type}`, { method: 'POST', body });
}

/**
 * Cập nhật thuộc tính sản phẩm theo loại và ID.
 */
export function updateAttribute(type, id, body) {
  return apiRequest(`/admin/${type}/${id}`, { method: 'PATCH', body });
}

/**
 * Tạo mới sản phẩm nội thất.
 */
export function createProduct(body) {
  return apiRequest('/admin/products', { method: 'POST', body });
}

/**
 * Cập nhật thông tin sản phẩm theo ID.
 */
export function updateProduct(id, body) {
  return apiRequest(`/admin/products/${id}`, { method: 'PATCH', body });
}

/**
 * Cập nhật hàng loạt trạng thái hiển thị của nhiều sản phẩm.
 */
export function bulkUpdateProductStatus(ids, status) {
  return apiRequest('/admin/products/bulk-status', {
    method: 'PATCH',
    body: { ids: ids.map(String), status },
  });
}

/**
 * Cập nhật hàng loạt trạng thái của nhiều thuộc tính theo loại.
 */
export function bulkUpdateAttributeStatus(type, ids, status) {
  return apiRequest('/admin/attributes/bulk-status', {
    method: 'PATCH',
    body: { type, ids: ids.map(String), status },
  });
}

/**
 * Tạo mới biến thể (SKU) cho sản phẩm.
 */
export function createVariant(productId, body) {
  return apiRequest(`/admin/products/${productId}/variants`, { method: 'POST', body });
}

/**
 * Cập nhật thông tin biến thể theo ID.
 */
export function updateVariant(variantId, body) {
  return apiRequest(`/admin/variants/${variantId}`, { method: 'PATCH', body });
}

/**
 * Tải lên hình ảnh cho sản phẩm (FormData).
 */
export function uploadProductImage(productId, formData) {
  return apiRequest(`/admin/products/${productId}/images`, { method: 'POST', body: formData });
}

/**
 * Xóa hình ảnh sản phẩm theo ID.
 */
export function deleteProductImage(imageId) {
  return apiRequest(`/admin/images/${imageId}`, { method: 'DELETE' });
}
