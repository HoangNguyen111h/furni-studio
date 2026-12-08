import { getPool } from '../../config/db.js';

/**
 * Lấy danh sách danh mục đang hoạt động để làm ngữ cảnh phân loại cho AI.
 */
export async function findActiveTaxonomy() {
  const [categories] = await getPool().query(
    "SELECT id, parent_id, name FROM categories WHERE status = 'ACTIVE' ORDER BY id LIMIT 100"
  );
  return categories.map(({ id, parent_id, name }) => ({
    id: String(id),
    parentId: parent_id == null ? null : String(parent_id),
    name,
  }));
}

/**
 * Gắn ảnh đại diện cho từng biến thể (ưu tiên ảnh riêng của biến thể, nếu không có thì lấy ảnh chung của sản phẩm).
 */
export function attachImages(rows, images) {
  return rows.map((row) => {
    const sameProduct = images.filter((image) => String(image.product_id) === String(row.product_id));
    const chosen =
      sameProduct.find((image) => String(image.variant_id) === String(row.variant_id)) ||
      sameProduct.find((image) => image.variant_id == null);
    return {
      ...row,
      image_public_id: chosen?.public_id || null,
      image_version: chosen?.version || null,
    };
  });
}

/**
 * Truy vấn ảnh sản phẩm đang hoạt động và ghép vào danh sách dòng sản phẩm.
 */
async function withProductImages(rows) {
  if (!rows.length) return rows;
  const [images] = await getPool().query(
    `SELECT pi.product_id, pi.variant_id, ma.public_id, ma.version
     FROM product_images pi
     JOIN media_assets ma ON ma.id = pi.media_id
     WHERE pi.product_id IN (?)
       AND (pi.variant_id IN (?) OR pi.variant_id IS NULL)
       AND ma.status = 'ACTIVE'
     ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC`,
    [
      [...new Set(rows.map((row) => String(row.product_id)))],
      rows.map((row) => String(row.variant_id)),
    ]
  );
  return attachImages(rows, images);
}

/**
 * Tìm các biến thể sản phẩm còn hàng khả dụng (`on_hand > reserved`) theo tiêu chí AI trích xuất.
 */
export async function findAvailableProducts(args) {
  const conditions = ["p.status = 'ACTIVE'", "v.status = 'ACTIVE'", 'i.on_hand > i.reserved'];
  const params = [];
  if (args.variantIds?.length) {
    conditions.push('v.id IN (?)');
    params.push(args.variantIds);
  }
  if (args.categoryId) {
    conditions.push(
      '(p.category_id = ? OR p.category_id IN (SELECT id FROM categories WHERE parent_id = ?))'
    );
    params.push(args.categoryId, args.categoryId);
  } else if (args.category) {
    conditions.push(
      '(p.name LIKE ? OR EXISTS (SELECT 1 FROM categories ca WHERE ca.id = p.category_id AND ca.name LIKE ?))'
    );
    params.push(`%${args.category}%`, `%${args.category}%`);
  }
  if (args.keyword) {
    conditions.push('(p.name LIKE ? OR p.description LIKE ? OR m.name LIKE ?)');
    params.push(...Array(3).fill(`%${args.keyword}%`));
  }
  if (args.maxPrice != null) {
    conditions.push('v.selling_price <= ?');
    params.push(args.maxPrice);
  }
  if (args.maxLengthCm != null) {
    conditions.push('v.length_cm <= ?');
    params.push(args.maxLengthCm);
  }
  if (args.maxWidthCm != null) {
    conditions.push('v.width_cm <= ?');
    params.push(args.maxWidthCm);
  }
  if (args.colors?.length) {
    conditions.push(`(${args.colors.map(() => 'c.name LIKE ?').join(' OR ')})`);
    params.push(...args.colors.map((color) => `%${color}%`));
  }
  if (args.styles?.length) {
    conditions.push(
      `EXISTS (
         SELECT 1
         FROM product_styles ps
         JOIN styles s ON s.id = ps.style_id
         WHERE ps.product_id = p.id AND (${args.styles.map(() => 's.name LIKE ?').join(' OR ')})
       )`
    );
    params.push(...args.styles.map((style) => `%${style}%`));
  }
  if (args.materials?.length) {
    conditions.push(
      `(${args.materials
        .map(() => '(m.name LIKE ? OR p.name LIKE ? OR p.description LIKE ?)')
        .join(' OR ')})`
    );
    params.push(...args.materials.flatMap((material) => Array(3).fill(`%${material}%`)));
  }
  const [rows] = await getPool().query(
    `SELECT v.id AS variant_id, v.sku, p.id AS product_id, p.name, p.description, p.room_type, v.selling_price,
            v.length_cm, v.width_cm, v.height_cm, c.name AS color_name, m.name AS material_name,
            (i.on_hand - i.reserved) AS available_qty
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     JOIN inventories i ON i.variant_id = v.id
     JOIN colors c ON c.id = v.color_id
     JOIN materials m ON m.id = v.material_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY ${args.preferWide ? 'v.width_cm DESC,' : ''} v.selling_price ASC, v.id ASC
     LIMIT ?`,
    [...params, args.limit]
  );
  return withProductImages(rows);
}

