import { sendCreated, sendSuccess } from '../../shared/response.js';
import * as service from './support.service.js';
import { createReviewSchema } from './support.schema.js';
import { parseImagePayload } from '../media/attachments.service.js';

export async function listCustomerSupport(req, res, next) {
  try {
    const { rows, meta } = await service.listCustomerSupport(req.user.id, req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function createCustomerSupport(req, res, next) {
  try {
    return sendCreated(res, await service.createCustomerSupport(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function listCustomerSupportMessages(req, res, next) {
  try {
    return sendSuccess(res, await service.listCustomerSupportMessages(req.params.id, req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function postCustomerSupportMessage(req, res, next) {
  try {
    return sendCreated(res, await service.postCustomerSupportMessage(req.params.id, req.user.id, req.body.content));
  } catch (err) {
    return next(err);
  }
}

export async function listAdminSupport(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminSupport(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function listAdminSupportMessages(req, res, next) {
  try {
    return sendSuccess(res, await service.listAdminSupportMessages(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function postAdminSupportMessage(req, res, next) {
  try {
    return sendCreated(res, await service.postAdminSupportMessage(req.params.id, req.user.id, req.body.content));
  } catch (err) {
    return next(err);
  }
}

export async function updateSupportStatus(req, res, next) {
  try {
    return sendSuccess(res, await service.updateSupportStatus(req.params.id, req.body.status, req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function listNotifications(req, res, next) {
  try {
    const { rows, meta } = await service.listNotifications(req.user.id, req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function readNotification(req, res, next) {
  try {
    return sendSuccess(res, await service.readNotification(req.params.id, req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function listProductReviews(req, res, next) {
  try {
    return sendSuccess(res, await service.listProductReviews(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function createReview(req, res, next) {
  try {
    const payload = parseImagePayload(req.body);
    return sendCreated(res, await service.createReview(req.user.id, createReviewSchema.parse(payload), req.files || []));
  } catch (err) {
    return next(err);
  }
}

export async function listAdminReviews(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminReviews(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function moderateReview(req, res, next) {
  try {
    return sendSuccess(res, await service.moderateReview(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}
