import { getPool } from '../../config/db.js';

/** Lấy danh sách nhà cung cấp có phân trang. */
export async function findSuppliers({ limit, offset }) {
  const [[count]] = await getPool().query('SELECT COUNT(*) AS total FROM suppliers');
  const [rows] = await getPool().query(
    'SELECT * FROM suppliers ORDER BY id DESC LIMIT ? OFFSET ?',
    [limit, offset]
  );
  return { rows, total: Number(count.total) };
}

/** Thêm mới nhà cung cấp và trả về ID vừa tạo. */
export async function insertSupplier(data) {
  const [result] = await getPool().query(
    'INSERT INTO suppliers (name, contact_name, phone, email, address) VALUES (?, ?, ?, ?, ?)',
    [
      data.name,
      data.contactName || null,
      data.phone || null,
      data.email || null,
      data.address || null,
    ]
  );
  return String(result.insertId);
}

/** Cập nhật thông tin nhà cung cấp theo ID. */
export async function updateSupplier(id, data) {
  const [result] = await getPool().query(
    `UPDATE suppliers
     SET name = COALESCE(?, name),
         contact_name = COALESCE(?, contact_name),
         phone = COALESCE(?, phone),
         email = COALESCE(?, email),
         address = COALESCE(?, address),
         status = COALESCE(?, status)
     WHERE id = ?`,
    [
      data.name ?? null,
      data.contactName ?? null,
      data.phone ?? null,
      data.email ?? null,
      data.address ?? null,
      data.status ?? null,
      id,
    ]
  );
  return result.affectedRows;
}

/** Truy vấn danh sách tồn kho kèm thông tin SKU, sản phẩm và giá trị tồn kho. */
export async function findInventories({ lowStockOnly, limit, offset }) {
  const where = lowStockOnly ? 'WHERE (i.on_hand - i.reserved) <= i.low_stock_threshold' : '';
  const [[count]] = await getPool().query(`SELECT COUNT(*) AS total FROM inventories i ${where}`);
  const [rows] = await getPool().query(
    `SELECT i.*, v.sku, p.name AS product_name,
            (i.on_hand - i.reserved) AS available_qty,
            (i.on_hand * i.avg_unit_cost) AS total_value
     FROM inventories i
     JOIN product_variants v ON v.id = i.variant_id
     JOIN products p ON p.id = v.product_id
     ${where}
     ORDER BY i.variant_id DESC
     LIMIT ? OFFSET ?`,
    [limit, offset]
  );
  return { rows, total: Number(count.total) };
}

/** Truy vấn lịch sử biến động tồn kho, có thể lọc theo variantId. */
export async function findMovements({ variantId, limit, offset }) {
  const where = variantId ? 'WHERE variant_id = ?' : '';
  const [[count]] = await getPool().query(
    `SELECT COUNT(*) AS total FROM inventory_movements ${where}`,
    variantId ? [variantId] : []
  );
  const params = variantId ? [variantId, limit, offset] : [limit, offset];
  const [rows] = await getPool().query(
    `SELECT * FROM inventory_movements ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    params
  );
  return { rows, total: Number(count.total) };
}

/** Lấy danh sách phiếu kho có phân trang. */
export async function findStockDocuments({ limit, offset }) {
  const [[count]] = await getPool().query('SELECT COUNT(*) AS total FROM stock_documents');
  const [rows] = await getPool().query(
    'SELECT * FROM stock_documents ORDER BY id DESC LIMIT ? OFFSET ?',
    [limit, offset]
  );
  return { rows, total: Number(count.total) };
}

/** Tìm chi tiết phiếu kho kèm danh sách dòng hàng theo ID. */
export async function findStockDocumentById(id) {
  const [docs] = await getPool().query('SELECT * FROM stock_documents WHERE id = ? LIMIT 1', [id]);
  if (docs.length === 0) return null;
  const [items] = await getPool().query(
    `SELECT sdi.*, v.sku
     FROM stock_document_items sdi
     JOIN product_variants v ON v.id = sdi.variant_id
     WHERE sdi.document_id = ?`,
    [id]
  );
  return { ...docs[0], items };
}

/** Tạo phiếu kho mới ở trạng thái DRAFT cùng các dòng hàng trong transaction. */
export async function insertStockDocument(conn, userId, data) {
  const [docRes] = await conn.query(
    `INSERT INTO stock_documents (code, type, supplier_id, created_by, status, note)
     VALUES (?, ?, ?, ?, 'DRAFT', ?)`,
    [data.code, data.type, data.supplierId || null, userId, data.note || null]
  );
  const id = docRes.insertId;
  for (const item of data.items) {
    await conn.query(
      `INSERT INTO stock_document_items (document_id, variant_id, quantity_delta, unit_cost, note)
       VALUES (?, ?, ?, ?, ?)`,
      [id, item.variantId, item.quantityDelta, item.unitCost, item.note || null]
    );
  }
  return String(id);
}

/** Khóa bản ghi phiếu kho để ghi sổ an toàn trong transaction. */
export async function lockStockDocument(conn, id) {
  const [rows] = await conn.query(
    'SELECT * FROM stock_documents WHERE id = ? LIMIT 1 FOR UPDATE',
    [id]
  );
  return rows[0] || null;
}

/** Lấy các dòng hàng của phiếu kho theo thứ tự variant_id tăng dần để khóa tồn kho tránh deadlock. */
export async function findStockDocumentItemsForPost(conn, docId) {
  // Sắp xếp theo variant_id tăng dần giúp thứ tự khóa dòng nhất quán giữa các giao dịch đồng thời
  const [rows] = await conn.query(
    'SELECT * FROM stock_document_items WHERE document_id = ? ORDER BY variant_id ASC',
    [docId]
  );
  return rows;
}

/** Khóa bản ghi tồn kho theo variant_id trong transaction. */
export async function lockInventoryByVariantId(conn, variantId) {
  const [rows] = await conn.query(
    'SELECT * FROM inventories WHERE variant_id = ? LIMIT 1 FOR UPDATE',
    [variantId]
  );
  return rows[0] || null;
}

/** Cập nhật số lượng tồn thực tế và giá vốn bình quân gia quyền. */
export async function updateInventoryBalance(conn, variantId, { onHand, avgUnitCost }) {
  await conn.query(
    'UPDATE inventories SET on_hand = ?, avg_unit_cost = ? WHERE variant_id = ?',
    [onHand, avgUnitCost, variantId]
  );
}

/** Ghi một dòng lịch sử biến động tồn kho. */
export async function insertInventoryMovement(conn, movement) {
  await conn.query(
    `INSERT INTO inventory_movements
     (variant_id, document_id, actor_id, action, on_hand_delta, reserved_delta, on_hand_after, reserved_after, unit_cost, event_key, note)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    [
      movement.variantId,
      movement.documentId,
      movement.actorId,
      movement.action,
      movement.onHandDelta,
      movement.onHandAfter,
      movement.reservedAfter,
      movement.unitCost,
      movement.eventKey,
      movement.note,
    ]
  );
}

/** Đánh dấu phiếu kho đã ghi sổ (POSTED). */
export async function markStockDocumentPosted(conn, docId, userId) {
  await conn.query(
    "UPDATE stock_documents SET status = 'POSTED', posted_by = ?, posted_at = NOW(3) WHERE id = ?",
    [userId, docId]
  );
}

