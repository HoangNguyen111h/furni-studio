INSERT IGNORE INTO roles (code, name) VALUES
  ('SALES', 'Kinh doanh / đơn hàng'),
  ('WAREHOUSE', 'Kho hàng'),
  ('FINANCE', 'Tài chính / hoàn tiền'),
  ('SUPPORT', 'Chăm sóc khách hàng'),
  ('CATALOG', 'Sản phẩm'),
  ('MARKETING', 'Tiếp thị');

INSERT IGNORE INTO permissions (code, name) VALUES
  ('returns.manage', 'Xử lý trả hàng và kiểm nhận'),
  ('returns.view', 'Xem hồ sơ trả hàng phục vụ hoàn tiền'),
  ('returns.review', 'Duyệt hoặc từ chối yêu cầu trả hàng'),
  ('returns.pickup', 'Phân công và cập nhật lấy hàng hoàn'),
  ('returns.receive', 'Kiểm nhận hàng hoàn và lập khoản hoàn');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN role_permissions rp ON rp.role_id = r.id
JOIN permissions existing ON existing.id = rp.permission_id AND existing.code = 'orders.manage'
JOIN permissions p ON p.code = 'returns.manage'
WHERE r.code = 'STAFF';

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE (r.code = 'SALES' AND p.code IN ('orders.manage', 'returns.view', 'returns.review', 'reports.view'))
   OR (r.code = 'WAREHOUSE' AND p.code IN ('inventory.manage', 'returns.view', 'returns.pickup', 'returns.receive'))
   OR (r.code = 'FINANCE' AND p.code IN ('payments.manage', 'returns.view', 'reports.view'))
   OR (r.code = 'SUPPORT' AND p.code = 'support.manage')
   OR (r.code = 'CATALOG' AND p.code = 'catalog.manage')
   OR (r.code = 'MARKETING' AND p.code = 'marketing.manage');
