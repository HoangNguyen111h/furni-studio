ALTER TABLE return_requests ADD COLUMN reason_category VARCHAR(32) NOT NULL DEFAULT 'OTHER';

CREATE TABLE IF NOT EXISTS return_images (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  return_id BIGINT UNSIGNED NOT NULL,
  media_id BIGINT UNSIGNED NOT NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_return_images_media (return_id, media_id),
  KEY idx_return_images_media (media_id),
  CONSTRAINT fk_return_images_return FOREIGN KEY (return_id) REFERENCES return_requests(id),
  CONSTRAINT fk_return_images_media FOREIGN KEY (media_id) REFERENCES media_assets(id)
);
