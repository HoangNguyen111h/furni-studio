import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as ctrl from './cart.controller.js';
import * as schema from './cart.schema.js';

/** Router thao tác giỏ hàng (`/cart`). */
export const cartRouter = Router();
/** Router quản lý danh sách sản phẩm yêu thích (`/wishlist`). */
export const wishlistRouter = Router();
/** Router tính báo giá thanh toán (`/checkout`). */
export const checkoutRouter = Router();

cartRouter.use(authenticate);
cartRouter.get('/', ctrl.getCart);
cartRouter.post('/items', validate({ body: schema.addCartItemSchema }), ctrl.addCartItem);
cartRouter.patch('/items/:id', validate({ body: schema.updateCartItemSchema }), ctrl.updateCartItem);
cartRouter.delete('/items/:id', ctrl.removeCartItem);

wishlistRouter.use(authenticate);
wishlistRouter.get('/', ctrl.getWishlist);
wishlistRouter.post('/', validate({ body: schema.addWishlistSchema }), ctrl.addWishlistItem);
wishlistRouter.delete('/:productId', ctrl.removeWishlistItem);

checkoutRouter.use(authenticate);
checkoutRouter.post('/quote', validate({ body: schema.checkoutQuoteSchema }), ctrl.checkoutQuote);
