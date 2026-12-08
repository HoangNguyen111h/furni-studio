/**
 * Trả về JSON thành công theo cấu trúc chuẩn `{ data, meta? }`.
 */
export function sendSuccess(res, data, meta = undefined, statusCode = 200) {
  const payload = { data };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

/**
 * Trả về phản hồi HTTP 201 Created kèm dữ liệu mới tạo.
 */
export function sendCreated(res, data, meta = undefined) {
  return sendSuccess(res, data, meta, 201);
}

/**
 * Trích xuất và giới hạn tham số phân trang (page >= 1, limit trong khoảng 1..100).
 */
export function parsePagination(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const rawLimit = Number.parseInt(query.limit, 10) || 20;
  const limit = Math.min(100, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}
