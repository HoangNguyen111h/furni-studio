import { apiRequest } from '../../services/api.js';

export function fetchHomeCategories() {
  return apiRequest('/categories');
}

export function fetchFeaturedProducts() {
  return apiRequest('/products?limit=3&sort=best_selling');
}
