import { getPool } from '../../config/db.js';
import { Errors } from '../../shared/errors.js';
import { withTransaction } from '../../shared/transaction.js';
import * as repo from './cart.repository.js';
import { calculateShippingQuote, couponDiscount } from './pricing.js';

/**
 * Lấy thông tin giỏ hàng và danh sách sản phẩm kèm ảnh của người dùng.
 */
export async function getCart(userId) {
  const cartId = await repo.ensureCartId(userId);
  const items = await repo.findCartItemsWithImages(cartId);
  return { cartId: String(cartId), items };
}

/**
 * Thêm sản phẩm vào giỏ hàng, kiểm tra tồn kho khả dụng theo tổng số lượng sau khi cộng dồn.
 */
export async function addCartItem(userId, { variantId, quantity, aiSessionId, visualizationId }) {
  const cartId = await repo.ensureCartId(userId);
  await withTransaction(async (conn) => {
    await repo.lockCartForUpdate(conn, cartId);
    const variant = await repo.findActiveVariantAvailability(conn, variantId);
    if (!variant) throw Errors.notFound('Product variant not available');
    const existingQty = await repo.lockCartItemQuantity(conn, cartId, variantId);
    // Giới hạn tối đa 100 sản phẩm mỗi biến thể trong giỏ hàng
    const nextQuantity = Math.min(100, existingQty + quantity);
    if (Number(variant.available_qty) < nextQuantity) throw Errors.conflict('Insufficient available stock');
    await repo.upsertCartItem(conn, { cartId, variantId, quantity, aiSessionId, visualizationId });
  });
  return { cartId: String(cartId), variantId };
}

/**
 * Cập nhật số lượng dòng sản phẩm trong giỏ hàng theo tồn kho hiện có.
 */
export async function updateCartItem(userId, itemId, quantity) {
  const cartId = await repo.ensureCartId(userId);
  const affected = await repo.updateCartItemQuantity(itemId, cartId, quantity);
  if (affected === 0) throw Errors.conflict('Cart item is unavailable or exceeds available stock');
  return { updated: true };
}

/**
 * Xóa một dòng sản phẩm khỏi giỏ hàng.
 */
export async function removeCartItem(userId, itemId) {
  const cartId = await repo.ensureCartId(userId);
  const affected = await repo.deleteCartItem(itemId, cartId);
  if (affected === 0) throw Errors.notFound('Cart item not found');
  return { deleted: true };
}

/**
 * Lấy danh sách sản phẩm yêu thích của người dùng.
 */
export async function getWishlist(userId) {
  return repo.findWishlist(userId);
}

/**
 * Thêm sản phẩm vào danh sách yêu thích.
 */
export async function addWishlistItem(userId, productId) {
  await repo.insertWishlistItem(userId, productId);
  return { productId };
}

/**
 * Xóa sản phẩm khỏi danh sách yêu thích.
 */
export async function removeWishlistItem(userId, productId) {
  await repo.deleteWishlistItem(userId, productId);
  return { deleted: true };
}

/**
 * Tính báo giá thanh toán gồm tạm tính, phí vận chuyển theo tọa độ và giảm giá voucher.
 */
export async function calculateCheckoutQuote(userId, { items, couponCode, shippingMethod, deliveryCoords }) {
  const rows = await repo.findVariantsForQuote(items.map((i) => i.variantId));
  const map = new Map(rows.map((r) => [String(r.id), r]));

  let subtotal = 0;
  for (const item of items) {
    const v = map.get(String(item.variantId));
    if (!v) throw Errors.notFound(`Variant ${item.variantId} not found`);
    if (Number(v.available_qty) < item.quantity) {
      throw Errors.conflict(`Insufficient stock for variant ${item.variantId}`);
    }
    const lineTotal = Number(v.selling_price) * item.quantity;
    if (!Number.isSafeInteger(lineTotal) || !Number.isSafeInteger(subtotal + lineTotal)) {
      throw Errors.badRequest('Quote amount exceeds supported range');
    }
    subtotal += lineTotal;
  }

  const pool = getPool();
  const shipQuote = await calculateShippingQuote(pool, shippingMethod, deliveryCoords);
  const fee = shipQuote.fee;
  const { discount: discountTotal, applyTo } = await couponDiscount(pool, couponCode, userId, subtotal, false, fee);
  const total = subtotal - discountTotal + fee;

  return {
    subtotal: String(subtotal),
    discountTotal: String(discountTotal),
    discountApplyTo: applyTo,
    shippingFee: String(fee),
    distanceKm: shipQuote.distanceKm,
    billableKm: shipQuote.billableKm,
    nearestStoreName: shipQuote.nearestStoreName,
    freeShippingApplied: shipQuote.freeShippingApplied,
    total: String(total),
    currency: 'VND',
  };
}