/**
 * Lấy thông tin chi tiết và tồn kho khả dụng của các biến thể theo danh sách ID.
 */
export async function findProductDetails(ids) {
  const [rows] = await getPool().query(
    `SELECT v.id AS variant_id, v.sku, p.id AS product_id, p.category_id, p.name, p.description, p.room_type,
            v.selling_price, v.length_cm, v.width_cm, v.height_cm,
            c.name AS color_name, m.name AS material_name,
            GREATEST(0, COALESCE(i.on_hand, 0) - COALESCE(i.reserved, 0)) AS available_qty
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     JOIN colors c ON c.id = v.color_id
     JOIN materials m ON m.id = v.material_id
     LEFT JOIN inventories i ON i.variant_id = v.id
     WHERE v.id IN (?) AND p.status = 'ACTIVE' AND v.status = 'ACTIVE'`,
    [ids]
  );
  return withProductImages(rows);
}

/**
 * Tạo phiên chat AI mới trong cơ sở dữ liệu.
 */
export async function createSession(userId, guestHash, title) {
  const [result] = await getPool().query(
    'INSERT INTO ai_sessions (user_id, guest_token_hash, title, context) VALUES (?, ?, ?, ?)',
    [userId, guestHash, title, JSON.stringify({})]
  );
  return String(result.insertId);
}

/**
 * Tìm phiên chat AI đang hoạt động theo ID.
 */
export async function findSession(id) {
  const [rows] = await getPool().query(
    "SELECT * FROM ai_sessions WHERE id = ? AND status = 'ACTIVE' LIMIT 1",
    [id]
  );
  return rows[0] || null;
}

/**
 * Liệt kê các phiên chat AI gần đây của người dùng theo phân trang.
 */
export async function listSessions(userId, limit, offset) {
  const [rows] = await getPool().query(
    `SELECT id, title, updated_at
     FROM ai_sessions
     WHERE user_id = ? AND status = 'ACTIVE'
     ORDER BY updated_at DESC
     LIMIT ? OFFSET ?`,
    [userId, limit, offset]
  );
  return rows;
}

/**
 * Lấy `limit` tin nhắn gần nhất của phiên chat và đảo lại đúng thứ tự thời gian tăng dần.
 */
export async function listMessages(sessionId, limit = 20) {
  const [rows] = await getPool().query(
    'SELECT id, role, content, created_at FROM ai_messages WHERE session_id = ? ORDER BY id DESC LIMIT ?',
    [sessionId, limit]
  );
  return rows.reverse();
}

/**
 * Lấy danh sách sản phẩm đã được AI gợi ý (còn hoạt động và còn hàng) cho các tin nhắn trợ lý.
 */
export async function findMessageRecommendations(messageIds) {
  if (!messageIds.length) return [];
  const [rows] = await getPool().query(
    `SELECT r.message_id, r.variant_id, r.reason, v.sku, v.selling_price, p.id AS product_id, p.name,
            v.length_cm, v.width_cm, v.height_cm,
            (i.on_hand - i.reserved) AS available_qty
     FROM ai_recommendations r
     JOIN product_variants v ON v.id = r.variant_id AND v.status = 'ACTIVE'
     JOIN products p ON p.id = v.product_id AND p.status = 'ACTIVE'
     JOIN inventories i ON i.variant_id = v.id AND i.on_hand > i.reserved
     WHERE r.message_id IN (?)
     ORDER BY r.message_id, r.\`rank\``,
    [messageIds]
  );
  return withProductImages(rows);
}

/**
 * Lưu một tin nhắn mới vào phiên chat AI.
 */
export async function insertMessage(conn, sessionId, role, content, clientMessageId = null) {
  const [result] = await conn.query(
    'INSERT INTO ai_messages (session_id, role, content, client_message_id) VALUES (?, ?, ?, ?)',
    [sessionId, role, content, clientMessageId]
  );
  return String(result.insertId);
}

/**
 * Lưu phản hồi của trợ lý AI, cập nhật ngữ cảnh tích lũy của phiên và ghi các sản phẩm được gợi ý.
 */
export async function saveReply(conn, sessionId, reply, criteria, candidates) {
  const messageId = await insertMessage(conn, sessionId, 'ASSISTANT', reply);
  await conn.query('UPDATE ai_sessions SET context = ? WHERE id = ?', [
    JSON.stringify(criteria),
    sessionId,
  ]);
  for (const [index, item] of candidates.entries()) {
    await conn.query(
      `INSERT INTO ai_recommendations (message_id, variant_id, reason, \`rank\`, price_snapshot, available_snapshot)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [messageId, item.variant_id, item.reason, index + 1, item.selling_price, item.available_qty]
    );
  }
  return messageId;
}
