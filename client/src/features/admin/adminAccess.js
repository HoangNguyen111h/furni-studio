export const ADMIN_AREAS = [
  { path: '/admin/dashboard', permission: 'reports.view' },
  { path: '/admin/orders', permission: 'orders.manage' },
  { path: '/admin/returns', permission: ['returns.manage', 'returns.view', 'returns.review', 'returns.pickup', 'returns.receive'] },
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

export const INTERNAL_ROLES = ['ADMIN', 'STAFF', 'SALES', 'WAREHOUSE', 'FINANCE', 'SUPPORT', 'CATALOG', 'MARKETING'];

export function isInternalRole(role) {
  return Boolean(role && role !== 'CUSTOMER');
}

export function canAccess(user, permission) {
  if (user?.role === 'ADMIN') return true;
  if (!isInternalRole(user?.role)) return false;
  const allowed = Array.isArray(permission) ? permission : [permission];
  return allowed.some((code) => !['users.manage', 'settings.manage'].includes(code) && user.permissions?.includes(code));
}

export function adminHome(user) {
  return ADMIN_AREAS.find((area) => canAccess(user, area.permission))?.path || null;
}
