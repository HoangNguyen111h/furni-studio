import { apiRequest } from '../../services/api.js';

/** Lấy danh sách danh mục hiển thị trên trang chủ. */
export function fetchHomeCategories() {
  return apiRequest('/categories');
}

/** Lấy top 3 sản phẩm bán chạy nhất cho mục nổi bật trang chủ. */
export function fetchFeaturedProducts() {
  return apiRequest('/products?limit=3&sort=best_selling');
}
