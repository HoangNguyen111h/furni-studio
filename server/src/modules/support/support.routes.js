import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requirePermission, requireRoles } from '../../middleware/permission.js';
import { validate } from '../../middleware/validate.js';
import * as ctrl from './support.controller.js';
import * as schema from './support.schema.js';

/** Router yêu cầu hỗ trợ dành cho khách hàng. */
export const customerSupportRouter = Router();

/** Router thông báo cá nhân của người dùng. */
export const notificationsRouter = Router();

/** Router xử lý yêu cầu hỗ trợ dành cho quản trị viên/nhân viên. */
export const adminSupportRouter = Router();

customerSupportRouter.use(authenticate);
customerSupportRouter.get('/', ctrl.listCustomerSupport);
customerSupportRouter.post(
  '/',
  validate({ body: schema.createSupportSchema }),
  ctrl.createCustomerSupport
);
customerSupportRouter.get('/:id/messages', ctrl.listCustomerSupportMessages);
customerSupportRouter.post(
  '/:id/messages',
  validate({ body: schema.supportMessageSchema }),
  ctrl.postCustomerSupportMessage
);

notificationsRouter.use(authenticate);
notificationsRouter.get('/', ctrl.listNotifications);
notificationsRouter.patch('/:id/read', ctrl.readNotification);

adminSupportRouter.use(
  authenticate,
  requireRoles('ADMIN', 'STAFF'),
  requirePermission('support.manage')
);
adminSupportRouter.get('/', ctrl.listAdminSupport);
adminSupportRouter.get('/:id/messages', ctrl.listAdminSupportMessages);
adminSupportRouter.post(
  '/:id/messages',
  validate({ body: schema.supportMessageSchema }),
  ctrl.postAdminSupportMessage
);
adminSupportRouter.patch(
  '/:id',
  validate({ body: schema.adminUpdateSupportSchema }),
  ctrl.updateSupportStatus
);
