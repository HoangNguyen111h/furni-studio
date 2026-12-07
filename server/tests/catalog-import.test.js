import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import express from 'express';
import multer from 'multer';
import { IMPORT_COLUMNS, createImportTemplate, readImport, readImportRows, parseImportRows, previewImport, resolveImportReferences } from '../src/modules/catalog/catalog.import.js';

function row(sku = 'FS-001', stock = 2) {
  return ['ban-go', 'Bàn gỗ', 'Bàn gỗ tự nhiên', '1', '', 'DINING_ROOM', 12, 'FALSE', sku, '2', '3', 120, 70, 75, 3000000, stock, 1800000, 'TRUE'];
}

test('Excel template reads grouped variants, rejects invalid rows without importing any', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('San pham');
  sheet.addRow(IMPORT_COLUMNS);
  sheet.addRow(row());
  sheet.addRow(row('FS-002', 3));
  const parsed = await readImport(await workbook.xlsx.writeBuffer());
  assert.equal(parsed.length, 1);
  assert.deepEqual(parsed[0].variants.map((v) => v.sku), ['FS-001', 'FS-002']);
  assert.equal(parsed[0].variants[1].stock, 3);

  sheet.addRow(row('FS-002'));
  await assert.rejects(readImport(await workbook.xlsx.writeBuffer()), (err) => err.statusCode === 400 && err.details.some((issue) => issue.row === 4));
  await assert.rejects(readImport(Buffer.from('<html>Not an xlsx</html>')), (err) => err.statusCode === 400 && /không phải Excel/.test(err.message));
  const template = await createImportTemplate({ categories: [{ id: 1, name: 'Bàn' }], brands: [], colors: [], materials: [] });
  const reopened = new ExcelJS.Workbook();
  await reopened.xlsx.load(template);
  assert.deepEqual(reopened.getWorksheet('San pham').getRow(1).values.slice(1), IMPORT_COLUMNS);
  assert.equal(reopened.getWorksheet('Huong dan').getCell('B10').value, '1');
});

test('browser multipart upload preserves the sample workbook bytes for the import parser', async () => {
  const app = express();
  app.post('/upload', multer({ storage: multer.memoryStorage() }).single('file'), async (req, res) => {
    try { res.json({ count: (await readImport(req.file.buffer)).length }); }
    catch (err) { res.status(400).json({ error: err.message }); }
  });
  const server = app.listen(0);
  try {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('San pham');
    sheet.addRow(IMPORT_COLUMNS);
    sheet.addRow(row());
    const file = await book.xlsx.writeBuffer();
    const body = new FormData();
    body.append('file', new Blob([file], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'furni-import-20-san-pham.xlsx');
    const response = await fetch(`http://127.0.0.1:${server.address().port}/upload`, { method: 'POST', body });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { count: 1 });
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

test('imports SpreadsheetML workbooks whose XML elements use a namespace prefix', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('San pham');
  sheet.addRow(IMPORT_COLUMNS);
  sheet.addRow(row());
  const zip = await JSZip.loadAsync(await workbook.xlsx.writeBuffer());
  const namespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  for (const entry of Object.values(zip.files)) {
    if (entry.dir || !/^xl\/.*\.xml$/.test(entry.name)) continue;
    const xml = await entry.async('string');
    if (!xml.includes(`xmlns="${namespace}"`)) continue;
    zip.file(entry.name, xml
      .replace(/(<\/?)\b([A-Za-z][\w.-]*)/g, '$1x:$2')
      .replace(`xmlns="${namespace}"`, `xmlns:x="${namespace}"`));
  }
  const groups = await readImport(await zip.generateAsync({ type: 'nodebuffer' }));
  assert.equal(groups.length, 1);
  assert.equal(groups[0].variants[0].sku, 'FS-001');
});

test('preview preserves invalid rows for correction or removal before transactional import', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('San pham');
  sheet.addRow(IMPORT_COLUMNS);
  sheet.addRow(row('FS-001'));
  sheet.addRow(row('FS-001'));
  const draft = await readImportRows(await workbook.xlsx.writeBuffer());
  assert.equal(draft.length, 2);
  assert.equal(typeof draft[0].fields.sellingPrice, 'string');
  assert.throws(() => parseImportRows(draft), (err) => err.details?.some((issue) => issue.row === 3));
  const corrected = draft.map((entry) => entry.row === 3
    ? { ...entry, fields: { ...entry.fields, sku: 'FS-002' } } : entry);
  assert.equal(parseImportRows(corrected)[0].variants.length, 2);
  assert.equal(parseImportRows(corrected.slice(0, 1))[0].variants.length, 1);
});

test('preview reports invalid references and catalog conflicts by row, then accepts corrections', async () => {
  const fields = Object.fromEntries(IMPORT_COLUMNS.map((name, index) => [name, String(row()[index])]));
  fields.brandId = '22';
  const db = { async query(sql) {
    if (sql.includes('FROM categories')) return [[{ id: 1, slug: 'ban-tra', name: 'Bàn trà' }]];
    if (sql.includes('FROM brands')) return [[{ id: 4, name: 'FURNI STUDIO' }]];
    if (sql.includes('FROM colors')) return [[{ id: 2, name: 'Nâu' }]];
    if (sql.includes('FROM materials')) return [[{ id: 3, name: 'Gỗ' }]];
    if (sql.includes('FROM products')) return [[{ slug: 'ban-go' }]];
    if (sql.includes('FROM product_variants')) return [[]];
    throw Error('Unexpected preview query');
  } };
  const draft = [{ row: 2, fields }];
  const before = await previewImport(draft, db);
  assert.equal(before.rows.length, 1);
  assert.match(before.issues[0].fields.join(' '), /Nhãn hiệu không hợp lệ/);
  assert.match(before.issues[0].fields.join(' '), /Slug đã tồn tại/);

  const corrected = [{ row: 2, fields: { ...fields, slug: 'ban-go-moi', categoryId: 'ban-tra', brandId: 'FURNI STUDIO' } }];
  assert.deepEqual((await previewImport(corrected, db)).issues, []);
});

test('resolves portable catalog references and reports missing ones only once', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('San pham');
  sheet.addRow(IMPORT_COLUMNS);
  sheet.addRow(row());
  sheet.getCell('D2').value = 'ban-tra';
  sheet.getCell('E2').value = 'FURNI STUDIO';
  sheet.getCell('J2').value = 'Nâu óc chó';
  sheet.getCell('K2').value = 'Gỗ óc chó (Walnut)';
  const groups = await readImport(await workbook.xlsx.writeBuffer());
  const refs = {
    categories: [{ id: '103', slug: 'ban-tra' }],
    brands: [{ id: '45', name: 'FURNI STUDIO' }],
    colors: [{ id: '8', name: 'Nâu óc chó' }],
    materials: [{ id: '11', name: 'Gỗ óc chó (Walnut)' }],
  };
  const [group] = resolveImportReferences(groups, refs);
  assert.equal(group.product.categoryId, '103');
  assert.equal(group.product.brandId, '45');
  assert.equal(group.variants[0].colorId, '8');
  assert.equal(group.variants[0].materialId, '11');
  assert.throws(() => resolveImportReferences([...groups, ...groups], { ...refs, brands: [] }), (err) => err.details.length === 1);
});
