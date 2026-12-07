ALTER TABLE return_requests ADD COLUMN reason_code VARCHAR(32) NOT NULL DEFAULT 'UNCLASSIFIED';
ALTER TABLE return_requests ADD COLUMN customer_fee_rate_bps INT UNSIGNED NULL;
ALTER TABLE refunds ADD COLUMN gross_amount DECIMAL(18,0) NULL;
ALTER TABLE refunds ADD COLUMN fee_amount DECIMAL(18,0) NOT NULL DEFAULT 0;
ALTER TABLE refunds ADD COLUMN fee_rate_bps INT UNSIGNED NOT NULL DEFAULT 0;
ALTER TABLE refunds ADD COLUMN bank_details_ciphertext TEXT NULL;
ALTER TABLE refunds ADD COLUMN bank_account_last4 VARCHAR(4) NULL;
ALTER TABLE refunds ADD COLUMN bank_name VARCHAR(150) NULL;
ALTER TABLE refunds ADD COLUMN beneficiary_name VARCHAR(150) NULL;
ALTER TABLE refunds ADD COLUMN customer_accepted_at DATETIME(3) NULL;
ALTER TABLE refunds ADD COLUMN transfer_recorded_by BIGINT UNSIGNED NULL;
ALTER TABLE refunds ADD COLUMN transfer_recorded_at DATETIME(3) NULL;
ALTER TABLE refunds ADD COLUMN verified_by BIGINT UNSIGNED NULL;
ALTER TABLE refunds ADD COLUMN verified_at DATETIME(3) NULL;
ALTER TABLE refunds ADD COLUMN verification_reference VARCHAR(150) NULL;
CREATE TABLE IF NOT EXISTS refund_transfer_attempts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  refund_id BIGINT UNSIGNED NOT NULL,
  actor_id BIGINT UNSIGNED NOT NULL,
  bank_reference VARCHAR(150) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_refund_attempt_bank_reference (bank_reference),
  KEY idx_refund_attempt_refund (refund_id),
  CONSTRAINT fk_refund_attempt_refund FOREIGN KEY (refund_id) REFERENCES refunds(id),
  CONSTRAINT fk_refund_attempt_actor FOREIGN KEY (actor_id) REFERENCES users(id)
);
