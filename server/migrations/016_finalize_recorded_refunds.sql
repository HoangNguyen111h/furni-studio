-- A recorded transfer required staff confirmation that money was already sent.
-- Finish those legacy refunds under the new single-confirmation workflow.
UPDATE refunds
SET status = 'COMPLETED',
    refunded_at = COALESCE(refunded_at, transfer_recorded_at, updated_at)
WHERE status = 'TRANSFER_RECORDED' AND external_ref IS NOT NULL;

UPDATE return_requests rr
JOIN refunds rf ON rf.return_id = rr.id
SET rr.status = 'RESOLVED', rr.resolved_at = COALESCE(rr.resolved_at, rf.refunded_at)
WHERE rr.status = 'RECEIVED' AND rf.status = 'COMPLETED' AND rf.external_ref IS NOT NULL;
