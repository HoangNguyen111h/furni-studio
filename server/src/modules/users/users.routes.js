import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requirePermission, requireRoles } from '../../middleware/permission.js';
import { validate } from '../../middleware/validate.js';
import * as ctrl from './users.controller.js';
import * as schema from './users.schema.js';

/** Router quản lý hồ sơ cá nhân và sổ địa chỉ (`/me`). */
export const meRouter = Router();
/** Router quản trị tài khoản người dùng (`/admin/users`). */
export const adminUsersRouter = Router();
/** Router quản trị vai trò và phân quyền (`/admin/roles`). */
export const adminRolesRouter = Router();

meRouter.use(authenticate);
meRouter.get('/', ctrl.getMe);
meRouter.patch('/', validate({ body: schema.updateProfileSchema }), ctrl.updateMe);
meRouter.put('/password', validate({ body: schema.changePasswordSchema }), ctrl.changePassword);
meRouter.get('/addresses', ctrl.listAddresses);
meRouter.post('/addresses', validate({ body: schema.addressSchema }), ctrl.createAddress);
meRouter.patch('/addresses/:id', validate({ body: schema.addressPatchSchema }), ctrl.updateAddress);
meRouter.delete('/addresses/:id', ctrl.deleteAddress);

adminUsersRouter.use(authenticate, requireRoles('ADMIN'), requirePermission('users.manage'));
adminUsersRouter.get('/', ctrl.listAdminUsers);
adminUsersRouter.post('/', validate({ body: schema.adminCreateUserSchema }), ctrl.createAdminUser);
adminUsersRouter.patch('/:id', validate({ body: schema.adminUpdateUserSchema }), ctrl.updateAdminUser);

adminRolesRouter.use(authenticate, requireRoles('ADMIN'), requirePermission('users.manage'));
adminRolesRouter.get('/', ctrl.listRoles);
adminRolesRouter.post('/', validate({ body: schema.createRoleSchema }), ctrl.createRole);
adminRolesRouter.get('/permissions', ctrl.listPermissions);
adminRolesRouter.get('/:id/permissions', ctrl.listRolePermissions);
adminRolesRouter.put('/:id/permissions', validate({ body: schema.updateRolePermissionsSchema }), ctrl.updateRolePermissions);
