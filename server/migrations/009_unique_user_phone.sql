-- '?' is a legacy placeholder, not a usable contact number. Multiple users may
-- have it; NULL preserves the accounts and permits the unique index below.
UPDATE users SET phone = NULL WHERE TRIM(phone) = '?';
-- Keep the phone on its earliest account. Archive later assignments before
-- clearing them so staff can review and restore the original contact details.
CREATE TABLE IF NOT EXISTS user_phone_conflicts (
  user_id BIGINT UNSIGNED PRIMARY KEY,
  original_phone VARCHAR(20) NOT NULL,
  retained_user_id BIGINT UNSIGNED NOT NULL,
  recorded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);
INSERT INTO user_phone_conflicts (user_id, original_phone, retained_user_id)
SELECT u.id, u.phone, duplicates.keep_id
FROM users u
JOIN (
  SELECT phone, MIN(id) AS keep_id FROM users
  WHERE phone IS NOT NULL GROUP BY phone HAVING COUNT(*) > 1
) duplicates ON duplicates.phone = u.phone
WHERE u.id <> duplicates.keep_id
ON DUPLICATE KEY UPDATE user_id = user_id;
UPDATE users u
JOIN user_phone_conflicts c ON c.user_id = u.id AND c.original_phone = u.phone
SET u.phone = NULL;
ALTER TABLE users ADD UNIQUE KEY uq_users_phone (phone);
