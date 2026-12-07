import { getPool } from '../config/db.js';

export const UNSEEN_SINCE_BEGINNING = '1970-01-01 00:00:00';

export async function findTabViews(userId, db = getPool()) {
  const [rows] = await db.query('SELECT tab_key, last_seen_at FROM tab_view_receipts WHERE user_id = ?', [userId]);
  return new Map(rows.map((row) => [row.tab_key, row.last_seen_at]));
}

export async function markTabViewsSeen(userId, keys, db = getPool()) {
  if (!keys.length) return;
  await db.query(`INSERT INTO tab_view_receipts (user_id, tab_key, last_seen_at)
    VALUES ${keys.map(() => '(?, ?, NOW(3))').join(', ')}
    ON DUPLICATE KEY UPDATE last_seen_at = GREATEST(last_seen_at, NOW(3))`,
  keys.flatMap((key) => [userId, key]));
}
