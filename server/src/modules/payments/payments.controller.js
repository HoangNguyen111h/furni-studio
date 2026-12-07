import { env } from '../../config/env.js';
import { logger } from '../../shared/logger.js';
import { sendCreated, sendSuccess } from '../../shared/response.js';
import * as service from './payments.service.js';

export async function createOrderPayment(req, res, next) {
  try {
    const data = await service.createOrderVnpayPayment({
      orderId: req.params.id,
      userId: req.user.id,
      ip: req.ip,
      requestId: req.requestId,
    });
    return sendCreated(res, data);
  } catch (err) {
    return next(err);
  }
}

export async function getVnpayResult(req, res, next) {
  try {
    return sendSuccess(res, await service.getVnpayPaymentResult(req.query.ref, req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function handleVnpayReturn(req, res) {
  const [rspCode, message] = await service.processVnpayCallback(req.query, {
    source: 'return',
    requestId: req.requestId,
  });
  logger.info('VNPay browser return', {
    requestId: req.requestId,
    txnRef: req.query.vnp_TxnRef || null,
    responseCode: req.query.vnp_ResponseCode || null,
    rspCode,
    message,
  });
  const target = new URL(env.payment.clientResultUrl);
  if (typeof req.query.vnp_TxnRef === 'string') target.searchParams.set('vnp_TxnRef', req.query.vnp_TxnRef);
  res.redirect(303, target.toString());
}

export async function handleVnpayIpn(req, res) {
  const [RspCode, Message] = await service.processVnpayCallback(req.query, {
    source: 'ipn',
    requestId: req.requestId,
  });
  return res.json({ RspCode, Message });
}

export async function listAdminPayments(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminPayments(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}


export async function collectCodPayment(req, res, next) {
  try {
    return sendSuccess(res, await service.collectCodPayment(req.params.id));
  } catch (err) {
    return next(err);
  }
}

