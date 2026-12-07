CREATE TABLE IF NOT EXISTS tab_view_receipts (
  user_id BIGINT UNSIGNED NOT NULL,
  tab_key VARCHAR(48) NOT NULL,
  last_seen_at DATETIME(3) NOT NULL,
  PRIMARY KEY (user_id, tab_key),
  CONSTRAINT fk_tab_view_receipts_user FOREIGN KEY (user_id) REFERENCES users(id)
);
