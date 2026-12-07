ALTER TABLE return_requests ADD COLUMN pickup_carrier VARCHAR(150) NULL;
ALTER TABLE return_requests ADD COLUMN pickup_tracking_code VARCHAR(150) NULL;
ALTER TABLE return_requests ADD COLUMN pickup_requested_at DATETIME(3) NULL;
ALTER TABLE return_requests ADD COLUMN picked_up_at DATETIME(3) NULL;
ALTER TABLE return_requests ADD COLUMN pickup_failure_reason TEXT NULL;
