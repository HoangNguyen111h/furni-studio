import { getPool } from '../../config/db.js';

/**
 * Đảm bảo người dùng có giỏ hàng (tạo mới nếu chưa có) và trả về cartId.
 */
export async function ensureCartId(userId) {
  const pool = getPool();
  await pool.query('INSERT IGNORE INTO carts (user_id) VALUES (?)', [userId]);
  const [rows] = await pool.query('SELECT id FROM carts WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0].id;
}

/**
 * Lấy danh sách sản phẩm trong giỏ hàng kèm tồn kho khả dụng và ảnh đại diện ưu tiên theo biến thể.
 */
export async function findCartItemsWithImages(cartId) {
  const pool = getPool();
  const [items] = await pool.query(
    `SELECT ci.id, ci.variant_id, ci.quantity, ci.ai_session_id, ci.visualization_id,
            v.product_id, v.sku, v.selling_price, p.name AS product_name,
            c.name AS color_name, m.name AS material_name,
            GREATEST(0, COALESCE(i.on_hand, 0) - COALESCE(i.reserved, 0)) AS available_qty
     FROM cart_items ci
     JOIN product_variants v ON v.id = ci.variant_id
     JOIN products p ON p.id = v.product_id
     LEFT JOIN colors c ON c.id = v.color_id
     LEFT JOIN materials m ON m.id = v.material_id
     LEFT JOIN inventories i ON i.variant_id = v.id
     WHERE ci.cart_id = ?
     ORDER BY ci.id DESC`,
    [cartId],
  );

  if (items.length > 0) {
    const productIds = [...new Set(items.map((item) => item.product_id))];
    const [imgs] = await pool.query(
      `SELECT pi.product_id, pi.variant_id, pi.is_primary, ma.public_id, ma.version
       FROM product_images pi
       JOIN media_assets ma ON ma.id = pi.media_id
       WHERE pi.product_id IN (?) AND ma.status = 'ACTIVE'
       ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC`,
      [productIds],
    );
    for (const item of items) {
      // Ưu tiên ảnh gắn riêng cho biến thể trước, sau đó mới rơi về ảnh chung của sản phẩm
      const match =
        imgs.find(
          (img) =>
            String(img.product_id) === String(item.product_id) &&
            String(img.variant_id) === String(item.variant_id),
        ) || imgs.find((img) => String(img.product_id) === String(item.product_id));
      item.image_public_id = match?.public_id || null;
      item.image_version = match?.version || null;
    }
  }
  return items;
}

/**
 * Khóa bản ghi giỏ hàng trong transaction để tránh race condition khi cộng dồn số lượng.
 */
export async function lockCartForUpdate(conn, cartId) {
  await conn.query('SELECT id FROM carts WHERE id = ? FOR UPDATE', [cartId]);
}

/**
 * Kiểm tra biến thể và sản phẩm đang ACTIVE kèm tồn kho khả dụng.
 */
export async function findActiveVariantAvailability(conn, variantId) {
  const [rows] = await conn.query(
    `SELECT v.id, GREATEST(0, COALESCE(i.on_hand, 0) - COALESCE(i.reserved, 0)) AS available_qty
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     LEFT JOIN inventories i ON i.variant_id = v.id
     WHERE v.id = ? AND v.status = 'ACTIVE' AND p.status = 'ACTIVE'
     LIMIT 1`,
    [variantId],
  );
  return rows[0] || null;
}

/**
 * Khóa và trả về số lượng hiện có của biến thể trong giỏ hàng.
 */
export async function lockCartItemQuantity(conn, cartId, variantId) {
  const [rows] = await conn.query(
    'SELECT quantity FROM cart_items WHERE cart_id = ? AND variant_id = ? FOR UPDATE',
    [cartId, variantId],
  );
  return Number(rows[0]?.quantity || 0);
}

/**
 * Thêm mới hoặc cộng dồn số lượng biến thể trong giỏ (giới hạn tối đa 100).
 */
export async function upsertCartItem(conn, { cartId, variantId, quantity, aiSessionId, visualizationId }) {
  await conn.query(
    `INSERT INTO cart_items (cart_id, variant_id, quantity, ai_session_id, visualization_id)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       quantity = LEAST(100, quantity + VALUES(quantity)),
       ai_session_id = COALESCE(VALUES(ai_session_id), ai_session_id),
       visualization_id = COALESCE(VALUES(visualization_id), visualization_id)`,
    [cartId, variantId, quantity, aiSessionId || null, visualizationId || null],
  );
}

/**
 * Cập nhật số lượng dòng giỏ hàng nếu sản phẩm còn ACTIVE và đủ tồn kho khả dụng.
 */
export async function updateCartItemQuantity(itemId, cartId, quantity) {
  const [result] = await getPool().query(
    `UPDATE cart_items ci
     JOIN product_variants v ON v.id = ci.variant_id
     JOIN products p ON p.id = v.product_id
     JOIN inventories i ON i.variant_id = v.id
     SET ci.quantity = ?
     WHERE ci.id = ?
       AND ci.cart_id = ?
       AND v.status = 'ACTIVE'
       AND p.status = 'ACTIVE'
       AND i.on_hand - i.reserved >= ?`,
    [quantity, itemId, cartId, quantity],
  );
  return result.affectedRows;
}

/**
 * Xóa một dòng sản phẩm khỏi giỏ hàng.
 */
export async function deleteCartItem(itemId, cartId) {
  const [result] = await getPool().query('DELETE FROM cart_items WHERE id = ? AND cart_id = ?', [itemId, cartId]);
  return result.affectedRows;
}

/**
 * Lấy danh sách sản phẩm yêu thích của người dùng.
 */
export async function findWishlist(userId) {
  const [rows] = await getPool().query(
    `SELECT p.id, p.name, p.slug, w.created_at
     FROM wishlists w
     JOIN products p ON p.id = w.product_id
     WHERE w.user_id = ?
     ORDER BY w.created_at DESC`,
    [userId],
  );
  return rows;
}

/**
 * Thêm sản phẩm vào danh sách yêu thích (bỏ qua nếu đã tồn tại).
 */
export async function insertWishlistItem(userId, productId) {
  await getPool().query('INSERT IGNORE INTO wishlists (user_id, product_id) VALUES (?, ?)', [userId, productId]);
}

/**
 * Xóa sản phẩm khỏi danh sách yêu thích.
 */
export async function deleteWishlistItem(userId, productId) {
  await getPool().query('DELETE FROM wishlists WHERE user_id = ? AND product_id = ?', [userId, productId]);
}

/**
 * Lấy giá bán và tồn kho khả dụng của các biến thể ACTIVE phục vụ tính báo giá checkout.
 */
export async function findVariantsForQuote(variantIds) {
  const [rows] = await getPool().query(
    `SELECT v.id, v.selling_price, GREATEST(0, COALESCE(i.on_hand, 0) - COALESCE(i.reserved, 0)) AS available_qty
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     LEFT JOIN inventories i ON i.variant_id = v.id
     WHERE v.id IN (?) AND v.status = 'ACTIVE' AND p.status = 'ACTIVE'`,
    [variantIds],
  );
  return rows;
}
