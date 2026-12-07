-- 003_ai.sql: Gemini AI sessions, messages, room images, analyses, recommendations, visualizations, quotas

CREATE TABLE IF NOT EXISTS ai_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  guest_token_hash CHAR(64) NULL,
  title VARCHAR(150) NULL,
  context JSON NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  expires_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_ai_sessions_user_updated (user_id, updated_at),
  KEY idx_ai_sessions_guest (guest_token_hash),
  CONSTRAINT fk_ai_sessions_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ai_messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  role VARCHAR(32) NOT NULL,
  content TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'COMPLETED',
  client_message_id VARCHAR(100) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ai_msg_client (session_id, client_message_id),
  KEY idx_ai_msg_session_created (session_id, created_at),
  CONSTRAINT fk_ai_msg_session FOREIGN KEY (session_id) REFERENCES ai_sessions(id)
);

CREATE TABLE IF NOT EXISTS room_images (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  media_id BIGINT UNSIGNED NOT NULL,
  consent_at DATETIME(3) NOT NULL,
  consent_version VARCHAR(32) NOT NULL,
  dimensions_json JSON NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_room_images_media (media_id),
  KEY idx_room_images_user_created (user_id, created_at),
  KEY idx_room_images_session (session_id),
  CONSTRAINT fk_ri_session FOREIGN KEY (session_id) REFERENCES ai_sessions(id),
  CONSTRAINT fk_ri_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_ri_media FOREIGN KEY (media_id) REFERENCES media_assets(id)
);

CREATE TABLE IF NOT EXISTS room_analyses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_image_id BIGINT UNSIGNED NOT NULL,
  model VARCHAR(64) NOT NULL,
  result_json JSON NOT NULL,
  prompt_version VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'SUCCEEDED',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_ra_room_created (room_image_id, created_at),
  CONSTRAINT fk_ra_room FOREIGN KEY (room_image_id) REFERENCES room_images(id)
);

CREATE TABLE IF NOT EXISTS ai_recommendations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  message_id BIGINT UNSIGNED NOT NULL,
  variant_id BIGINT UNSIGNED NOT NULL,
  reason TEXT NOT NULL,
  `rank` INT NOT NULL,
  price_snapshot DECIMAL(18,0) NOT NULL,
  available_snapshot INT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ai_rec_msg_variant (message_id, variant_id),
  KEY idx_ai_rec_variant (variant_id),
  CONSTRAINT fk_ai_rec_msg FOREIGN KEY (message_id) REFERENCES ai_messages(id),
  CONSTRAINT fk_ai_rec_variant FOREIGN KEY (variant_id) REFERENCES product_variants(id)
);

CREATE TABLE IF NOT EXISTS ai_visualizations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  room_image_id BIGINT UNSIGNED NOT NULL,
  variant_id BIGINT UNSIGNED NOT NULL,
  reference_media_id BIGINT UNSIGNED NOT NULL,
  reference_version VARCHAR(64) NOT NULL,
  result_media_id BIGINT UNSIGNED NULL,
  model VARCHAR(64) NOT NULL,
  prompt_version VARCHAR(32) NOT NULL,
  placement TEXT NULL,
  cache_key CHAR(64) NOT NULL,
  request_key VARCHAR(100) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'QUEUED',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  lease_until DATETIME(3) NULL,
  started_at DATETIME(3) NULL,
  finished_at DATETIME(3) NULL,
  error_code VARCHAR(64) NULL,
  expires_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ai_vis_user_req (user_id, request_key),
  KEY idx_ai_vis_cache (user_id, cache_key, status),
  KEY idx_ai_vis_status_lease (status, lease_until),
  KEY idx_ai_vis_session (session_id),
  KEY idx_ai_vis_room (room_image_id),
  KEY idx_ai_vis_variant (variant_id),
  CONSTRAINT fk_vis_session FOREIGN KEY (session_id) REFERENCES ai_sessions(id),
  CONSTRAINT fk_vis_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_vis_room FOREIGN KEY (room_image_id) REFERENCES room_images(id),
  CONSTRAINT fk_vis_variant FOREIGN KEY (variant_id) REFERENCES product_variants(id),
  CONSTRAINT fk_vis_ref_media FOREIGN KEY (reference_media_id) REFERENCES media_assets(id),
  CONSTRAINT fk_vis_res_media FOREIGN KEY (result_media_id) REFERENCES media_assets(id)
);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NULL,
  visualization_id BIGINT UNSIGNED NULL,
  request_id VARCHAR(100) NOT NULL,
  operation VARCHAR(32) NOT NULL,
  model VARCHAR(64) NOT NULL,
  input_tokens INT UNSIGNED NULL,
  output_tokens INT UNSIGNED NULL,
  image_count INT UNSIGNED NOT NULL DEFAULT 0,
  estimated_cost_usd DECIMAL(18,8) NULL,
  status VARCHAR(32) NOT NULL,
  duration_ms INT UNSIGNED NOT NULL,
  error_code VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ai_usage_req (request_id),
  KEY idx_ai_usage_user_created (user_id, created_at),
  KEY idx_ai_usage_op_created (operation, created_at),
  CONSTRAINT fk_ai_usage_session FOREIGN KEY (session_id) REFERENCES ai_sessions(id),
  CONSTRAINT fk_ai_usage_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_ai_usage_vis FOREIGN KEY (visualization_id) REFERENCES ai_visualizations(id)
);

CREATE TABLE IF NOT EXISTS ai_daily_quotas (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  subject_key VARCHAR(150) NOT NULL,
  quota_date DATE NOT NULL,
  operation VARCHAR(32) NOT NULL,
  used_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ai_quota_subject_date_op (subject_key, quota_date, operation)
);

CREATE TABLE IF NOT EXISTS ai_settings (
  setting_key VARCHAR(100) PRIMARY KEY,
  value_json JSON NOT NULL,
  updated_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ai_settings_user FOREIGN KEY (updated_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ai_feedback (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  message_id BIGINT UNSIGNED NULL,
  visualization_id BIGINT UNSIGNED NULL,
  rating INT NOT NULL,
  comment TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_ai_feedback_user_created (user_id, created_at),
  KEY idx_ai_feedback_msg (message_id),
  KEY idx_ai_feedback_vis (visualization_id),
  CONSTRAINT fk_ai_fb_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_ai_fb_msg FOREIGN KEY (message_id) REFERENCES ai_messages(id),
  CONSTRAINT fk_ai_fb_vis FOREIGN KEY (visualization_id) REFERENCES ai_visualizations(id)
);
