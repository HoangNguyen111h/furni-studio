import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { getPool } from '../../config/db.js';
import { Errors } from '../../shared/errors.js';
import { withTransaction } from '../../shared/transaction.js';
import { productCreateSchema, variantCreateSchema } from './catalog.schema.js';
import * as repo from './catalog.repository.js';
import { logger } from '../../shared/logger.js';

export const IMPORT_COLUMNS = ['slug', 'name', 'description', 'categoryId', 'brandId', 'roomType', 'warrantyMonths', 'assemblyRequired', 'sku', 'colorId', 'materialId', 'lengthCm', 'widthCm', 'heightCm', 'sellingPrice', 'initialStock', 'unitCost', 'publish'];

const value = (cell) => {
  const raw = cell.value;
  if (raw && typeof raw === 'object') return String(raw.result ?? raw.text ?? '').trim();
  return String(raw ?? '').trim();
};
const reference = (x) => String(x || '').trim();

// IDs vary between databases. Text references use category slug or attribute name.
export function resolveImportReferences(groups, rows) {
  const index = (items, key) => new Map(items.map((item) => [String(item[key]).toLocaleLowerCase('vi'), String(item.id)]));
  const lookups = {
    categoryId: [index(rows.categories, 'slug'), index(rows.categories, 'id')],
    brandId: [index(rows.brands, 'name'), index(rows.brands, 'id')],
    colorId: [index(rows.colors, 'name'), index(rows.colors, 'id')],
    materialId: [index(rows.materials, 'name'), index(rows.materials, 'id')],
  };
  const issues = new Set();
  const labels = { categoryId: 'Danh mục', brandId: 'Nhãn hiệu', colorId: 'Màu', materialId: 'Chất liệu' };
  const resolve = (key, input) => {
    if (!input && key === 'brandId') return undefined;
    const value = reference(input);
    const id = lookups[key][0].get(value.toLocaleLowerCase('vi')) || lookups[key][1].get(value);
    if (!id) issues.add(`${labels[key]} không hợp lệ: ${value || '(trống)'}. Kiểm tra trang Hướng dẫn trong file mẫu tải từ hệ thống.`);
    return id;
  };
  const mapped = groups.map((group) => ({
    ...group,
    product: {
      ...group.product,
      categoryId: resolve('categoryId', group.product.categoryId),
      brandId: resolve('brandId', group.product.brandId),
    },
    variants: group.variants.map((variant) => ({
      ...variant,
      colorId: resolve('colorId', variant.colorId),
      materialId: resolve('materialId', variant.materialId),
    })),
  }));
  if (issues.size) throw Errors.badRequest('Dữ liệu tham chiếu chưa hợp lệ; chưa nhập sản phẩm nào.', [...issues]);
  return mapped;
}

// Some valid OpenXML writers prefix SpreadsheetML elements with x:; ExcelJS
// expects unprefixed element names. Only normalize files with that workbook root.
async function normalizePrefixedWorkbook(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const workbookEntry = zip.file('xl/workbook.xml');
  if (!workbookEntry) return null;
  const workbookXml = await workbookEntry.async('string');
  const spreadsheetNamespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  if (!/<x:workbook\b/.test(workbookXml) || !workbookXml.includes(`xmlns:x="${spreadsheetNamespace}"`)) return null;

  let totalXmlBytes = 0;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir || !/^xl\/.*\.xml$/.test(entry.name)) continue;
    const xml = await entry.async('string');
    totalXmlBytes += Buffer.byteLength(xml);
    if (totalXmlBytes > 20 * 1024 * 1024) throw new Error('Excel XML exceeds import limit');
    if (!xml.includes(`xmlns:x="${spreadsheetNamespace}"`)) continue;
    zip.file(entry.name, xml
      .replace(/(<\/?)x:([\w.-]+)/g, '$1$2')
      .replace(`xmlns:x="${spreadsheetNamespace}"`, `xmlns="${spreadsheetNamespace}"`));
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export function extractImportRows(sheet) {
  if (!sheet || sheet.rowCount < 2) throw Errors.badRequest('File Excel chưa có dữ liệu sản phẩm');
  const header = IMPORT_COLUMNS.map((_, index) => value(sheet.getRow(1).getCell(index + 1)));
  if (header.some((name, index) => name !== IMPORT_COLUMNS[index])) throw Errors.badRequest('Sai tiêu đề cột. Hãy tải và dùng file mẫu mới nhất.');
  const rows = [];
  for (let number = 2; number <= sheet.rowCount; number += 1) {
    const cells = sheet.getRow(number);
    const fields = Object.fromEntries(IMPORT_COLUMNS.map((name, index) => [name, value(cells.getCell(index + 1))]));
    if (Object.values(fields).some((entry) => entry !== '')) rows.push({ row: number, fields });
  }
  if (!rows.length) throw Errors.badRequest('File Excel chưa có dữ liệu sản phẩm');
  return rows;
}

