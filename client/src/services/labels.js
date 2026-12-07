export const ROOM_TYPE_LABELS = Object.freeze({
  LIVING_ROOM: 'Phòng khách',
  DINING_ROOM: 'Phòng ăn',
  BEDROOM: 'Phòng ngủ',
  HOME_OFFICE: 'Phòng làm việc',
  DECOR: 'Trang trí',
});

export const PRODUCT_STATUS_LABELS = Object.freeze({
  ACTIVE: 'Đang bán',
  DRAFT: 'Bản nháp',
  HIDDEN: 'Đang ẩn',
  DISCONTINUED: 'Ngừng bán',
});

export const GENERAL_STATUS_LABELS = Object.freeze({
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngưng hoạt động',
  HIDDEN: 'Đang ẩn',
  LOCKED: 'Đã khóa',
  DRAFT: 'Bản nháp',
  POSTED: 'Đã ghi sổ',
  PENDING: 'Chờ duyệt',
  PUBLISHED: 'Đã đăng',
  REJECTED: 'Từ chối',
  DELETED: 'Đã xóa',
});

export const ROLE_LABELS = Object.freeze({
  ADMIN: 'Quản trị viên',
  STAFF: 'Nhân viên vận hành',
  CUSTOMER: 'Khách hàng',
  SALES: 'Kinh doanh / Đơn hàng',
  WAREHOUSE: 'Kho hàng',
  FINANCE: 'Tài chính / Hoàn tiền',
  SUPPORT: 'Chăm sóc khách hàng',
  CATALOG: 'Quản lý sản phẩm',
  MARKETING: 'Tiếp thị',
});

export const STOCK_ACTION_LABELS = Object.freeze({
  IMPORT: 'Nhập kho',
  ADJUST: 'Điều chỉnh',
  RETURN: 'Nhập trả',
  EXPORT: 'Xuất kho',
  SHIP: 'Xuất giao',
  RESERVE: 'Giữ chỗ',
  RELEASE: 'Nhả giữ chỗ',
});

export const SUPPORT_STATUS_LABELS = Object.freeze({
  OPEN: 'Đang mở',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
});

export const SUPPORT_TYPE_LABELS = Object.freeze({
  ORDER_ISSUE: 'Vấn đề đơn hàng',
  SIZE_ADVICE: 'Tư vấn kích thước',
  TECH_SUPPORT: 'Hỗ trợ kỹ thuật',
  OTHER: 'Yêu cầu khác',
});

export function getRoomLabel(roomType) {
  return ROOM_TYPE_LABELS[roomType] || roomType || '—';
}

export function getProductStatusLabel(status) {
  return PRODUCT_STATUS_LABELS[status] || status || '—';
}

export function getStatusLabel(status) {
  return GENERAL_STATUS_LABELS[status] || status || '—';
}

export function getRoleLabel(role, fallbackName) {
  return ROLE_LABELS[role] || fallbackName || role || '—';
}

export function getStockActionLabel(action) {
  return STOCK_ACTION_LABELS[action] || action || '—';
}
