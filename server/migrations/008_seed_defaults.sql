-- 008_seed_defaults.sql: Default roles and permissions

INSERT IGNORE INTO roles (code, name) VALUES
  ('CUSTOMER', 'Customer'),
  ('STAFF', 'Staff'),
  ('ADMIN', 'Administrator');

INSERT IGNORE INTO permissions (code, name) VALUES
  ('catalog.manage', 'Manage categories, products, variants, images'),
  ('inventory.manage', 'Manage suppliers, stock documents, inventory'),
  ('orders.manage', 'View and process customer orders and shipments'),
  ('payments.manage', 'Reconcile payments and process refunds'),
  ('marketing.manage', 'Manage coupons, banners, collections'),
  ('support.manage', 'Moderate reviews and handle support requests'),
  ('reports.view', 'View sales, inventory, and customer reports'),
  ('users.manage', 'Manage users, staff, and roles'),
  ('ai.manage', 'Manage AI settings, quotas, usage, and jobs'),
  ('settings.manage', 'Manage system settings and audit logs');
