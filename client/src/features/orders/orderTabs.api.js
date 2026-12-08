import { apiRequest } from '../../services/api.js';

/** Lấy số lượng cập nhật đơn hàng chưa xem theo từng tab trạng thái của khách hàng. */
export function fetchOrderTabCounts() {
  return apiRequest('/orders/tabs/counts');
}

/** Đánh dấu một tab trạng thái đơn hàng là đã xem để đặt lại bộ đếm mới. */
export function markOrderTabSeen(tab) {
  return apiRequest(`/orders/tabs/${encodeURIComponent(tab)}/seen`, { method: 'POST' });
}
