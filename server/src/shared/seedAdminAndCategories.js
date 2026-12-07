import bcrypt from 'bcryptjs';
import { closePool, getPool } from '../config/db.js';
import { logger } from './logger.js';

const PARENT_CATEGORIES = [
  { name: 'Bàn', slug: 'ban' },
  { name: 'Ghế', slug: 'ghe' },
  { name: 'Giường', slug: 'giuong' },
  { name: 'Tủ', slug: 'tu' },
  { name: 'Kệ', slug: 'ke' },
  { name: 'Gương', slug: 'guong' },
  { name: 'Đèn & Trang trí', slug: 'den-trang-tri' },
];

const CHILD_CATEGORIES = [
  { parentSlug: 'ban', name: 'Bàn trà', slug: 'ban-tra' },
  { parentSlug: 'ban', name: 'Bàn ăn', slug: 'ban-an' },
  { parentSlug: 'ban', name: 'Bàn làm việc', slug: 'ban-lam-viec' },
  { parentSlug: 'ban', name: 'Bàn góc & Bàn phụ', slug: 'ban-goc' },

  { parentSlug: 'ghe', name: 'Ghế sofa', slug: 'ghe-sofa' },
  { parentSlug: 'ghe', name: 'Ghế thư giãn', slug: 'ghe-thu-gian' },
  { parentSlug: 'ghe', name: 'Ghế ăn', slug: 'ghe-an' },
  { parentSlug: 'ghe', name: 'Ghế làm việc', slug: 'ghe-lam-viec' },
  { parentSlug: 'ghe', name: 'Ghế đôn', slug: 'ghe-don' },

  { parentSlug: 'giuong', name: 'Giường ngủ gỗ', slug: 'giuong-ngu-go' },
  { parentSlug: 'giuong', name: 'Giường bọc nệm', slug: 'giuong-boc-nem' },

  { parentSlug: 'tu', name: 'Tủ quần áo', slug: 'tu-quan-ao' },
  { parentSlug: 'tu', name: 'Tủ đầu giường', slug: 'tu-dau-giuong' },
  { parentSlug: 'tu', name: 'Tủ giày', slug: 'tu-giay' },
  { parentSlug: 'tu', name: 'Tủ trang trí', slug: 'tu-trang-tri' },

  { parentSlug: 'ke', name: 'Kệ tivi', slug: 'ke-tivi' },
  { parentSlug: 'ke', name: 'Kệ sách', slug: 'ke-sach' },
  { parentSlug: 'ke', name: 'Kệ trang trí', slug: 'ke-trang-tri' },

  { parentSlug: 'guong', name: 'Gương đứng toàn thân', slug: 'guong-dung' },
  { parentSlug: 'guong', name: 'Gương treo tường', slug: 'guong-treo-tuong' },

  { parentSlug: 'den-trang-tri', name: 'Đèn sàn', slug: 'den-san' },
  { parentSlug: 'den-trang-tri', name: 'Đèn bàn', slug: 'den-ban' },
];

function getArg(name, fallback) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : fallback;
}

async function seedAdminAndCategories() {
  const email = getArg('email', 'admin@furnistudio.vn').toLowerCase();
  const password = getArg('password', 'Admin@123456');
  const fullName = getArg('name', 'Quản trị viên');

  const pool = getPool();

  // 1. Đảm bảo roles cơ bản tồn tại
  await pool.query(
    `INSERT IGNORE INTO roles (code, name) VALUES
      ('ADMIN', 'Quản trị viên'),
      ('STAFF', 'Nhân viên'),
      ('CUSTOMER', 'Khách hàng')`
  );

  const [[adminRole]] = await pool.query('SELECT id FROM roles WHERE code = ? LIMIT 1', ['ADMIN']);
  if (!adminRole) {
    throw new Error('Không tìm thấy role ADMIN trong bảng roles');
  }

  // 2. Tạo hoặc cập nhật tài khoản admin
  const passwordHash = await bcrypt.hash(password, 10);
  await pool.query(
    `INSERT INTO users (role_id, email, password_hash, full_name, status)
     VALUES (?, ?, ?, ?, 'ACTIVE')
     ON DUPLICATE KEY UPDATE
       role_id = VALUES(role_id),
       password_hash = VALUES(password_hash),
       full_name = VALUES(full_name),
       status = 'ACTIVE'`,
    [adminRole.id, email, passwordHash, fullName]
  );

  // 3. Tạo hoặc cập nhật danh mục cha & danh mục con
  for (const cat of PARENT_CATEGORIES) {
    await pool.query(
      `INSERT INTO categories (parent_id, name, slug, status)
       VALUES (NULL, ?, ?, 'ACTIVE')
       ON DUPLICATE KEY UPDATE name = VALUES(name), status = 'ACTIVE'`,
      [cat.name, cat.slug]
    );
  }

  const [parentRows] = await pool.query('SELECT id, slug FROM categories WHERE parent_id IS NULL');
  const parentMap = new Map(parentRows.map((r) => [r.slug, r.id]));

  for (const child of CHILD_CATEGORIES) {
    const parentId = parentMap.get(child.parentSlug) || null;
    await pool.query(
      `INSERT INTO categories (parent_id, name, slug, status)
       VALUES (?, ?, ?, 'ACTIVE')
       ON DUPLICATE KEY UPDATE parent_id = VALUES(parent_id), name = VALUES(name), status = 'ACTIVE'`,
      [parentId, child.name, child.slug]
    );
  }

  logger.info('Seeded admin account and categories', {
    adminEmail: email,
    parentCategories: PARENT_CATEGORIES.length,
    childCategories: CHILD_CATEGORIES.length,
  });

  console.log('\nĐã tạo/cập nhật xong tài khoản Admin và Danh mục:');
  console.log(`- Admin Email: ${email}`);
  console.log(`- Admin Password: ${password}`);
  console.log(`- Danh mục: ${PARENT_CATEGORIES.length} danh mục cha, ${CHILD_CATEGORIES.length} danh mục con.\n`);
}

seedAdminAndCategories()
  .catch((err) => {
    logger.error('Seed admin and categories failed', { error: err.message });
    process.exitCode = 1;
  })
  .finally(() => closePool());
