import { apiRequest } from '../../services/api.js';

export function fetchOrderTabCounts() {
  return apiRequest('/orders/tabs/counts');
}

export function markOrderTabSeen(tab) {
  return apiRequest(`/orders/tabs/${encodeURIComponent(tab)}/seen`, { method: 'POST' });
}