export function parseImportRows(rows) {
  const groups = new Map();
  const skus = new Set();
  const issues = [];
  for (const { row: number, fields: raw } of rows) {
    const fields = Object.fromEntries(IMPORT_COLUMNS.map((name) => [name, String(raw[name] ?? '').trim()]));
    const product = productCreateSchema.safeParse({
      slug: fields.slug, name: fields.name, description: fields.description,
      categoryId: fields.categoryId, ...(fields.brandId ? { brandId: fields.brandId } : {}),
      roomType: fields.roomType, warrantyMonths: Number(fields.warrantyMonths),
      assemblyRequired: fields.assemblyRequired === 'TRUE',
    });
    const variant = variantCreateSchema.safeParse({
      sku: fields.sku, colorId: fields.colorId, materialId: fields.materialId,
      lengthCm: Number(fields.lengthCm), widthCm: Number(fields.widthCm), heightCm: Number(fields.heightCm),
      sellingPrice: Number(fields.sellingPrice),
    });
    const stock = Number(fields.initialStock);
    const cost = Number(fields.unitCost);
    const invalid = [...(product.success ? [] : product.error.issues.map((i) => i.path.join('.'))),
      ...(variant.success ? [] : variant.error.issues.map((i) => i.path.join('.')))];
    if (!reference(fields.categoryId) || !reference(fields.colorId) || !reference(fields.materialId)) invalid.push('Danh mục/màu/chất liệu');
    if (!fields.sku || !fields.sku.trim()) invalid.push('sku');
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) invalid.push('initialStock');
    if (stock > 0 && (!fields.unitCost || !Number.isInteger(cost) || cost < 0)) invalid.push('unitCost');
    if (!['TRUE', 'FALSE'].includes(fields.publish) || !['TRUE', 'FALSE'].includes(fields.assemblyRequired)) invalid.push('publish/assemblyRequired (TRUE hoặc FALSE)');
    if (skus.has(fields.sku)) invalid.push('SKU trùng trong file');
    if (groups.has(fields.slug)) {
      const previous = groups.get(fields.slug);
      if (previous.fields !== JSON.stringify({ ...product.data, publish: fields.publish })) invalid.push('thông tin sản phẩm không nhất quán giữa các SKU');
    }
    if (invalid.length) { issues.push({ row: number, fields: [...new Set(invalid)] }); continue; }
    skus.add(fields.sku);
    if (!groups.has(fields.slug)) groups.set(fields.slug, { product: product.data, fields: JSON.stringify({ ...product.data, publish: fields.publish }), publish: fields.publish === 'TRUE', variants: [] });
    groups.get(fields.slug).variants.push({ ...variant.data, stock, cost });
  }
  if (rows.length > 500) issues.push({ row: null, fields: ['Tối đa 500 dòng mỗi lần import'] });
  if (issues.length) throw Errors.badRequest('File có dữ liệu chưa hợp lệ; chưa có sản phẩm nào được tạo.', issues.slice(0, 50));
  if (!groups.size) throw Errors.badRequest('File Excel chưa có dữ liệu sản phẩm');
  if ([...groups.values()].some((group) => group.publish && !group.variants.some((variant) => variant.stock > 0))) {
    throw Errors.badRequest('Sản phẩm công bố cần ít nhất một SKU có tồn kho');
  }
  return [...groups.values()];
}

