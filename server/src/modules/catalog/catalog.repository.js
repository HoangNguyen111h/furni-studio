import { getPool } from '../../config/db.js';

const ALLOWED_SORTS = {
  newest: 'p.id DESC',
  price_asc: 'min_price ASC, p.id DESC',
  price_desc: 'min_price DESC, p.id DESC',
  best_selling: `(SELECT COALESCE(SUM(oi.quantity), 0)
                  FROM order_items oi
                  JOIN orders o ON o.id = oi.order_id
                  JOIN product_variants pv ON pv.id = oi.variant_id
                  WHERE pv.product_id = p.id AND o.status <> 'CANCELLED') DESC, p.id DESC`,
};

/**
 * Xây dựng mệnh đề WHERE, danh sách tham số và ORDER BY cho truy vấn danh sách sản phẩm.
 * @param {object} query Tham số lọc từ request query.
 * @param {object} [options] Tùy chọn lọc.
 * @param {boolean} [options.includeAllStatuses=false] Nếu false chỉ lấy sản phẩm ACTIVE.
 */
export function buildProductFilters(query, { includeAllStatuses = false } = {}) {
  const conditions = includeAllStatuses ? [] : ["p.status = 'ACTIVE'"];
  const params = [];

  if (includeAllStatuses && query.status) {
    conditions.push('p.status = ?');
    params.push(String(query.status));
  }
  if (query.categoryId) {
    // Hỗ trợ lọc theo cả ID số hoặc slug danh mục (bao gồm danh mục con cấp 1)
    if (/^\d+$/.test(String(query.categoryId))) {
      conditions.push(
        '(p.category_id = ? OR p.category_id IN (SELECT id FROM categories WHERE parent_id = ?))'
      );
      params.push(String(query.categoryId), String(query.categoryId));
    } else {
      conditions.push(
        '(p.category_id IN (SELECT id FROM categories WHERE slug = ?) OR p.category_id IN (SELECT c.id FROM categories c JOIN categories pc ON pc.id = c.parent_id WHERE pc.slug = ?))'
      );
      params.push(String(query.categoryId), String(query.categoryId));
    }
  }
  if (query.category) {
    conditions.push(
      '(p.category_id IN (SELECT id FROM categories WHERE slug = ?) OR p.category_id IN (SELECT c.id FROM categories c JOIN categories pc ON pc.id = c.parent_id WHERE pc.slug = ?))'
    );
    params.push(String(query.category), String(query.category));
  }
  if (query.brandId) {
    conditions.push('p.brand_id = ?');
    params.push(String(query.brandId));
  }
  if (query.roomType) {
    conditions.push('p.room_type = ?');
    params.push(String(query.roomType));
  }
  if (query.colorId) {
    conditions.push(
      "EXISTS (SELECT 1 FROM product_variants cv WHERE cv.product_id = p.id AND cv.status = 'ACTIVE' AND cv.color_id = ?)"
    );
    params.push(String(query.colorId));
  }
  if (query.minPrice !== undefined && query.minPrice !== '' && !Number.isNaN(Number(query.minPrice))) {
    conditions.push(
      "EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.status = 'ACTIVE' AND pv.selling_price >= ?)"
    );
    params.push(Number(query.minPrice));
  }
  if (query.maxPrice !== undefined && query.maxPrice !== '' && !Number.isNaN(Number(query.maxPrice))) {
    conditions.push(
      "EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.status = 'ACTIVE' AND pv.selling_price <= ?)"
    );
    params.push(Number(query.maxPrice));
  }
  if (typeof query.q === 'string' && query.q.trim()) {
    const like = `%${query.q.trim()}%`;
    conditions.push('(p.name LIKE ? OR p.description LIKE ?)');
    params.push(like, like);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy = ALLOWED_SORTS[query.sort] || ALLOWED_SORTS.newest;
  return { where, params, orderBy };
}

/** Lấy danh sách danh mục đang hoạt động. */
export async function findActiveCategories() {
  const [rows] = await getPool().query(
    "SELECT id, parent_id, name, slug FROM categories WHERE status = 'ACTIVE' ORDER BY name"
  );
  return rows;
}

/** Lấy toàn bộ danh mục (kể cả đã ẩn). */
export async function findAllCategories() {
  const [rows] = await getPool().query('SELECT * FROM categories ORDER BY name');
  return rows;
}

/** Thêm danh mục sản phẩm mới và trả về ID vừa tạo. */
export async function insertCategory({ parentId, name, slug }) {
  const [result] = await getPool().query(
    'INSERT INTO categories (parent_id, name, slug) VALUES (?, ?, ?)',
    [parentId || null, name, slug]
  );
  return String(result.insertId);
}

/** Cập nhật thông tin danh mục theo ID. */
export async function updateCategory(id, { parentId, name, slug, status }) {
  const fields = [
    'name = COALESCE(?, name)',
    'slug = COALESCE(?, slug)',
    'status = COALESCE(?, status)',
  ];
  const params = [name ?? null, slug ?? null, status ?? null];
  // Chỉ ghi đè parent_id khi client truyền tường minh (cho phép gán null để bỏ danh mục cha)
  if (parentId !== undefined) {
    fields.unshift('parent_id = ?');
    params.unshift(parentId || null);
  }
  params.push(id);
  const [result] = await getPool().query(
    `UPDATE categories SET ${fields.join(', ')} WHERE id = ?`,
    params
  );
  return result.affectedRows;
}

/** Lấy toàn bộ bản ghi từ bảng thuộc tính. */
export async function findAttributes(table) {
  const [rows] = await getPool().query(`SELECT * FROM ${table} ORDER BY name`);
  return rows;
}

/** Lấy các bản ghi đang hoạt động từ bảng thuộc tính. */
export async function findActiveAttributes(table) {
  const [rows] = await getPool().query(
    `SELECT * FROM ${table} WHERE status = 'ACTIVE' ORDER BY name`
  );
  return rows;
}

/** Thêm mới một bản ghi vào bảng thuộc tính. */
export async function insertAttribute(table, data, hasHex) {
  const sql = hasHex
    ? `INSERT INTO ${table} (name, hex_code) VALUES (?, ?)`
    : `INSERT INTO ${table} (name) VALUES (?)`;
  const args = hasHex ? [data.name, data.hexCode || null] : [data.name];
  const [result] = await getPool().query(sql, args);
  return String(result.insertId);
}

/** Cập nhật một bản ghi trong bảng thuộc tính. */
export async function updateAttribute(table, id, data, hasHex) {
  const sql = hasHex
    ? `UPDATE ${table}
       SET name = COALESCE(?, name),
           hex_code = COALESCE(?, hex_code),
           status = COALESCE(?, status)
       WHERE id = ?`
    : `UPDATE ${table}
       SET name = COALESCE(?, name),
           status = COALESCE(?, status)
       WHERE id = ?`;
  const args = hasHex
    ? [data.name ?? null, data.hexCode ?? null, data.status ?? null, id]
    : [data.name ?? null, data.status ?? null, id];
  const [result] = await getPool().query(sql, args);
  return result.affectedRows;
}

/** Truy vấn danh sách sản phẩm công khai (chỉ hiển thị sản phẩm còn ít nhất 1 biến thể khả dụng). */
export async function findPublicProducts(query, { limit, offset }) {
  const { where, params, orderBy } = buildProductFilters(query);
  // Chỉ hiển thị trên cửa hàng những sản phẩm còn hàng khả dụng (on_hand > reserved)
  const inStockClause =
    "EXISTS (SELECT 1 FROM product_variants av LEFT JOIN inventories ai ON ai.variant_id = av.id WHERE av.product_id = p.id AND av.status = 'ACTIVE' AND COALESCE(ai.on_hand, 0) > COALESCE(ai.reserved, 0))";
  const publicWhere = where ? `${where} AND ${inStockClause}` : `WHERE ${inStockClause}`;

  const [[countRow]] = await getPool().query(
    `SELECT COUNT(*) AS total FROM products p ${publicWhere}`,
    params
  );

  const [rows] = await getPool().query(
    `SELECT p.id, p.category_id, p.brand_id, p.name, p.slug, p.room_type,
            MIN(v.selling_price) AS min_price, MAX(v.selling_price) AS max_price,
            COALESCE(SUM(GREATEST(0, COALESCE(i.on_hand, 0) - COALESCE(i.reserved, 0))), 0) AS total_available,
            (SELECT ma.public_id FROM product_images pi JOIN media_assets ma ON ma.id = pi.media_id
             WHERE pi.product_id = p.id AND ma.status = 'ACTIVE'
             ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_public_id,
            (SELECT ma.version FROM product_images pi JOIN media_assets ma ON ma.id = pi.media_id
             WHERE pi.product_id = p.id AND ma.status = 'ACTIVE'
             ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_version
     FROM products p
     LEFT JOIN product_variants v ON v.product_id = p.id AND v.status = 'ACTIVE'
     LEFT JOIN inventories i ON i.variant_id = v.id
     ${publicWhere}
     GROUP BY p.id
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return { rows, total: Number(countRow.total || 0) };
}

/** Truy vấn danh sách sản phẩm cho trang quản trị (mọi trạng thái). */
export async function findAdminProducts(query, { limit, offset }) {
  const { where, params, orderBy } = buildProductFilters(query, { includeAllStatuses: true });
  const [[count]] = await getPool().query(
    `SELECT COUNT(*) AS total FROM products p ${where}`,
    params
  );
  const [rows] = await getPool().query(
    `SELECT p.*, MIN(v.selling_price) AS min_price, COUNT(v.id) AS variant_count,
            (SELECT ma.public_id FROM product_images pi JOIN media_assets ma ON ma.id = pi.media_id
             WHERE pi.product_id = p.id AND ma.status = 'ACTIVE'
             ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_public_id,
            (SELECT ma.version FROM product_images pi JOIN media_assets ma ON ma.id = pi.media_id
             WHERE pi.product_id = p.id AND ma.status = 'ACTIVE'
             ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_version
     FROM products p
     LEFT JOIN product_variants v ON v.product_id = p.id
     ${where}
     GROUP BY p.id
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return { rows, total: Number(count.total) };
}

/** Tìm sản phẩm đang hoạt động theo ID hoặc slug. */
export async function findActiveProductById(idOrSlug) {
  const key = String(idOrSlug);
  const byId = /^\d+$/.test(key);
  const [rows] = await getPool().query(
    `SELECT * FROM products WHERE ${byId ? 'id' : 'slug'} = ? AND status = 'ACTIVE' LIMIT 1`,
    [key]
  );
  return rows[0] || null;
}

/** Tìm sản phẩm bất kể trạng thái theo ID. */
export async function findProductById(id) {
  const [rows] = await getPool().query('SELECT * FROM products WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

/** Lấy toàn bộ biến thể và số lượng tồn kho của một sản phẩm (dành cho quản trị). */
export async function findAllVariantsByProductId(productId) {
  const [rows] = await getPool().query(
    `SELECT v.*, c.name AS color_name, c.hex_code, m.name AS material_name,
            COALESCE(i.on_hand, 0) AS on_hand,
            COALESCE(i.reserved, 0) AS reserved,
            GREATEST(0, COALESCE(i.on_hand, 0) - COALESCE(i.reserved, 0)) AS available_qty
     FROM product_variants v
     JOIN colors c ON c.id = v.color_id
     JOIN materials m ON m.id = v.material_id
     LEFT JOIN inventories i ON i.variant_id = v.id
     WHERE v.product_id = ?
     ORDER BY v.id`,
    [productId]
  );
  return rows;
}

/** Lấy danh sách ID phong cách gắn với sản phẩm. */
export async function findProductStyleIds(productId) {
  const [rows] = await getPool().query(
    'SELECT style_id FROM product_styles WHERE product_id = ?',
    [productId]
  );
  return rows.map((r) => String(r.style_id));
}

/** Lấy danh sách biến thể đang hoạt động của sản phẩm. */
export async function findActiveVariantsByProductId(productId, { detailed = false } = {}) {
  const sql = detailed
    ? `SELECT v.*, c.name AS color_name, c.hex_code, m.name AS material_name,
              GREATEST(0, COALESCE(i.on_hand, 0) - COALESCE(i.reserved, 0)) AS available_qty
       FROM product_variants v
       JOIN colors c ON c.id = v.color_id
       JOIN materials m ON m.id = v.material_id
       LEFT JOIN inventories i ON i.variant_id = v.id
       WHERE v.product_id = ? AND v.status = 'ACTIVE'
       ORDER BY v.id`
    : `SELECT v.*, GREATEST(0, COALESCE(i.on_hand, 0) - COALESCE(i.reserved, 0)) AS available_qty
       FROM product_variants v
       LEFT JOIN inventories i ON i.variant_id = v.id
       WHERE v.product_id = ? AND v.status = 'ACTIVE'`;
  const [rows] = await getPool().query(sql, [productId]);
  return rows;
}

/** Lấy danh sách ảnh đang hoạt động của sản phẩm theo thứ tự ưu tiên ảnh chính. */
export async function findProductImages(productId) {
  const [rows] = await getPool().query(
    `SELECT pi.id, pi.variant_id, pi.is_primary, pi.sort_order, ma.public_id, ma.version
     FROM product_images pi
     JOIN media_assets ma ON ma.id = pi.media_id
     WHERE pi.product_id = ? AND ma.status = 'ACTIVE'
     ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC`,
    [productId]
  );
  return rows;
}

/** Lấy tối đa 50 đánh giá đã duyệt mới nhất của sản phẩm. */
export async function findApprovedReviewsByProductId(productId) {
  const [rows] = await getPool().query(
    `SELECT r.id, r.rating, r.content, r.staff_reply, r.created_at, u.full_name AS author_name
     FROM reviews r
     JOIN users u ON u.id = r.user_id
     WHERE r.product_id = ? AND r.status = 'PUBLISHED'
     ORDER BY r.id DESC
     LIMIT 50`,
    [productId]
  );
  return rows;
}

/** Thêm sản phẩm mới ở trạng thái DRAFT trong transaction. */
export async function insertProduct(conn, data) {
  const [result] = await conn.query(
    `INSERT INTO products (category_id, brand_id, name, slug, description, room_type, warranty_months, assembly_required, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT')`,
    [
      data.categoryId,
      data.brandId || null,
      data.name,
      data.slug,
      data.description,
      data.roomType,
      data.warrantyMonths,
      data.assemblyRequired,
    ]
  );
  return String(result.insertId);
}

/** Thay thế toàn bộ danh sách phong cách của sản phẩm trong transaction. */
export async function replaceProductStyles(conn, productId, styleIds) {
  await conn.query('DELETE FROM product_styles WHERE product_id = ?', [productId]);
  for (const styleId of styleIds) {
    await conn.query('INSERT IGNORE INTO product_styles (product_id, style_id) VALUES (?, ?)', [
      productId,
      styleId,
    ]);
  }
}

/** Kiểm tra sản phẩm có ít nhất một biến thể đang hoạt động hay không. */
export async function countActiveVariants(conn, productId) {
  const [rows] = await conn.query(
    "SELECT id FROM product_variants WHERE product_id = ? AND status = 'ACTIVE' LIMIT 1",
    [productId]
  );
  return rows.length;
}

/** Tìm thương hiệu theo tên (không phân biệt hoa thường) hoặc tạo mới nếu chưa có. */
export async function findOrCreateBrandByName(conn, name) {
  const clean = String(name || '').trim();
  if (!clean) return null;
  const [existing] = await conn.query(
    'SELECT id FROM brands WHERE LOWER(name) = LOWER(?) LIMIT 1',
    [clean]
  );
  if (existing[0]?.id) return String(existing[0].id);
  const [inserted] = await conn.query('INSERT INTO brands (name) VALUES (?)', [clean]);
  return String(inserted.insertId);
}

/** Cập nhật thông tin sản phẩm trong transaction. */
export async function updateProduct(conn, id, data) {
  // Cho phép xóa liên kết thương hiệu khi client truyền tường minh brandId = null mà không kèm brandName
  const clearBrand = data.brandId === null && !data.brandName ? 1 : 0;
  const [result] = await conn.query(
    `UPDATE products
     SET category_id = COALESCE(?, category_id),
         brand_id = CASE WHEN ? = 1 THEN NULL ELSE COALESCE(?, brand_id) END,
         name = COALESCE(?, name),
         slug = COALESCE(?, slug),
         description = COALESCE(?, description),
         room_type = COALESCE(?, room_type),
         warranty_months = COALESCE(?, warranty_months),
         assembly_required = COALESCE(?, assembly_required),
         status = COALESCE(?, status)
     WHERE id = ?`,
    [
      data.categoryId ?? null,
      clearBrand,
      data.brandId ?? null,
      data.name ?? null,
      data.slug ?? null,
      data.description ?? null,
      data.roomType ?? null,
      data.warrantyMonths ?? null,
      data.assemblyRequired ?? null,
      data.status ?? null,
      id,
    ]
  );
  return result.affectedRows;
}

/** Thêm biến thể mới và khởi tạo bản ghi tồn kho mặc định (0/0) trong transaction. */
export async function insertVariant(conn, productId, data) {
  const [result] = await conn.query(
    `INSERT INTO product_variants (product_id, sku, color_id, material_id, length_cm, width_cm, height_cm, weight_kg, selling_price)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      productId,
      data.sku,
      data.colorId,
      data.materialId,
      data.lengthCm,
      data.widthCm,
      data.heightCm,
      data.weightKg || null,
      data.sellingPrice,
    ]
  );
  await conn.query(
    'INSERT IGNORE INTO inventories (variant_id, on_hand, reserved, avg_unit_cost) VALUES (?, 0, 0, 0)',
    [result.insertId]
  );
  return String(result.insertId);
}

/** Cập nhật thông tin biến thể theo ID. */
export async function updateVariant(id, data) {
  const [result] = await getPool().query(
    `UPDATE product_variants
     SET sku = COALESCE(?, sku),
         color_id = COALESCE(?, color_id),
         material_id = COALESCE(?, material_id),
         length_cm = COALESCE(?, length_cm),
         width_cm = COALESCE(?, width_cm),
         height_cm = COALESCE(?, height_cm),
         weight_kg = COALESCE(?, weight_kg),
         selling_price = COALESCE(?, selling_price),
         status = COALESCE(?, status)
     WHERE id = ?`,
    [
      data.sku ?? null,
      data.colorId ?? null,
      data.materialId ?? null,
      data.lengthCm ?? null,
      data.widthCm ?? null,
      data.heightCm ?? null,
      data.weightKg ?? null,
      data.sellingPrice ?? null,
      data.status ?? null,
      id,
    ]
  );
  return result.affectedRows;
}

/** Kiểm tra biến thể có thuộc về sản phẩm tương ứng hay không. */
export async function variantBelongsToProduct(variantId, productId) {
  const [rows] = await getPool().query(
    'SELECT id FROM product_variants WHERE id = ? AND product_id = ? LIMIT 1',
    [variantId, productId]
  );
  return rows.length > 0;
}

/** Lưu bản ghi ảnh sản phẩm đã tải lên Cloudinary vào media_assets và product_images. */
export async function insertProductImage(
  conn,
  { userId, productId, variantId, isPrimary, sortOrder, file, uploadResult, sha }
) {
  const [mediaRes] = await conn.query(
    `INSERT INTO media_assets
     (owner_user_id, public_id, asset_id, version, delivery_type, purpose, mime_type, width, height, bytes, sha256, status)
     VALUES (?, ?, ?, ?, 'upload', 'PRODUCT_IMAGE', ?, ?, ?, ?, ?, 'ACTIVE')`,
    [
      userId,
      uploadResult.public_id,
      uploadResult.asset_id,
      String(uploadResult.version),
      file.mimetype,
      uploadResult.width || 0,
      uploadResult.height || 0,
      uploadResult.bytes || file.size,
      sha,
    ]
  );
  if (isPrimary) {
    await conn.query('UPDATE product_images SET is_primary = 0 WHERE product_id = ?', [productId]);
  }
  const [imgRes] = await conn.query(
    'INSERT INTO product_images (product_id, variant_id, media_id, is_primary, sort_order) VALUES (?, ?, ?, ?, ?)',
    [productId, variantId, mediaRes.insertId, isPrimary, sortOrder]
  );
  return String(imgRes.insertId);
}

/** Lưu bản ghi ảnh sản phẩm từ URL ngoài vào media_assets và product_images. */
export async function insertExternalProductImage(
  conn,
  { userId, productId, variantId, isPrimary, sortOrder, imageUrl, assetId }
) {
  const [mediaRes] = await conn.query(
    `INSERT INTO media_assets
     (owner_user_id, public_id, asset_id, version, delivery_type, purpose, mime_type, width, height, bytes, sha256, status)
     VALUES (?, ?, ?, '1', 'external', 'PRODUCT_IMAGE', 'image/external', 0, 0, 0, NULL, 'ACTIVE')`,
    [userId, imageUrl, assetId]
  );
  if (isPrimary) {
    await conn.query('UPDATE product_images SET is_primary = 0 WHERE product_id = ?', [productId]);
  }
  const [imgRes] = await conn.query(
    'INSERT INTO product_images (product_id, variant_id, media_id, is_primary, sort_order) VALUES (?, ?, ?, ?, ?)',
    [productId, variantId, mediaRes.insertId, isPrimary, sortOrder]
  );
  return String(imgRes.insertId);
}

/** Tìm thông tin ảnh sản phẩm kèm thông tin media_assets theo ID. */
export async function findProductImageById(id) {
  const [rows] = await getPool().query(
    `SELECT pi.id, pi.product_id, pi.media_id, ma.public_id, ma.delivery_type
     FROM product_images pi
     JOIN media_assets ma ON ma.id = pi.media_id
     WHERE pi.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

/** Đặt ảnh làm ảnh đại diện chính và bỏ cờ chính ở các ảnh còn lại của sản phẩm. */
export async function setPrimaryProductImage(conn, id, productId) {
  await conn.query('UPDATE product_images SET is_primary = 0 WHERE product_id = ?', [productId]);
  await conn.query('UPDATE product_images SET is_primary = 1 WHERE id = ?', [id]);
}

/** Xóa liên kết ảnh sản phẩm và đánh dấu DELETED trên media_assets nếu không còn tham chiếu. */
export async function deleteProductImage(conn, id, mediaId) {
  await conn.query('DELETE FROM product_images WHERE id = ?', [id]);
  const [refs] = await conn.query(
    'SELECT COUNT(*) AS cnt FROM product_images WHERE media_id = ?',
    [mediaId]
  );
  // Chỉ đánh dấu xóa mềm media_assets khi không còn bản ghi product_images nào dùng chung
  if (Number(refs[0]?.cnt || 0) === 0) {
    await conn.query(
      "UPDATE media_assets SET status = 'DELETED', deleted_at = NOW(3) WHERE id = ?",
      [mediaId]
    );
    return true;
  }
  return false;
}

