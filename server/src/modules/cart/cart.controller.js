import { sendCreated, sendSuccess } from '../../shared/response.js';
import * as service from './cart.service.js';

export async function getCart(req, res, next) {
  try {
    return sendSuccess(res, await service.getCart(req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function addCartItem(req, res, next) {
  try {
    return sendCreated(res, await service.addCartItem(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function updateCartItem(req, res, next) {
  try {
    return sendSuccess(res, await service.updateCartItem(req.user.id, req.params.id, req.body.quantity));
  } catch (err) {
    return next(err);
  }
}

export async function removeCartItem(req, res, next) {
  try {
    return sendSuccess(res, await service.removeCartItem(req.user.id, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function getWishlist(req, res, next) {
  try {
    return sendSuccess(res, await service.getWishlist(req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function addWishlistItem(req, res, next) {
  try {
    return sendCreated(res, await service.addWishlistItem(req.user.id, req.body.productId));
  } catch (err) {
    return next(err);
  }
}

export async function removeWishlistItem(req, res, next) {
  try {
    return sendSuccess(res, await service.removeWishlistItem(req.user.id, req.params.productId));
  } catch (err) {
    return next(err);
  }
}

export async function checkoutQuote(req, res, next) {
  try {
    return sendSuccess(res, await service.calculateCheckoutQuote(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}
