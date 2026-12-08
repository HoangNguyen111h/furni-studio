import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { requirePermission, requireRoles } from '../../middleware/permission.js';
import { validate } from '../../middleware/validate.js';
import * as ctrl from './payments.controller.js';
import * as manual from './manualRefunds.controller.js';

export { processVnpayCallback } from './payments.service.js';

export const paymentsRouter = Router();
export const adminPaymentsRouter = Router();

// --- Nhóm route thanh toán & hoàn tiền dành cho khách hàng ---
paymentsRouter.post('/orders/:id/payments', authenticate, ctrl.createOrderPayment);
paymentsRouter.get('/payments/vnpay/result', authenticate, ctrl.getVnpayResult);
// Return & IPN từ cổng VNPay không gắn authenticate vì VNPay gọi trực tiếp / redirect
paymentsRouter.get('/payments/vnpay/return', ctrl.handleVnpayReturn);
paymentsRouter.get('/payments/vnpay/ipn', ctrl.handleVnpayIpn);

paymentsRouter.get('/me/refunds', authenticate, manual.listCustomer);
paymentsRouter.put(
  '/me/refunds/:id/bank-details',
  authenticate,
  validate({
    body: z.object({
      bankName: z.string().trim().min(2).max(150),
      accountNumber: z.string().regex(/^\d{6,25}$/),
      accountHolder: z.string().trim().min(2).max(150),
    }),
  }),
  manual.saveBankDetails,
);

// --- Nhóm route quản lý thanh toán & xác nhận chuyển khoản hoàn tiền cho nhân viên ---
adminPaymentsRouter.use(
  authenticate,
  requireRoles('ADMIN', 'STAFF'),
  requirePermission('payments.manage'),
);
adminPaymentsRouter.get('/', ctrl.listAdminPayments);
adminPaymentsRouter.get('/refunds', manual.listStaff);
adminPaymentsRouter.get('/refunds/:id/bank-details', manual.getBankDetails);
adminPaymentsRouter.post('/orders/:id/collect-cod', ctrl.collectCodPayment);

adminPaymentsRouter.post(
  '/refunds/:id/record-transfer',
  validate({
    body: z.object({
      bankReference: z.string().trim().min(4).max(150),
      bankFingerprint: z.string().regex(/^[0-9a-f]{64}$/),
    }),
  }),
  manual.recordTransfer,
);

adminPaymentsRouter.post(
  '/refunds/:id/verify-transfer',
  validate({
    body: z.object({
      statementReference: z.string().trim().min(4).max(150),
    }),
  }),
  manual.verifyTransfer,
);
