import { apiRequest } from '../../services/api.js';

export function fetchCatalogMeta() {
  return Promise.allSettled([apiRequest('/categories'), apiRequest('/colors')]).then(([cats, cols]) => ({
    categories: cats.status === 'fulfilled' ? cats.value.data || [] : [],
    colors: cols.status === 'fulfilled' ? cols.value.data || [] : [],
  }));
}

export function fetchPublicProducts(params) {
  const qs = new URLSearchParams();
  qs.set('limit', '16'); // 4 columns x max 4 rows
  if (params.page > 1) qs.set('page', String(params.page));
  if (params.roomType) qs.set('roomType', params.roomType);
  if (params.category) qs.set('category', params.category);
  if (params.categoryId) qs.set('categoryId', params.categoryId);
  if (params.colorId) qs.set('colorId', params.colorId);
  if (params.minPrice) qs.set('minPrice', params.minPrice);
  if (params.maxPrice) qs.set('maxPrice', params.maxPrice);
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.sort) qs.set('sort', params.sort);
  return apiRequest(`/products?${qs.toString()}`);
}
