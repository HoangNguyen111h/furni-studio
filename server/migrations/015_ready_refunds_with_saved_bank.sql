-- Existing refunds with bank details no longer wait for a second customer confirmation.
UPDATE refunds
SET status = 'READY_TO_TRANSFER'
WHERE status = 'PENDING' AND bank_details_ciphertext IS NOT NULL;
