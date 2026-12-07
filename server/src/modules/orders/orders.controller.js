import { Errors } from '../../shared/errors.js';
import { sendCreated, sendSuccess } from '../../shared/response.js';
import { parseImagePayload } from '../media/attachments.service.js';
import * as service from './orders.service.js';
import { createReturnSchema } from './orders.schema.js';

export async function createOrder(req, res, next) {
  try {
    const idempotencyKey = req.headers['idempotency-key'];
    if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim() || idempotencyKey.trim().length > 100) {
      throw Errors.badRequest('Idempotency-Key must be 1–100 characters');
    }
    const result = await service.createCustomerOrder({
      userId: req.user.id,
      body: req.body,
      idempotencyKey,
    });
    return sendCreated(res, result);
  } catch (err) {
    return next(err);
  }
}

export async function listCustomerOrders(req, res, next) {
  try {
    const { rows, meta } = await service.listCustomerOrders(req.user.id, req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function listCustomerOrderTabCounts(req, res, next) {
  try { return sendSuccess(res, await service.listCustomerOrderTabCounts(req.user.id)); }
  catch (err) { return next(err); }
}

export async function markCustomerOrderTabSeen(req, res, next) {
  try {
    if (!await service.markCustomerOrderTabSeen(req.user.id, req.params.tab)) {
      throw Errors.badRequest('Unknown order tab');
    }
    return sendSuccess(res, { seen: true });
  } catch (err) { return next(err); }
}

export async function getCustomerOrder(req, res, next) {
  try {
    return sendSuccess(res, await service.getCustomerOrder(req.user.id, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function cancelCustomerOrder(req, res, next) {
  try {
    return sendSuccess(res, await service.cancelCustomerOrder(req.user.id, req.params.id, req.body?.reason));
  } catch (err) {
    return next(err);
  }
}

export async function confirmCustomerReceipt(req, res, next) {
  try {
    return sendSuccess(res, await service.confirmCustomerReceipt(req.user.id, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function listAdminOrders(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminOrders(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function getAdminOrder(req, res, next) {
  try {
    return sendSuccess(res, await service.getAdminOrder(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminOrderStatus(req, res, next) {
  try {
    return sendSuccess(res, await service.updateAdminOrderStatus(req, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function updateOrderShipment(req, res, next) {
  try {
    return sendSuccess(res, await service.updateOrderShipment(req, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function listCustomerReturns(req, res, next) {
  try {
    return sendSuccess(res, await service.listCustomerReturns(req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function getReturnPolicy(_req, res, next) {
  try { return sendSuccess(res, await service.getReturnPolicy()); }
  catch (err) { return next(err); }
}

export async function createCustomerReturn(req, res, next) {
  try {
    const payload = parseImagePayload(req.body);
    const body = createReturnSchema.parse(payload);
    return sendCreated(res, await service.createCustomerReturn(req.user.id, body, req.files || []));
  } catch (err) {
    return next(err);
  }
}

export async function listAdminReturns(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminReturns(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function getAdminReturnDetail(req, res, next) {
  try {
    return sendSuccess(res, await service.getAdminReturnDetail(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminReturnStatus(req, res, next) {
  try {
    return sendSuccess(res, await service.updateAdminReturnStatus(req, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}
