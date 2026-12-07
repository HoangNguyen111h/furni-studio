import { sendCreated, sendSuccess } from '../../shared/response.js';
import { createBannerSchema } from './marketing.schema.js';
import * as service from './marketing.service.js';
import * as repo from './marketing.repository.js';

export async function getPublicBanners(_req, res, next) {
  try {
    return sendSuccess(res, await repo.findActiveBanners());
  } catch (err) {
    return next(err);
  }
}

export async function getPublicCollections(_req, res, next) {
  try {
    return sendSuccess(res, await repo.findActiveCollections());
  } catch (err) {
    return next(err);
  }
}

export async function getPublicCoupons(req, res, next) {
  try {
    return sendSuccess(res, await repo.findActiveCoupons(req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function listCoupons(req, res, next) {
  try {
    const { rows, meta } = await service.listCoupons(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function createCoupon(req, res, next) {
  try {
    return sendCreated(res, await service.createCoupon(req.body));
  } catch (err) {
    return next(err);
  }
}

export async function updateCoupon(req, res, next) {
  try {
    return sendSuccess(res, await service.updateCouponStatus(req.params.id, req.body.status));
  } catch (err) {
    return next(err);
  }
}

export async function listBanners(req, res, next) {
  try {
    const { rows, meta } = await service.listBanners(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function createBanner(req, res, next) {
  try {
    const raw = { ...req.body };
    if (raw.targetUrl === '') delete raw.targetUrl;
    const body = createBannerSchema.parse(raw);
    return sendCreated(res, await service.createBanner(body, req.file || null, req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function updateBanner(req, res, next) {
  try {
    return sendSuccess(res, await service.updateBanner(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function listCollections(req, res, next) {
  try {
    const { rows, meta } = await service.listCollections(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function createCollection(req, res, next) {
  try {
    return sendCreated(res, await service.createCollection(req.body));
  } catch (err) {
    return next(err);
  }
}

export async function updateCollection(req, res, next) {
  try {
    return sendSuccess(res, await service.updateCollection(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function listCollectionProducts(req, res, next) {
  try {
    return sendSuccess(res, await service.listCollectionProducts(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function addCollectionProduct(req, res, next) {
  try {
    return sendCreated(res, await service.addCollectionProduct(req.params.id, req.body.productId));
  } catch (err) {
    return next(err);
  }
}

export async function removeCollectionProduct(req, res, next) {
  try {
    return sendSuccess(res, await service.removeCollectionProduct(req.params.id, req.params.productId));
  } catch (err) {
    return next(err);
  }
}
