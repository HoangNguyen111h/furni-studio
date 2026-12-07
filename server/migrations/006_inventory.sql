-- 006_inventory.sql: Suppliers, inventories, stock documents, inventory movements

CREATE TABLE IF NOT EXISTS suppliers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  contact_name VARCHAR(150) NULL,
  phone VARCHAR(20) NULL,
  email VARCHAR(254) NULL,
  address TEXT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_suppliers_name (name)
);

CREATE TABLE IF NOT EXISTS inventories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  variant_id BIGINT UNSIGNED NOT NULL,
  on_hand INT UNSIGNED NOT NULL DEFAULT 0,
  reserved INT UNSIGNED NOT NULL DEFAULT 0,
  avg_unit_cost DECIMAL(18,0) NOT NULL DEFAULT 0,
  low_stock_threshold INT UNSIGNED NOT NULL DEFAULT 5,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_inventories_variant (variant_id),
  CONSTRAINT fk_inv_variant FOREIGN KEY (variant_id) REFERENCES product_variants(id)
);

CREATE TABLE IF NOT EXISTS stock_documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL,
  type VARCHAR(32) NOT NULL,
  supplier_id BIGINT UNSIGNED NULL,
  order_id BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  posted_by BIGINT UNSIGNED NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  note TEXT NULL,
  posted_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_sd_code (code),
  KEY idx_sd_status_created (status, created_at),
  KEY idx_sd_supplier (supplier_id),
  KEY idx_sd_order (order_id),
  CONSTRAINT fk_sd_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
  CONSTRAINT fk_sd_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_sd_created_by FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT fk_sd_posted_by FOREIGN KEY (posted_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS stock_document_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  document_id BIGINT UNSIGNED NOT NULL,
  variant_id BIGINT UNSIGNED NOT NULL,
  quantity_delta INT NOT NULL,
  unit_cost DECIMAL(18,0) NOT NULL DEFAULT 0,
  note TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_sdi_doc_variant (document_id, variant_id),
  KEY idx_sdi_variant (variant_id),
  CONSTRAINT fk_sdi_doc FOREIGN KEY (document_id) REFERENCES stock_documents(id),
  CONSTRAINT fk_sdi_variant FOREIGN KEY (variant_id) REFERENCES product_variants(id)
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  variant_id BIGINT UNSIGNED NOT NULL,
  document_id BIGINT UNSIGNED NULL,
  order_item_id BIGINT UNSIGNED NULL,
  actor_id BIGINT UNSIGNED NULL,
  action VARCHAR(32) NOT NULL,
  on_hand_delta INT NOT NULL DEFAULT 0,
  reserved_delta INT NOT NULL DEFAULT 0,
  on_hand_after INT UNSIGNED NOT NULL,
  reserved_after INT UNSIGNED NOT NULL,
  unit_cost DECIMAL(18,0) NOT NULL DEFAULT 0,
  event_key VARCHAR(150) NOT NULL,
  note TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_im_event_key (event_key),
  KEY idx_im_variant_created (variant_id, created_at),
  KEY idx_im_doc (document_id),
  KEY idx_im_order_item (order_item_id),
  CONSTRAINT fk_im_variant FOREIGN KEY (variant_id) REFERENCES product_variants(id),
  CONSTRAINT fk_im_doc FOREIGN KEY (document_id) REFERENCES stock_documents(id),
  CONSTRAINT fk_im_order_item FOREIGN KEY (order_item_id) REFERENCES order_items(id),
  CONSTRAINT fk_im_actor FOREIGN KEY (actor_id) REFERENCES users(id)
);