export async function readImportRows(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4 || buffer.subarray(0, 4).toString('hex') !== '504b0304') {
    throw Errors.badRequest('File tải lên không phải Excel .xlsx. Hãy tải lại file .xlsx gốc và thử lại.');
  }
  let book = new ExcelJS.Workbook();
  try {
    try { await book.xlsx.load(buffer); }
    catch (err) {
      if (!/reading 'sheets'|setting 'sheetNo'/.test(String(err?.message))) throw err;
      const normalized = await normalizePrefixedWorkbook(buffer);
      if (!normalized) throw err;
      book = new ExcelJS.Workbook();
      await book.xlsx.load(normalized);
    }
  } catch (err) {
    const cause = String(err?.message || err).replace(/[\x00-\x1f\x7f]+/g, ' ').slice(0, 200);
    logger.warn('Product Excel import parse failed', { cause, bytes: buffer.length });
    throw Errors.badRequest(`Không đọc được nội dung file Excel: ${cause}. Hãy gửi thông báo này cùng file để kiểm tra.`);
  }
  return extractImportRows(book.getWorksheet('San pham'));
}

export async function readImport(buffer) {
  return parseImportRows(await readImportRows(buffer));
}

export async function previewImport(source, db = getPool()) {
  const rows = Array.isArray(source) ? source : await readImportRows(source);
  if (rows.length > 1000) throw Errors.badRequest('File có quá 1000 dòng; vui lòng chia thành nhiều file nhỏ hơn.');
  const slugs = [...new Set(rows.map(({ fields }) => fields.slug).filter(Boolean))];
  const skus = [...new Set(rows.map(({ fields }) => fields.sku).filter(Boolean))];
  const [categories, brands, colors, materials, existingProducts, existingVariants] = await Promise.all([
    db.query("SELECT id, slug, name FROM categories WHERE status = 'ACTIVE'"),
    db.query("SELECT id, name FROM brands WHERE status = 'ACTIVE'"),
    db.query("SELECT id, name FROM colors WHERE status = 'ACTIVE'"),
    db.query("SELECT id, name FROM materials WHERE status = 'ACTIVE'"),
    slugs.length ? db.query('SELECT slug FROM products WHERE slug IN (?)', [slugs]) : Promise.resolve([[]]),
    skus.length ? db.query('SELECT sku FROM product_variants WHERE sku IN (?)', [skus]) : Promise.resolve([[]]),
  ]);
  const references = { categories: categories[0], brands: brands[0], colors: colors[0], materials: materials[0] };
  const issues = new Map();
  const add = (row, message) => issues.set(row, [...new Set([...(issues.get(row) || []), message])]);
  try { parseImportRows(rows); }
  catch (err) {
    if (Array.isArray(err.details)) {
      for (const issue of err.details) add(issue.row ?? null, issue.fields.join(', '));
    } else add(null, err.message);
  }
  const referenceOptions = {
    categoryId: { label: 'Danh mục', options: references.categories, nameKey: 'slug' },
    brandId: { label: 'Nhãn hiệu', options: references.brands, nameKey: 'name' },
    colorId: { label: 'Màu', options: references.colors, nameKey: 'name' },
    materialId: { label: 'Chất liệu', options: references.materials, nameKey: 'name' },
  };
  const existingSlugs = new Set(existingProducts[0].map((item) => item.slug));
  const existingSkus = new Set(existingVariants[0].map((item) => item.sku));
  for (const { row, fields } of rows) {
    for (const [key, { label, options, nameKey }] of Object.entries(referenceOptions)) {
      if (key === 'brandId' && !reference(fields[key])) continue;
      const input = reference(fields[key]).toLocaleLowerCase('vi');
      if (!options.some((option) => String(option.id) === input || String(option[nameKey]).toLocaleLowerCase('vi') === input)) {
        add(row, `${label} không hợp lệ: ${reference(fields[key]) || '(trống)'}`);
      }
    }
    if (existingSlugs.has(fields.slug)) add(row, `Slug đã tồn tại: ${fields.slug}`);
    if (existingSkus.has(fields.sku)) add(row, `SKU đã tồn tại: ${fields.sku}`);
  }
  return { rows, issues: [...issues].map(([row, fields]) => ({ row, fields })), references };
}

