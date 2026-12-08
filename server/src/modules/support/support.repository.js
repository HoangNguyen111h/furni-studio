import { getPool } from '../../config/db.js';

/**
 * Lấy danh sách yêu cầu hỗ trợ của một khách hàng theo phân trang.
 */
export async function findCustomerSupportRequests(userId, { limit, offset }) {
  const [rows] = await getPool().query(
    'SELECT * FROM support_requests WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?',
    [userId, limit, offset]
  );
  return rows;
}

/**
 * Tìm bản ghi hoàn tiền thuộc sở hữu khách hàng để phục vụ tạo khiếu nại hoàn tiền.
 */
export async function findCustomerRefundForComplaint(refundId, userId) {
  const [rows] = await getPool().query(
    `SELECT r.id, r.status, o.id AS order_id, o.code AS order_code
     FROM refunds r
     JOIN payments p ON p.id = r.payment_id
     JOIN orders o ON o.id = p.order_id
     WHERE r.id = ? AND o.user_id = ?
     LIMIT 1`,
    [refundId, userId]
  );
  return rows[0] || null;
}

/**
 * Thêm mới yêu cầu hỗ trợ vào cơ sở dữ liệu.
 */
export async function insertSupportRequest(userId, b, consentAt) {
  const [result] = await getPool().query(
    `INSERT INTO support_requests
     (user_id, variant_id, order_id, visualization_id, shared_image_consent_at, type, subject, description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      b.variantId || null,
      b.orderId || null,
      b.visualizationId || null,
      consentAt,
      b.type,
      b.subject,
      b.description,
    ]
  );
  return String(result.insertId);
}

/**
 * Kiểm tra yêu cầu hỗ trợ có tồn tại và thuộc quyền sở hữu của khách hàng hay không.
 */
export async function findCustomerSupportById(requestId, userId) {
  const [rows] = await getPool().query(
    'SELECT id FROM support_requests WHERE id = ? AND user_id = ?',
    [requestId, userId]
  );
  return rows[0] || null;
}

/**
 * Tìm yêu cầu hỗ trợ chưa đóng của khách hàng để cho phép nhắn tin tiếp.
 */
export async function findOpenCustomerSupportById(requestId, userId) {
  const [rows] = await getPool().query(
    "SELECT id FROM support_requests WHERE id = ? AND user_id = ? AND status <> 'CLOSED'",
    [requestId, userId]
  );
  return rows[0] || null;
}

/**
 * Tìm yêu cầu hỗ trợ chưa đóng bất kỳ (dùng cho nhân viên phản hồi).
 */
export async function findOpenSupportById(requestId) {
  const [rows] = await getPool().query(
    "SELECT id FROM support_requests WHERE id = ? AND status <> 'CLOSED'",
    [requestId]
  );
  return rows[0] || null;
}

/**
 * Lấy toàn bộ tin nhắn của một yêu cầu hỗ trợ kèm tên và vai trò người gửi.
 */
export async function findSupportMessages(requestId) {
  const [rows] = await getPool().query(
    `SELECT sm.*, u.full_name AS sender_name, r.code AS sender_role
     FROM support_messages sm
     LEFT JOIN users u ON u.id = sm.sender_id
     LEFT JOIN roles r ON r.id = u.role_id
     WHERE sm.request_id = ?
     ORDER BY sm.id`,
    [requestId]
  );
  return rows;
}

/**
 * Lưu tin nhắn mới và cập nhật `updated_at` nếu người gửi là chủ yêu cầu.
 */
export async function insertSupportMessage(requestId, senderId, content) {
  const [result] = await getPool().query(
    'INSERT INTO support_messages (request_id, sender_id, content) VALUES (?, ?, ?)',
    [requestId, senderId, content]
  );
  await getPool().query(
    'UPDATE support_requests SET updated_at = NOW(3) WHERE id = ? AND user_id = ? AND status <> ?',
    [requestId, senderId, 'CLOSED']
  );
  return String(result.insertId);
}

/**
 * Tìm kiếm và phân trang danh sách yêu cầu hỗ trợ cho quản trị viên.
 */
export async function findAdminSupportRequests({ limit, offset, status = null, q = null }) {
  const clauses = [];
  const params = [];
  if (status) {
    clauses.push('sr.status = ?');
    params.push(status);
  }
  if (q) {
    const term = `%${q}%`;
    clauses.push(
      '(sr.subject LIKE ? OR sr.description LIKE ? OR u.full_name LIKE ? OR u.email LIKE ?)'
    );
    params.push(term, term, term, term);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [[count]] = await getPool().query(
    `SELECT COUNT(*) AS total FROM support_requests sr LEFT JOIN users u ON u.id = sr.user_id ${where}`,
    params
  );
  const [rows] = await getPool().query(
    `SELECT sr.*, u.full_name AS customer_name, u.email AS customer_email
     FROM support_requests sr
     LEFT JOIN users u ON u.id = sr.user_id
     ${where}
     ORDER BY sr.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return { rows, total: Number(count.total) };
}

/**
 * Cập nhật trạng thái và nhân viên phụ trách cho yêu cầu hỗ trợ.
 */
export async function updateSupportStatus(requestId, status, assignedTo) {
  const [result] = await getPool().query(
    'UPDATE support_requests SET status = ?, assigned_to = ? WHERE id = ?',
    [status, assignedTo, requestId]
  );
  return result.affectedRows;
}

/**
 * Lấy danh sách thông báo của người dùng theo phân trang.
 */
export async function findNotifications(userId, { limit, offset }) {
  const [rows] = await getPool().query(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?',
    [userId, limit, offset]
  );
  return rows;
}

/**
 * Đánh dấu một thông báo của người dùng là đã đọc.
 */
export async function markNotificationRead(notificationId, userId) {
  const [result] = await getPool().query(
    'UPDATE notifications SET read_at = NOW(3) WHERE id = ? AND user_id = ?',
    [notificationId, userId]
  );
  return result.affectedRows;
}

/**
 * Lấy tối đa 100 đánh giá đã xuất bản của một sản phẩm.
 */
export async function findPublishedProductReviews(productId) {
  const [rows] = await getPool().query(
    `SELECT r.id, r.rating, r.content, r.staff_reply, r.created_at, u.full_name
     FROM reviews r
     JOIN users u ON u.id = r.user_id
     WHERE r.product_id = ? AND r.status = 'PUBLISHED'
     ORDER BY r.id DESC
     LIMIT 100`,
    [productId]
  );
  return rows;
}

/**
 * Kiểm tra dòng sản phẩm trong đơn hàng đủ điều kiện đánh giá:
 * đơn phải ở trạng thái COMPLETED và không có yêu cầu trả hàng nào chưa bị từ chối.
 */
export async function findCompletedOrderItemForReview(orderItemId, userId, conn = null) {
  const db = conn || getPool();
  const lock = conn ? ' FOR UPDATE' : '';
  const [rows] = await db.query(
    `SELECT oi.variant_id, v.product_id, o.id AS order_id
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN product_variants v ON v.id = oi.variant_id
     WHERE oi.id = ? AND o.user_id = ? AND o.status = 'COMPLETED'${lock}`,
    [orderItemId, userId]
  );
  if (!rows.length) return null;
  const [returns] = await db.query(
    `SELECT id FROM return_requests WHERE order_id = ? AND status <> 'REJECTED' LIMIT 1${lock}`,
    [rows[0].order_id]
  );
  return returns.length ? null : rows[0];
}

/**
 * Thêm mới đánh giá sản phẩm ở trạng thái PUBLISHED.
 */
export async function insertReview(conn, { userId, orderItemId, productId, rating, content }) {
  const [result] = await conn.query(
    `INSERT INTO reviews (user_id, order_item_id, product_id, rating, content, status)
     VALUES (?, ?, ?, ?, ?, 'PUBLISHED')`,
    [userId, orderItemId, productId, rating, content]
  );
  return String(result.insertId);
}

/**
 * Gắn ảnh đính kèm vào bản ghi đánh giá.
 */
export async function insertReviewImage(conn, reviewId, mediaId) {
  await conn.query('INSERT INTO review_images (review_id, media_id) VALUES (?, ?)', [
    reviewId,
    mediaId,
  ]);
}

/**
 * Lấy danh sách đánh giá cho trang quản trị kèm cờ kiểm tra đơn hàng có yêu cầu trả hàng hay không.
 */
export async function findAdminReviews({ limit, offset, status = null, rating = null }) {
  const clauses = [];
  const params = [];
  if (status) {
    clauses.push('r.status = ?');
    params.push(status);
  }
  if (rating) {
    clauses.push('r.rating = ?');
    params.push(rating);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [[count]] = await getPool().query(
    `SELECT COUNT(*) AS total FROM reviews r ${where}`,
    params
  );
  const [rows] = await getPool().query(
    `SELECT r.*, p.name AS product_name,
      EXISTS (
        SELECT 1
        FROM order_items oi
        JOIN return_requests rr ON rr.order_id = oi.order_id
        WHERE oi.id = r.order_item_id AND rr.status <> 'REJECTED'
      ) AS hidden_by_return
     FROM reviews r
     LEFT JOIN products p ON p.id = r.product_id
     ${where}
     ORDER BY r.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return { rows, total: Number(count.total) };
}

/**
 * Cập nhật trạng thái kiểm duyệt và giữ nguyên phản hồi cũ của nhân viên nếu không truyền phản hồi mới.
 */
export async function updateReviewModeration(reviewId, { status, staffReply }) {
  const [result] = await getPool().query(
    'UPDATE reviews SET status = ?, staff_reply = COALESCE(?, staff_reply) WHERE id = ?',
    [status, staffReply || null, reviewId]
  );
  return result.affectedRows;
}
