import { Errors } from '../shared/errors.js';

/** Tập các vai trò nội bộ (không bao gồm ADMIN và CUSTOMER). */
export const INTERNAL_ROLES = new Set(['STAFF', 'SALES', 'WAREHOUSE', 'FINANCE', 'SUPPORT', 'CATALOG', 'MARKETING']);

/**
 * Kiểm tra vai trò có phải nhân sự nội bộ (khác CUSTOMER) hay không.
 */
export function isInternalRole(role) {
  return Boolean(role && role !== 'CUSTOMER');
}

/**
 * Middleware yêu cầu người dùng thuộc một trong các vai trò được chỉ định.
 */
export function requireRoles(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(Errors.unauthorized());
    }
    // Cho phép mọi vai trò nội bộ đi qua route mở cho 'STAFF' để tương thích phân quyền phòng ban
    if (!roles.includes(req.user.role) && !(roles.includes('STAFF') && isInternalRole(req.user.role))) {
      return next(Errors.forbidden('Role not permitted for this action'));
    }
    return next();
  };
}

/**
 * Middleware yêu cầu quyền cụ thể (ADMIN luôn được bỏ qua kiểm tra).
 */
export function requirePermission(permissionCode) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(Errors.unauthorized());
    }
    if (req.user.role === 'ADMIN' || req.user.permissions.includes(permissionCode)) {
      return next();
    }
    return next(Errors.forbidden(`Missing permission: ${permissionCode}`));
  };
}

/**
 * Middleware yêu cầu người dùng có ít nhất một trong các quyền được liệt kê.
 */
export function requireAnyPermission(...codes) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(Errors.unauthorized());
    }
    if (req.user.role === 'ADMIN' || codes.some((code) => req.user.permissions.includes(code))) {
      return next();
    }
    return next(Errors.forbidden(`Missing permission: ${codes.join(' or ')}`));
  };
}
