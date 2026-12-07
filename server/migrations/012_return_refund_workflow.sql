ALTER TABLE return_requests ADD COLUMN refund_bank_details_ciphertext TEXT NULL;
ALTER TABLE return_requests ADD COLUMN refund_bank_name VARCHAR(150) NULL;
ALTER TABLE return_requests ADD COLUMN refund_bank_account_last4 VARCHAR(4) NULL;
ALTER TABLE return_requests ADD COLUMN refund_beneficiary_name VARCHAR(150) NULL;
ALTER TABLE return_requests ADD COLUMN decision_note TEXT NULL;
ALTER TABLE return_requests ADD COLUMN inspection_note TEXT NULL;
