-- 005_orders_payments_returns.sql: Orders, order items, redemptions, history, payments, shipments, returns, refunds

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  payment_method VARCHAR(32) NOT NULL,
  address_snapshot JSON NOT NULL,
  shipping_method VARCHAR(64) NOT NULL,
  subtotal DECIMAL(18,0) NOT NULL,
  discount_total DECIMAL(18,0) NOT NULL DEFAULT 0,
  shipping_fee DECIMAL(18,0) NOT NULL DEFAULT 0,
  total DECIMAL(18,0) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'VND',
  expires_at DATETIME(3) NULL,
  completed_at DATETIME(3) NULL,
  idempotency_key VARCHAR(100) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_orders_code (code),
  UNIQUE KEY uq_orders_user_idem (user_id, idempotency_key),
  KEY idx_orders_user_created (user_id, created_at),
  KEY idx_orders_status_expires (status, expires_at),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  variant_id BIGINT UNSIGNED NOT NULL,
  sku_snapshot VARCHAR(64) NOT NULL,
  name_snapshot VARCHAR(150) NOT NULL,
  variant_snapshot JSON NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price DECIMAL(18,0) NOT NULL,
  discount_allocated DECIMAL(18,0) NOT NULL DEFAULT 0,
  unit_cost_snapshot DECIMAL(18,0) NULL,
  ai_session_id BIGINT UNSIGNED NULL,
  visualization_id BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_oi_order (order_id),
  KEY idx_oi_variant (variant_id),
  KEY idx_oi_ai_session (ai_session_id),
  KEY idx_oi_vis (visualization_id),
  CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_oi_variant FOREIGN KEY (variant_id) REFERENCES product_variants(id),
  CONSTRAINT fk_oi_ai_session FOREIGN KEY (ai_session_id) REFERENCES ai_sessions(id),
  CONSTRAINT fk_oi_vis FOREIGN KEY (visualization_id) REFERENCES ai_visualizations(id)
);

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  coupon_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_cr_order (order_id),
  KEY idx_cr_coupon_user_status (coupon_id, user_id, status),
  KEY idx_cr_user (user_id),
  CONSTRAINT fk_cr_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id),
  CONSTRAINT fk_cr_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_cr_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS order_status_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  actor_id BIGINT UNSIGNED NULL,
  from_status VARCHAR(32) NULL,
  to_status VARCHAR(32) NOT NULL,
  reason TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_osh_order_created (order_id, created_at),
  KEY idx_osh_actor (actor_id),
  CONSTRAINT fk_osh_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_osh_actor FOREIGN KEY (actor_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  provider VARCHAR(64) NOT NULL,
  merchant_ref VARCHAR(64) NOT NULL,
  provider_transaction_id VARCHAR(150) NULL,
  amount DECIMAL(18,0) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'VND',
  status VARCHAR(32) NOT NULL,
  paid_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_payments_merchant_ref (merchant_ref),
  UNIQUE KEY uq_payments_provider_tx (provider, provider_transaction_id),
  KEY idx_payments_order_status (order_id, status),
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders(id)
);

CREATE TABLE IF NOT EXISTS payment_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  payment_id BIGINT UNSIGNED NOT NULL,
  provider_event_key VARCHAR(150) NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  payload_redacted JSON NOT NULL,
  processed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_pe_payment_event (payment_id, provider_event_key),
  CONSTRAINT fk_pe_payment FOREIGN KEY (payment_id) REFERENCES payments(id)
);

CREATE TABLE IF NOT EXISTS shipments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  carrier VARCHAR(150) NULL,
  tracking_code VARCHAR(64) NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  shipped_at DATETIME(3) NULL,
  delivered_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_shipments_order (order_id),
  CONSTRAINT fk_shipments_order FOREIGN KEY (order_id) REFERENCES orders(id)
);

CREATE TABLE IF NOT EXISTS return_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'REQUESTED',
  reason TEXT NOT NULL,
  resolved_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_rr_order_status (order_id, status),
  KEY idx_rr_user (user_id),
  CONSTRAINT fk_rr_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_rr_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS return_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  return_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  restock_quantity INT UNSIGNED NOT NULL DEFAULT 0,
  refund_amount DECIMAL(18,0) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ri_return_item (return_id, order_item_id),
  KEY idx_ri_order_item (order_item_id),
  CONSTRAINT fk_ritem_return FOREIGN KEY (return_id) REFERENCES return_requests(id),
  CONSTRAINT fk_ritem_order_item FOREIGN KEY (order_item_id) REFERENCES order_items(id)
);

CREATE TABLE IF NOT EXISTS refunds (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  payment_id BIGINT UNSIGNED NOT NULL,
  return_id BIGINT UNSIGNED NULL,
  amount DECIMAL(18,0) NOT NULL,
  status VARCHAR(32) NOT NULL,
  external_ref VARCHAR(150) NULL,
  reason TEXT NOT NULL,
  refunded_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_refunds_ext_ref (external_ref),
  KEY idx_refunds_payment_status (payment_id, status),
  KEY idx_refunds_return (return_id),
  CONSTRAINT fk_refunds_payment FOREIGN KEY (payment_id) REFERENCES payments(id),
  CONSTRAINT fk_refunds_return FOREIGN KEY (return_id) REFERENCES return_requests(id)
);
