/** Bản đồ nhãn tiếng Việt cho loại phòng. */
export const ROOM_TYPE_LABELS = Object.freeze({
  LIVING_ROOM: 'Phòng khách',
  DINING_ROOM: 'Phòng ăn',
  BEDROOM: 'Phòng ngủ',
  HOME_OFFICE: 'Phòng làm việc',
  DECOR: 'Trang trí',
});

/** Bản đồ nhãn tiếng Việt cho trạng thái sản phẩm. */
export const PRODUCT_STATUS_LABELS = Object.freeze({
  ACTIVE: 'Đang bán',
  DRAFT: 'Bản nháp',
  HIDDEN: 'Đang ẩn',
  DISCONTINUED: 'Ngừng bán',
});

/** Bản đồ nhãn tiếng Việt cho các trạng thái chung trong hệ thống. */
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

/** Bản đồ nhãn tiếng Việt cho vai trò người dùng. */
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

/** Bản đồ nhãn tiếng Việt cho thao tác biến động tồn kho. */
export const STOCK_ACTION_LABELS = Object.freeze({
  IMPORT: 'Nhập kho',
  ADJUST: 'Điều chỉnh',
  RETURN: 'Nhập trả',
  EXPORT: 'Xuất kho',
  SHIP: 'Xuất giao',
  RESERVE: 'Giữ chỗ',
  RELEASE: 'Nhả giữ chỗ',
});

/** Bản đồ nhãn tiếng Việt cho trạng thái phiếu hỗ trợ. */
export const SUPPORT_STATUS_LABELS = Object.freeze({
  OPEN: 'Đang mở',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
});

/** Bản đồ nhãn tiếng Việt cho phân loại yêu cầu hỗ trợ. */
export const SUPPORT_TYPE_LABELS = Object.freeze({
  ORDER_ISSUE: 'Vấn đề đơn hàng',
  SIZE_ADVICE: 'Tư vấn kích thước',
  TECH_SUPPORT: 'Hỗ trợ kỹ thuật',
  OTHER: 'Yêu cầu khác',
});

/**
 * Lấy nhãn hiển thị của loại phòng.
 * @param {string} roomType
 */
export function getRoomLabel(roomType) {
  return ROOM_TYPE_LABELS[roomType] || roomType || '—';
}

/**
 * Lấy nhãn hiển thị của trạng thái sản phẩm.
 * @param {string} status
 */
export function getProductStatusLabel(status) {
  return PRODUCT_STATUS_LABELS[status] || status || '—';
}

/**
 * Lấy nhãn hiển thị của trạng thái chung.
 * @param {string} status
 */
export function getStatusLabel(status) {
  return GENERAL_STATUS_LABELS[status] || status || '—';
}

/**
 * Lấy nhãn hiển thị của vai trò, ưu tiên bảng dịch nội bộ rồi mới đến tên dự phòng.
 * @param {string} role
 * @param {string} [fallbackName]
 */
export function getRoleLabel(role, fallbackName) {
  return ROLE_LABELS[role] || fallbackName || role || '—';
}

/**
 * Lấy nhãn hiển thị của thao tác kho.
 * @param {string} action
 */
export function getStockActionLabel(action) {
  return STOCK_ACTION_LABELS[action] || action || '—';
}