export async function importProducts(source, userId) {
  const groups = Array.isArray(source) ? parseImportRows(source) : await readImport(source);
  return withTransaction(async (conn) => {
    const [categories, colors, materials, brands, existingProducts, existingVariants] = await Promise.all([
      conn.query("SELECT id, slug, name FROM categories WHERE status = 'ACTIVE'"),
      conn.query("SELECT id, name FROM colors WHERE status = 'ACTIVE'"),
      conn.query("SELECT id, name FROM materials WHERE status = 'ACTIVE'"),
      conn.query("SELECT id, name FROM brands WHERE status = 'ACTIVE'"),
      conn.query('SELECT slug FROM products WHERE slug IN (?)', [groups.map((g) => g.product.slug)]),
      conn.query('SELECT sku FROM product_variants WHERE sku IN (?)', [groups.flatMap((g) => g.variants.map((v) => v.sku))]),
    ]);
    const resolved = resolveImportReferences(groups, { categories: categories[0], colors: colors[0], materials: materials[0], brands: brands[0] });
    const conflicts = new Set([...existingProducts[0].map((r) => r.slug), ...existingVariants[0].map((r) => r.sku)]);
    const issues = [];
    for (const group of resolved) {
      if (conflicts.has(group.product.slug)) issues.push(`Slug đã tồn tại: ${group.product.slug}`);
      for (const variant of group.variants) {
        if (conflicts.has(variant.sku)) issues.push(`SKU đã tồn tại: ${variant.sku}`);
      }
    }
    if (issues.length) throw Errors.badRequest('SKU/slug chưa hợp lệ; chưa nhập sản phẩm nào.', [...new Set(issues)].slice(0, 50));
    let variants = 0;
    for (const group of resolved) {
      const productId = await repo.insertProduct(conn, group.product);
      for (const variant of group.variants) {
        const variantId = await repo.insertVariant(conn, productId, variant);
        if (variant.stock > 0) {
          await conn.query('UPDATE inventories SET on_hand = ?, avg_unit_cost = ? WHERE variant_id = ?', [variant.stock, variant.cost, variantId]);
          await conn.query(`INSERT INTO inventory_movements (variant_id, actor_id, action, on_hand_delta, reserved_delta, on_hand_after, reserved_after, unit_cost, event_key, note)
            VALUES (?, ?, 'IMPORT', ?, 0, ?, 0, ?, ?, 'Excel import')`, [variantId, userId, variant.stock, variant.stock, variant.cost, `excel:initial:${variantId}`]);
        }
        variants += 1;
      }
      if (group.publish) await repo.updateProduct(conn, productId, { status: 'ACTIVE' });
    }
    return { products: resolved.length, variants };
  });
}

export async function createImportTemplate(meta) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('San pham');
  sheet.addRow(IMPORT_COLUMNS);
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.columns = IMPORT_COLUMNS.map((name) => ({ width: Math.max(name.length + 3, 17) }));
  sheet.autoFilter = `A1:R1`;
  const info = book.addWorksheet('Huong dan');
  info.addRow(['Mỗi dòng là một SKU. Nhiều dòng có cùng slug sẽ tạo các biến thể của một sản phẩm.']);
  info.addRow(['Lặp lại giống hệt thông tin sản phẩm và publish cho các SKU cùng slug.']);
  info.addRow(['Các cột tham chiếu nhận ID hoặc slug danh mục/tên nhãn hiệu, màu, chất liệu đang hoạt động. Nên dùng slug/tên để file dùng được trên nhiều cơ sở dữ liệu.']);
  info.addRow(['TRUE/FALSE cho assemblyRequired và publish; publish TRUE cần ít nhất một SKU có tồn kho.']);
  info.addRow(['initialStock = 0 nếu chưa nhập kho; nếu > 0, unitCost là giá vốn bắt buộc.']);
  info.addRow(['Ảnh sản phẩm được tải lên sau trong trang chỉnh sửa sản phẩm.']);
  info.addRow(['roomType thường dùng: LIVING_ROOM, DINING_ROOM, BEDROOM, HOME_OFFICE, DECOR, BALCONY, ENTRYWAY.']);
  for (const [label, rows] of Object.entries(meta)) {
    info.addRow([]); info.addRow([label, 'ID', 'Tên', 'Slug danh mục']);
    for (const row of rows) info.addRow(['', String(row.id), row.name, row.slug || '']);
  }
  info.getColumn(1).width = 85; info.getColumn(2).width = 15; info.getColumn(3).width = 42;
  return book.xlsx.writeBuffer();
}
