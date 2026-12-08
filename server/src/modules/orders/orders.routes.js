import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireAnyPermission, requirePermission, requireRoles } from '../../middleware/permission.js';
import { validate } from '../../middleware/validate.js';
import { imageAttachments } from '../media/attachments.service.js';
import * as ctrl from './orders.controller.js';
import * as schema from './orders.schema.js';

/** Router đơn hàng dành cho khách hàng đã đăng nhập. */
export const customerOrdersRouter = Router();

/** Router quản lý đơn hàng dành cho quản trị viên/nhân viên. */
export const adminOrdersRouter = Router();

/** Router yêu cầu trả hàng/hoàn tiền dành cho khách hàng. */
export const returnsRouter = Router();

/** Router xử lý yêu cầu trả hàng dành cho quản trị viên/nhân viên. */
export const adminReturnsRouter = Router();

customerOrdersRouter.use(authenticate);
customerOrdersRouter.post('/', validate({ body: schema.createOrderSchema }), ctrl.createOrder);
customerOrdersRouter.get('/tabs/counts', ctrl.listCustomerOrderTabCounts);
customerOrdersRouter.post('/tabs/:tab/seen', ctrl.markCustomerOrderTabSeen);
customerOrdersRouter.get('/', ctrl.listCustomerOrders);
customerOrdersRouter.get('/:id', ctrl.getCustomerOrder);
customerOrdersRouter.post('/:id/cancel', ctrl.cancelCustomerOrder);
customerOrdersRouter.post('/:id/confirm-receipt', ctrl.confirmCustomerReceipt);

adminOrdersRouter.use(
  authenticate,
  requireRoles('ADMIN', 'STAFF'),
  requirePermission('orders.manage')
);
adminOrdersRouter.get('/', ctrl.listAdminOrders);
adminOrdersRouter.get('/:id', ctrl.getAdminOrder);
adminOrdersRouter.patch(
  '/:id/status',
  validate({ body: schema.updateOrderStatusSchema }),
  ctrl.updateAdminOrderStatus
);
adminOrdersRouter.patch(
  '/:id/shipment',
  validate({ body: schema.updateShipmentSchema }),
  ctrl.updateOrderShipment
);

returnsRouter.use(authenticate);
returnsRouter.get('/policy', ctrl.getReturnPolicy);
returnsRouter.get('/', ctrl.listCustomerReturns);
returnsRouter.post('/', imageAttachments, ctrl.createCustomerReturn);

adminReturnsRouter.use(authenticate, requireRoles('ADMIN', 'STAFF'));
adminReturnsRouter.get(
  '/',
  requireAnyPermission(
    'returns.manage',
    'returns.view',
    'returns.review',
    'returns.pickup',
    'returns.receive'
  ),
  ctrl.listAdminReturns
);
adminReturnsRouter.get(
  '/:id',
  requireAnyPermission(
    'returns.manage',
    'returns.view',
    'returns.review',
    'returns.pickup',
    'returns.receive'
  ),
  ctrl.getAdminReturnDetail
);
adminReturnsRouter.patch(
  '/:id',
  requireAnyPermission('returns.manage', 'returns.review', 'returns.pickup', 'returns.receive'),
  validate({ body: schema.updateReturnStatusSchema }),
  ctrl.updateAdminReturnStatus
);
