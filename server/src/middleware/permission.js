import { Errors } from '../shared/errors.js';

export const INTERNAL_ROLES = new Set(['STAFF', 'SALES', 'WAREHOUSE', 'FINANCE', 'SUPPORT', 'CATALOG', 'MARKETING']);

export function isInternalRole(role) {
  return Boolean(role && role !== 'CUSTOMER');
}

export function requireRoles(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(Errors.unauthorized());
    }
    if (!roles.includes(req.user.role) && !(roles.includes('STAFF') && isInternalRole(req.user.role))) {
      return next(Errors.forbidden('Role not permitted for this action'));
    }
    return next();
  };
}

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

export function requireAnyPermission(...codes) {
  return (req, _res, next) => {
    if (!req.user) return next(Errors.unauthorized());
    if (req.user.role === 'ADMIN' || codes.some((code) => req.user.permissions.includes(code))) return next();
    return next(Errors.forbidden(`Missing permission: ${codes.join(' or ')}`));
  };
}
