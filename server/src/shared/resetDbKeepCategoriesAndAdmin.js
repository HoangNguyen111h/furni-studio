import { closePool, getPool } from '../config/db.js';
import { logger } from './logger.js';

const TABLES_TO_CLEAR = [
  // AI
  'ai_feedback',
  'ai_usage_logs',
  'ai_daily_quotas',
  'ai_visualizations',
  'ai_recommendations',
  'room_analyses',
  'room_images',
  'ai_messages',
  'ai_sessions',
  'ai_settings',

  // Support, notifications, logs, banners, collections, settings
  'support_messages',
  'support_requests',
  'notifications',
  'audit_logs',
  'tab_view_receipts',
  'collection_products',
  'collections',
  'banners',
  'system_settings',

  // Reviews
  'review_images',
  'reviews',

  // Refunds, returns, shipments, payments, orders, coupons, carts, wishlists
  'refund_transfer_attempts',
  'refunds',
  'return_images',
  'return_items',
  'return_requests',
  'shipments',
  'payment_events',
  'payments',
  'order_status_history',
  'coupon_redemptions',
  'order_items',
  'orders',
  'coupons',
  'cart_items',
  'carts',
  'wishlists',

  // Inventory & suppliers
  'inventory_movements',
  'stock_document_items',
  'stock_documents',
  'inventories',
  'suppliers',

  // Products & attributes (keeping categories)
  'product_images',
  'media_assets',
  'product_variants',
  'product_styles',
  'products',
  'brands',
  'styles',
  'materials',
  'colors',

  // User tokens & addresses (non-admin users deleted separately)
  'refresh_tokens',
  'password_reset_tokens',
  'addresses',
  'user_phone_conflicts',
];

async function run() {
  const confirmed = process.argv.includes('--confirm');
  const pool = getPool();
  const conn = await pool.getConnection();

  try {
    const [admins] = await conn.query(
      `SELECT u.id, u.email, u.full_name, r.code AS role_code
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       WHERE r.code = 'ADMIN'
       ORDER BY u.id ASC`
    );

    if (admins.length === 0) {
      throw new Error('Không tìm thấy tài khoản ADMIN nào trong DB. Đã hủy thao tác để tránh mất quyền quản trị.');
    }

    const [[categoryStats]] = await conn.query('SELECT COUNT(*) AS total FROM categories');
    const [[nonAdminStats]] = await conn.query(
      `SELECT COUNT(*) AS total
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       WHERE r.code <> 'ADMIN'`
    );

    const [existingTableRows] = await conn.query(
      'SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()'
    );
    const existingTables = new Set(existingTableRows.map((row) => row.table_name || row.TABLE_NAME));
    const targetTables = TABLES_TO_CLEAR.filter((name) => existingTables.has(name));

    logger.info('DB reset preview (giữ lại categories, roles/permissions và tài khoản ADMIN)', {
      confirmed,
      keepAdminAccounts: admins.map((a) => ({ id: String(a.id), email: a.email, fullName: a.full_name })),
      keepCategoriesCount: Number(categoryStats?.total || 0),
      deleteNonAdminUsersCount: Number(nonAdminStats?.total || 0),
      clearTablesCount: targetTables.length,
    });

    if (!confirmed) {
      console.log('\n[DRY-RUN] Chưa xóa dữ liệu nào.');
      console.log(`- Giữ lại ${admins.length} tài khoản ADMIN: ${admins.map((a) => a.email).join(', ')}`);
      console.log(`- Giữ lại ${Number(categoryStats?.total || 0)} danh mục (categories) và cấu hình phân quyền (roles/permissions).`);
      console.log(`- Sẽ xóa ${Number(nonAdminStats?.total || 0)} tài khoản không phải ADMIN và làm sạch ${targetTables.length} bảng dữ liệu.`);
      console.log('\nChạy lại với cờ --confirm để thực hiện xóa thật:');
      console.log('  node src/shared/resetDbKeepCategoriesAndAdmin.js --confirm\n');
      return;
    }

    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    try {
      for (const table of targetTables) {
        await conn.query(`TRUNCATE TABLE \`${table}\``);
      }

      const [userDeleteResult] = await conn.query(
        `DELETE u FROM users u
         INNER JOIN roles r ON r.id = u.role_id
         WHERE r.code <> 'ADMIN'`
      );

      logger.info('Đã xóa toàn bộ dữ liệu DB thành công', {
        truncatedTables: targetTables.length,
        deletedNonAdminUsers: Number(userDeleteResult?.affectedRows || 0),
        keptAdmins: admins.map((a) => a.email),
        keptCategories: Number(categoryStats?.total || 0),
      });
    } finally {
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    }
  } finally {
    conn.release();
    await closePool();
  }
}

run().catch((err) => {
  logger.error('DB reset failed', { error: err.message });
  process.exitCode = 1;
});
