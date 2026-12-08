import { getPool } from '../config/db.js';

/** Mốc thời gian mặc định khi người dùng chưa từng xem tab nào. */
export const UNSEEN_SINCE_BEGINNING = '1970-01-01 00:00:00';

/**
 * Lấy Map ánh xạ `tab_key -> last_seen_at` của một người dùng.
 */
export async function findTabViews(userId, db = getPool()) {
  const [rows] = await db.query(
    'SELECT tab_key, last_seen_at FROM tab_view_receipts WHERE user_id = ?',
    [userId],
  );
  return new Map(rows.map((row) => [row.tab_key, row.last_seen_at]));
}

/**
 * Cập nhật thời điểm xem gần nhất cho danh sách tab của người dùng.
 */
export async function markTabViewsSeen(userId, keys, db = getPool()) {
  if (!keys.length) return;
  await db.query(
    `INSERT INTO tab_view_receipts (user_id, tab_key, last_seen_at)
     VALUES ${keys.map(() => '(?, ?, NOW(3))').join(', ')}
     ON DUPLICATE KEY UPDATE last_seen_at = GREATEST(last_seen_at, NOW(3))`,
    keys.flatMap((key) => [userId, key]),
  );
}
