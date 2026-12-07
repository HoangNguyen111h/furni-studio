import { Errors } from '../../shared/errors.js';

export async function reserveDailyQuota(conn, subjectKey, operation, limit) {
  const todayUtc = new Date().toISOString().slice(0, 10);
  await conn.query(
    `INSERT INTO ai_daily_quotas (subject_key, quota_date, operation, used_count)
     VALUES (?, ?, ?, 0)
     ON DUPLICATE KEY UPDATE used_count = used_count`,
    [subjectKey, todayUtc, operation]
  );

  const [res] = await conn.query(
    `UPDATE ai_daily_quotas
     SET used_count = used_count + 1
     WHERE subject_key = ? AND quota_date = ? AND operation = ? AND used_count < ?`,
    [subjectKey, todayUtc, operation, limit]
  );
  if (res.affectedRows !== 1) {
    throw Errors.tooManyRequests(`Daily ${operation.toLowerCase()} quota exceeded`);
  }
}
