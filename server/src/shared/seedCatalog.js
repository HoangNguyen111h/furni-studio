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

const OLD_CHILD_SLUGS = [
  'sofa-ghe-banh',
  'ban-tra-ban-goc',
  'ke-tivi-tu-trang-tri',
  'ban-an-go',
  'giuong-ngu',
  'den-san-den-ban',
];

const OLD_PARENT_SLUGS = ['phong-khach', 'phong-an', 'phong-ngu', 'phong-lam-viec'];

const BRANDS = ['FURNI STUDIO', 'Koto Craft', 'Mori Woodworks', 'Sora Living', 'Nordic Oak'];
const STYLES = ['Japandi', 'Bắc Âu (Scandinavian)', 'Tối giản (Minimalist)', 'Hiện đại (Modern)', 'Wabi-Sabi'];
const MATERIALS = [
  'Gỗ sồi trắng (White Oak)',
  'Gỗ tần bì (Ash)',
  'Gỗ óc chó (Walnut)',
  'Vải Linen tự nhiên',
  'Vải Bouclé',
  'Da bò thật',
  'Đá Travertine',
  'Mây đan tự nhiên',
];
const COLORS = [
  { name: 'Gỗ sồi tự nhiên', hex: '#C8A97E' },
  { name: 'Nâu óc chó', hex: '#5C4033' },
  { name: 'Trắng ngà', hex: '#F5F2EB' },
  { name: 'Be cát', hex: '#D8CFC2' },
  { name: 'Xám đá', hex: '#8C8F8A' },
  { name: 'Xanh rêu (Sage)', hex: '#53634F' },
  { name: 'Đen than', hex: '#252824' },
];

async function seedCatalog() {
  const pool = getPool();

  // Remove old child rows first, then old room-named parent categories
  await pool.query('DELETE FROM categories WHERE slug IN (?)', [OLD_CHILD_SLUGS]).catch(() => {});
  await pool.query('DELETE FROM categories WHERE slug IN (?)', [OLD_PARENT_SLUGS]).catch(() => {});

  for (const cat of PARENT_CATEGORIES) {
    await pool.query('INSERT IGNORE INTO categories (name, slug) VALUES (?, ?)', [cat.name, cat.slug]);
  }

  const [parentRows] = await pool.query('SELECT id, slug FROM categories WHERE parent_id IS NULL');
  const parentMap = new Map(parentRows.map((r) => [r.slug, r.id]));

  for (const child of CHILD_CATEGORIES) {
    const parentId = parentMap.get(child.parentSlug) || null;
    await pool.query(
      `INSERT INTO categories (parent_id, name, slug) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE parent_id = VALUES(parent_id), name = VALUES(name)`,
      [parentId, child.name, child.slug]
    );
  }

  for (const name of BRANDS) {
    await pool.query('INSERT IGNORE INTO brands (name) VALUES (?)', [name]);
  }
  for (const name of STYLES) {
    await pool.query('INSERT IGNORE INTO styles (name) VALUES (?)', [name]);
  }
  for (const name of MATERIALS) {
    await pool.query('INSERT IGNORE INTO materials (name) VALUES (?)', [name]);
  }
  for (const c of COLORS) {
    await pool.query('INSERT IGNORE INTO colors (name, hex_code) VALUES (?, ?)', [c.name, c.hex]);
  }

  logger.info('Seeded furniture categories & attributes', {
    parentCategories: PARENT_CATEGORIES.length,
    childCategories: CHILD_CATEGORIES.length,
    brands: BRANDS.length,
    styles: STYLES.length,
    materials: MATERIALS.length,
    colors: COLORS.length,
  });
}

seedCatalog()
  .then(async () => {
    await closePool();
    process.exit(0);
  })
  .catch(async (err) => {
    logger.error('Seed catalog failed', { error: err.message });
    await closePool();
    process.exit(1);
  });
