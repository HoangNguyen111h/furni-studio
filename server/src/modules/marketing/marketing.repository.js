import { getPool } from '../../config/db.js';

export async function findActiveBanners() {
  const [rows] = await getPool().query(
    "SELECT b.id, b.media_id, b.title, b.target_url, b.sort_order, m.public_id, m.version FROM banners b JOIN media_assets m ON m.id = b.media_id AND m.status = 'ACTIVE' AND m.delivery_type = 'upload' WHERE b.status = 'ACTIVE' ORDER BY b.sort_order ASC, b.id DESC"
  );
  return rows;
}

export async function findActiveCollections() {
  const [rows] = await getPool().query("SELECT id, name, slug, description FROM collections WHERE status = 'ACTIVE' ORDER BY id DESC");
  return rows;
}

export async function findActiveCoupons(userId) {
  const [rows] = await getPool().query(
    `SELECT c.id, c.code, c.discount_type, c.apply_to, c.discount_value, c.max_discount,
            c.min_order_value, c.usage_limit, c.per_user_limit, c.ends_at
     FROM coupons c
     WHERE c.status = 'ACTIVE' AND c.starts_at <= NOW(3) AND c.ends_at > NOW(3)
       AND (c.usage_limit IS NULL OR (SELECT COUNT(*) FROM coupon_redemptions cr
         WHERE cr.coupon_id = c.id AND cr.status IN ('RESERVED', 'USED')) < c.usage_limit)
       AND NOT EXISTS (SELECT 1 FROM coupon_redemptions cr
         WHERE cr.coupon_id = c.id AND cr.user_id = ? AND cr.status = 'USED')
       AND (SELECT COUNT(*) FROM coupon_redemptions cr
         WHERE cr.coupon_id = c.id AND cr.user_id = ? AND cr.status IN ('RESERVED', 'USED')) < c.per_user_limit
     ORDER BY c.id DESC`,
    [userId, userId]
  );
  return rows;
}

export async function findAdminCoupons({ limit, offset, q = null, status = null }) {
  const clauses = [];
  const params = [];
  if (q) {
    clauses.push('code LIKE ?');
    params.push(`%${q.toUpperCase()}%`);
  }
  if (status) {
    clauses.push('status = ?');
    params.push(status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [[count]] = await getPool().query(`SELECT COUNT(*) AS total FROM coupons ${where}`, params);
  const [rows] = await getPool().query(`SELECT * FROM coupons ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  return { rows, total: Number(count.total) };
}

export async function insertCoupon(b) {
  const [result] = await getPool().query(
    `INSERT INTO coupons (code, discount_type, apply_to, discount_value, max_discount, min_order_value, usage_limit, per_user_limit, starts_at, ends_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      b.code.toUpperCase(),
      b.discountType,
      b.applyTo || 'ORDER',
      b.discountValue,
      b.maxDiscount ?? null,
      b.minOrderValue,
      b.usageLimit ?? null,
      b.perUserLimit,
      new Date(b.startsAt),
      new Date(b.endsAt),
    ]
  );
  return String(result.insertId);
}

export async function updateCouponStatus(id, status) {
  const [result] = await getPool().query('UPDATE coupons SET status = ? WHERE id = ?', [status, id]);
  return result.affectedRows;
}

export async function findAdminBanners({ limit, offset }) {
  const [[count]] = await getPool().query('SELECT COUNT(*) AS total FROM banners');
  const [rows] = await getPool().query(
    'SELECT b.*, m.public_id, m.version FROM banners b LEFT JOIN media_assets m ON m.id = b.media_id ORDER BY b.sort_order, b.id DESC LIMIT ? OFFSET ?',
    [limit, offset]
  );
  return { rows, total: Number(count.total) };
}

export async function findActiveUploadMediaById(mediaId) {
  const [rows] = await getPool().query("SELECT id FROM media_assets WHERE id = ? AND delivery_type = 'upload' AND status = 'ACTIVE'", [
    mediaId,
  ]);
  return rows[0] || null;
}

export async function insertBanner(b, db = getPool()) {
  const [result] = await db.query('INSERT INTO banners (media_id, title, target_url, sort_order) VALUES (?, ?, ?, ?)', [
    b.mediaId,
    b.title,
    b.targetUrl || null,
    b.sortOrder,
  ]);
  return String(result.insertId);
}

export async function updateBanner(id, b) {
  const [result] = await getPool().query(
    'UPDATE banners SET title = COALESCE(?, title), status = COALESCE(?, status), sort_order = COALESCE(?, sort_order) WHERE id = ?',
    [b.title || null, b.status || null, b.sortOrder ?? null, id]
  );
  return result.affectedRows;
}

export async function findAdminCollections({ limit, offset }) {
  const [[count]] = await getPool().query('SELECT COUNT(*) AS total FROM collections');
  const [rows] = await getPool().query('SELECT * FROM collections ORDER BY id DESC LIMIT ? OFFSET ?', [limit, offset]);
  return { rows, total: Number(count.total) };
}

export async function insertCollection(b) {
  const [result] = await getPool().query('INSERT INTO collections (name, slug, description) VALUES (?, ?, ?)', [
    b.name,
    b.slug,
    b.description || null,
  ]);
  return String(result.insertId);
}

export async function updateCollection(id, b) {
  const [result] = await getPool().query('UPDATE collections SET name = COALESCE(?, name), status = COALESCE(?, status) WHERE id = ?', [
    b.name || null,
    b.status || null,
    id,
  ]);
  return result.affectedRows;
}

export async function findCollectionProducts(collectionId) {
  const [rows] = await getPool().query(
    'SELECT p.id, p.name FROM collection_products cp JOIN products p ON p.id = cp.product_id WHERE cp.collection_id = ? ORDER BY p.id DESC',
    [collectionId]
  );
  return rows;
}

export async function addCollectionProduct(collectionId, productId) {
  await getPool().query('INSERT IGNORE INTO collection_products (collection_id, product_id) VALUES (?, ?)', [collectionId, productId]);
}

export async function removeCollectionProduct(collectionId, productId) {
  const [result] = await getPool().query('DELETE FROM collection_products WHERE collection_id = ? AND product_id = ?', [
    collectionId,
    productId,
  ]);
  return result.affectedRows;
}
