/**
 * Danh sách các khu vực quản trị và quyền tương ứng dùng để điều hướng mặc định.
 */
export const ADMIN_AREAS = [
  { path: '/admin/dashboard', permission: 'reports.view' },
  { path: '/admin/orders', permission: 'orders.manage' },
  {
    path: '/admin/returns',
    permission: [
      'returns.manage',
      'returns.view',
      'returns.review',
      'returns.pickup',
      'returns.receive',
    ],
  },
  { path: '/admin/payments', permission: 'payments.manage' },
  { path: '/admin/products', permission: 'catalog.manage' },
  { path: '/admin/inventory', permission: 'inventory.manage' },
  { path: '/admin/vouchers', permission: 'marketing.manage' },
  { path: '/admin/support', permission: 'support.manage' },
  { path: '/admin/reviews', permission: 'support.manage' },
  { path: '/admin/users', permission: 'users.manage' },
  { path: '/admin/roles', permission: 'users.manage' },
  { path: '/admin/settings', permission: 'settings.manage' },
];

/**
 * Danh sách các vai trò nội bộ được phép truy cập khu vực quản trị.
 */
export const INTERNAL_ROLES = [
  'ADMIN',
  'STAFF',
  'SALES',
  'WAREHOUSE',
  'FINANCE',
  'SUPPORT',
  'CATALOG',
  'MARKETING',
];

/**
 * Kiểm tra vai trò có phải nhân sự nội bộ (khác khách hàng) hay không.
 * @param {string|undefined} role Mã vai trò của người dùng.
 * @returns {boolean}
 */
export function isInternalRole(role) {
  return Boolean(role && role !== 'CUSTOMER');
}

/**
 * Kiểm tra người dùng hiện tại có quyền truy cập chức năng quản trị hay không.
 * @param {object|null|undefined} user Thông tin người dùng đang đăng nhập.
 * @param {string|string[]} permission Mã quyền hoặc danh sách quyền cần kiểm tra.
 * @returns {boolean}
 */
export function canAccess(user, permission) {
  if (user?.role === 'ADMIN') return true;
  if (!isInternalRole(user?.role)) return false;
  const allowed = Array.isArray(permission) ? permission : [permission];
  // Quyền quản trị nhân sự và cấu hình hệ thống chỉ dành riêng cho ADMIN.
  return allowed.some(
    (code) =>
      !['users.manage', 'settings.manage'].includes(code) &&
      user.permissions?.includes(code)
  );
}

/**
 * Trả về đường dẫn trang chủ quản trị đầu tiên mà người dùng có quyền truy cập.
 * @param {object|null|undefined} user Thông tin người dùng đang đăng nhập.
 * @returns {string|null}
 */
export function adminHome(user) {
  return ADMIN_AREAS.find((area) => canAccess(user, area.permission))?.path || null;
}
