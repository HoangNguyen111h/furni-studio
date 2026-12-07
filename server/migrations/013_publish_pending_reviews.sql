-- Existing reviews from completed purchases should be visible without manual approval.
UPDATE reviews SET status = 'PUBLISHED' WHERE status = 'PENDING';
