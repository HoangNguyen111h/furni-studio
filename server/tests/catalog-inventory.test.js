import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { closePool, getPool } from '../src/config/db.js';
import { parsePagination } from '../src/shared/response.js';
import { buildProductFilters } from '../src/modules/catalog/catalog.repository.js';
import { computeWeightedAvgCost } from '../src/modules/inventory/inventory.service.js';

function makeToken(role = 'ADMIN', permissions = [], userId = '1', expiresIn = '5m') {
  return jwt.sign({ sub: userId, role, permissions }, env.jwt.accessSecret || 'test-secret', {
    expiresIn,
  });
}

async function api(baseUrl, path, { method = 'GET', token, body, formData } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body: payload });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

describe('1. Pure Logic: Pagination, Filters, Weighted Avg Cost', () => {
  it('parsePagination clamps page <= 0 to 1 and limit > 100 to 100', () => {
    assert.deepEqual(parsePagination({ page: '-5', limit: '999' }), { page: 1, limit: 100, offset: 0 });
    assert.deepEqual(parsePagination({ page: '3', limit: '15' }), { page: 3, limit: 15, offset: 30 });
  });

  it('buildProductFilters blocks SQL injection in sort and ignores blank q', () => {
    const f = buildProductFilters({ q: '   ', sort: 'id DESC; DROP TABLE products;--' });
    assert.equal(f.where, "WHERE p.status = 'ACTIVE'");
    assert.deepEqual(f.params, []);
    assert.equal(f.orderBy, 'p.id DESC');
  });

  it('buildProductFilters combines categoryId, roomType, q, and valid sort', () => {
    const f = buildProductFilters({ categoryId: '5', roomType: 'BEDROOM', q: 'bed', sort: 'price_asc' });
    assert.equal(
      f.where,
      "WHERE p.status = 'ACTIVE' AND (p.category_id = ? OR p.category_id IN (SELECT id FROM categories WHERE parent_id = ?)) AND p.room_type = ? AND (p.name LIKE ? OR p.description LIKE ?)"
    );
    assert.deepEqual(f.params, ['5', '5', 'BEDROOM', '%bed%', '%bed%']);
    assert.equal(f.orderBy, 'min_price ASC, p.id DESC');
  });

  it('buildProductFilters allows admin status filter when includeAllStatuses=true', () => {
    const f = buildProductFilters({ status: 'HIDDEN' }, { includeAllStatuses: true });
    assert.equal(f.where, 'WHERE p.status = ?');
    assert.deepEqual(f.params, ['HIDDEN']);
  });

  it('buildProductFilters supports minPrice, maxPrice, and colorId', () => {
    const f = buildProductFilters({ minPrice: '5000000', maxPrice: '15000000', colorId: '3' });
    assert.match(f.where, /pv\.selling_price >= \?/);
    assert.match(f.where, /pv\.selling_price <= \?/);
    assert.match(f.where, /cv\.color_id = \?/);
    assert.deepEqual(f.params, ['3', 5000000, 15000000]);
  });

  it('computeWeightedAvgCost preserves cost when newOnHand <= 0 or non-IMPORT', () => {
    assert.equal(computeWeightedAvgCost({ oldOnHand: 0, oldAvgCost: 500000, delta: 0, unitCost: 900000, docType: 'IMPORT' }), 500000);
    assert.equal(computeWeightedAvgCost({ oldOnHand: 5, oldAvgCost: 1200000, delta: -2, unitCost: 0, docType: 'ADJUST' }), 1200000);
    assert.equal(computeWeightedAvgCost({ oldOnHand: 5, oldAvgCost: 1200000, delta: 2, unitCost: 999999, docType: 'RETURN' }), 1200000);
  });

  it('computeWeightedAvgCost rounds accurately and handles large VND amounts', () => {
    assert.equal(computeWeightedAvgCost({ oldOnHand: 1, oldAvgCost: 100, delta: 2, unitCost: 101, docType: 'IMPORT' }), 101);
    assert.equal(
      computeWeightedAvgCost({ oldOnHand: 50, oldAvgCost: 10000000, delta: 50, unitCost: 12000000, docType: 'IMPORT' }),
      11000000
    );
  });
});

describe('2. HTTP Security, RBAC & Input Validation (Worst-Case)', { skip: !env.db.host || !env.db.user }, () => {
  let server;
  let baseUrl;
  let pool;
  let adminToken;
  let customerToken;
  let staffOnlyInvToken;
  let staffOnlyCatToken;
  const createdUserIds = [];
  const createdRoleIds = [];

  before(async () => {
    pool = getPool();
    server = http.createServer(createApp());
    await new Promise((r) => server.listen(0, r));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

    const suffix = Date.now();
    const [[adminRole]] = await pool.query("SELECT id FROM roles WHERE code = 'ADMIN' LIMIT 1");
    const [[custRole]] = await pool.query("SELECT id FROM roles WHERE code = 'CUSTOMER' LIMIT 1");
    const [rInv] = await pool.query('INSERT INTO roles (code, name) VALUES (?, ?)', [`STAFF_INV_${suffix}`, 'Staff Inv']);
    const [rCat] = await pool.query('INSERT INTO roles (code, name) VALUES (?, ?)', [`STAFF_CAT_${suffix}`, 'Staff Cat']);
    createdRoleIds.push(rInv.insertId, rCat.insertId);

    const [[permInv]] = await pool.query("SELECT id FROM permissions WHERE code = 'inventory.manage' LIMIT 1");
    const [[permCat]] = await pool.query("SELECT id FROM permissions WHERE code = 'catalog.manage' LIMIT 1");
    await pool.query('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [rInv.insertId, permInv.id]);
    await pool.query('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [rCat.insertId, permCat.id]);

    const makeTestUser = async (roleId, tag) => {
      const [u] = await pool.query(
        'INSERT INTO users (role_id, email, password_hash, full_name) VALUES (?, ?, ?, ?)',
        [roleId, `rbac-${tag}-${suffix}@example.com`, 'hash', `RBAC ${tag}`]
      );
      createdUserIds.push(String(u.insertId));
      return String(u.insertId);
    };

    adminToken = makeToken('ADMIN', [], await makeTestUser(adminRole.id, 'adm'));
    customerToken = makeToken('CUSTOMER', [], await makeTestUser(custRole.id, 'cust'));
    staffOnlyInvToken = makeToken('STAFF', ['inventory.manage'], await makeTestUser(rInv.insertId, 'sinv'));
    staffOnlyCatToken = makeToken('STAFF', ['catalog.manage'], await makeTestUser(rCat.insertId, 'scat'));
  });

  after(async () => {
    if (createdUserIds.length) {
      await pool.query('DELETE FROM users WHERE id IN (?)', [createdUserIds]).catch(() => {});
    }
    if (createdRoleIds.length) {
      await pool.query('DELETE FROM role_permissions WHERE role_id IN (?)', [createdRoleIds]).catch(() => {});
      await pool.query('DELETE FROM roles WHERE id IN (?)', [createdRoleIds]).catch(() => {});
    }
    await new Promise((r) => server.close(r));
    await closePool();
  });

  it('returns 401 when Authorization header is missing', async () => {
    assert.equal((await api(baseUrl, '/admin/products')).status, 401);
    assert.equal((await api(baseUrl, '/admin/inventory')).status, 401);
  });

  it('returns 401 when JWT is tampered or expired', async () => {
    assert.equal((await api(baseUrl, '/admin/products', { token: 'bad.jwt.token' })).status, 401);
    const expired = makeToken('ADMIN', [], '1', '-10s');
    assert.equal((await api(baseUrl, '/admin/suppliers', { token: expired })).status, 401);
  });

  it('returns 403 for CUSTOMER role on admin catalog & inventory routes', async () => {
    assert.equal((await api(baseUrl, '/admin/products', { token: customerToken })).status, 403);
    assert.equal((await api(baseUrl, '/admin/inventory', { token: customerToken })).status, 403);
    assert.equal((await api(baseUrl, '/admin/suppliers', { token: customerToken })).status, 403);
  });

  it('returns 403 for STAFF missing catalog.manage or inventory.manage', async () => {
    assert.equal((await api(baseUrl, '/admin/products', { token: staffOnlyInvToken })).status, 403);
    assert.equal((await api(baseUrl, '/admin/inventory', { token: staffOnlyCatToken })).status, 403);
    assert.equal((await api(baseUrl, '/admin/suppliers', { token: staffOnlyCatToken })).status, 403);
  });

  const invalidCases = [
    ['POST', '/admin/categories', { name: '', slug: 'x' }, 'empty category name'],
    ['POST', '/admin/colors', { name: 'Bad', hexCode: '#123' }, 'short hex code'],
    ['POST', '/admin/colors', { name: 'Bad', hexCode: '#GGGGGG' }, 'non-hex characters'],
    ['POST', '/admin/products', { name: 'Missing fields' }, 'missing required product fields'],
    ['POST', '/admin/products/1/variants', { sku: 'S1', colorId: '1', materialId: '1', lengthCm: 0, widthCm: 50, heightCm: 50, sellingPrice: 1000 }, 'zero lengthCm'],
    ['POST', '/admin/products/1/variants', { sku: 'S1', colorId: '1', materialId: '1', lengthCm: 50, widthCm: 50, heightCm: 50, sellingPrice: -100 }, 'negative sellingPrice'],
    ['POST', '/admin/suppliers', { name: 'Sup', email: 'not-an-email' }, 'invalid supplier email'],
    ['POST', '/admin/inventory/stock-documents', { code: 'D1', type: 'IMPORT', items: [] }, 'empty items array'],
    ['POST', '/admin/inventory/stock-documents', { code: 'D2', type: 'IMPORT', items: [{ variantId: '1', quantityDelta: 0, unitCost: 100 }] }, 'quantityDelta = 0'],
    ['POST', '/admin/inventory/stock-documents', { code: 'D3', type: 'IMPORT', items: [{ variantId: '1', quantityDelta: 5, unitCost: -1 }] }, 'negative unitCost'],
    ['POST', '/admin/inventory/stock-documents', { code: 'D4', type: 'ADJUST', items: [{ variantId: '1', quantityDelta: -1, unitCost: 0 }] }, 'ADJUST without note'],
    ['POST', '/admin/inventory/stock-documents', { code: 'D5', type: 'ADJUST', note: '   ', items: [{ variantId: '1', quantityDelta: -1, unitCost: 0 }] }, 'ADJUST with whitespace note'],
  ];

  for (const [method, path, body, label] of invalidCases) {
    it(`returns 400 on ${method} ${path} (${label})`, async () => {
      const res = await api(baseUrl, path, { method, token: adminToken, body });
      assert.equal(res.status, 400);
      assert.equal(res.json.error.code, 'VALIDATION_ERROR');
    });
  }

  it('returns 400 when uploading missing image or spoofed JPEG magic bytes', async () => {
    const noFile = await api(baseUrl, '/admin/products/1/images', { method: 'POST', token: adminToken });
    assert.equal(noFile.status, 400);

    const form = new FormData();
    form.append('image', new Blob(['NOT_A_JPEG'], { type: 'image/jpeg' }), 'fake.jpg');
    const spoofed = await api(baseUrl, '/admin/products/1/images', { method: 'POST', token: adminToken, formData: form });
    assert.equal(spoofed.status, 400);
  });
});

describe('3. Live TiDB E2E: Catalog & Inventory (Worst-Case Conflicts -> Best-Case)', { skip: !env.db.host || !env.db.user }, () => {
  let server;
  let baseUrl;
  let pool;
  let adminToken;
  const suffix = Date.now();
  const created = {
    userId: null,
    categoryIds: [],
    brandId: null,
    styleId: null,
    colorId: null,
    materialId: null,
    productIds: [],
    variantIds: [],
    supplierId: null,
    docIds: [],
  };

  before(async () => {
    pool = getPool();
    server = http.createServer(createApp());
    await new Promise((r) => server.listen(0, r));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

    const [roles] = await pool.query("SELECT id FROM roles WHERE code = 'ADMIN' LIMIT 1");
    const [uRes] = await pool.query(
      'INSERT INTO users (role_id, email, password_hash, full_name) VALUES (?, ?, ?, ?)',
      [roles[0].id, `e2e-${suffix}@example.com`, 'hash', 'E2E Admin']
    );
    created.userId = String(uRes.insertId);
    adminToken = makeToken('ADMIN', [], created.userId);
  });

  after(async () => {
    if (created.docIds.length) {
      await pool.query('DELETE FROM inventory_movements WHERE document_id IN (?)', [created.docIds]).catch(() => {});
      await pool.query('DELETE FROM stock_document_items WHERE document_id IN (?)', [created.docIds]).catch(() => {});
      await pool.query('DELETE FROM stock_documents WHERE id IN (?)', [created.docIds]).catch(() => {});
    }
    if (created.variantIds.length) {
      await pool.query('DELETE FROM inventories WHERE variant_id IN (?)', [created.variantIds]).catch(() => {});
      await pool.query('DELETE FROM product_variants WHERE id IN (?)', [created.variantIds]).catch(() => {});
    }
    if (created.productIds.length) {
      await pool.query('DELETE FROM product_styles WHERE product_id IN (?)', [created.productIds]).catch(() => {});
      await pool.query('DELETE FROM products WHERE id IN (?)', [created.productIds]).catch(() => {});
    }
    if (created.supplierId) await pool.query('DELETE FROM suppliers WHERE id = ?', [created.supplierId]).catch(() => {});
    if (created.styleId) await pool.query('DELETE FROM styles WHERE id = ?', [created.styleId]).catch(() => {});
    if (created.brandId) await pool.query('DELETE FROM brands WHERE id = ?', [created.brandId]).catch(() => {});
    if (created.materialId) await pool.query('DELETE FROM materials WHERE id = ?', [created.materialId]).catch(() => {});
    if (created.colorId) await pool.query('DELETE FROM colors WHERE id = ?', [created.colorId]).catch(() => {});
    if (created.categoryIds.length) await pool.query('DELETE FROM categories WHERE id IN (?)', [created.categoryIds]).catch(() => {});
    if (created.userId) await pool.query('DELETE FROM users WHERE id = ?', [created.userId]).catch(() => {});
    await new Promise((r) => server.close(r));
    await closePool();
  });

  it('creates attributes (category, brand, style, color, material) and rejects duplicates with 409', async () => {
    const cat1 = await api(baseUrl, '/admin/categories', { method: 'POST', token: adminToken, body: { name: `Cat ${suffix}`, slug: `cat-${suffix}` } });
    assert.equal(cat1.status, 201);
    created.categoryIds.push(cat1.json.data.id);

    const dupCat = await api(baseUrl, '/admin/categories', { method: 'POST', token: adminToken, body: { name: `Cat2 ${suffix}`, slug: `cat-${suffix}` } });
    assert.equal(dupCat.status, 409);

    const catHidden = await api(baseUrl, '/admin/categories', { method: 'POST', token: adminToken, body: { name: `HiddenCat ${suffix}`, slug: `hid-${suffix}` } });
    created.categoryIds.push(catHidden.json.data.id);
    await api(baseUrl, `/admin/categories/${catHidden.json.data.id}`, { method: 'PATCH', token: adminToken, body: { status: 'HIDDEN' } });

    const pubCats = await api(baseUrl, '/categories');
    assert.equal(pubCats.status, 200);
    assert.ok(!pubCats.json.data.some((c) => c.id === catHidden.json.data.id));

    created.brandId = (await api(baseUrl, '/admin/brands', { method: 'POST', token: adminToken, body: { name: `Brand ${suffix}` } })).json.data.id;
    created.styleId = (await api(baseUrl, '/admin/styles', { method: 'POST', token: adminToken, body: { name: `Style ${suffix}` } })).json.data.id;
    created.colorId = (await api(baseUrl, '/admin/colors', { method: 'POST', token: adminToken, body: { name: `Color ${suffix}`, hexCode: '#334455' } })).json.data.id;
    created.materialId = (await api(baseUrl, '/admin/materials', { method: 'POST', token: adminToken, body: { name: `Mat ${suffix}` } })).json.data.id;

    // Self-parent category guard -> 400
    const selfParent = await api(baseUrl, `/admin/categories/${cat1.json.data.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { parentId: cat1.json.data.id },
    });
    assert.equal(selfParent.status, 400);

    // Public attribute endpoints -> 200
    for (const p of ['/brands', '/styles', '/colors', '/materials']) {
      assert.equal((await api(baseUrl, p)).status, 200);
    }
  });

  it('returns 404 when patching non-existent category, brand, product, variant, supplier, image, or stock document', async () => {
    assert.equal((await api(baseUrl, '/admin/categories/999999999', { method: 'PATCH', token: adminToken, body: { name: 'X' } })).status, 404);
    assert.equal((await api(baseUrl, '/admin/brands/999999999', { method: 'PATCH', token: adminToken, body: { name: 'X' } })).status, 404);
    assert.equal((await api(baseUrl, '/admin/products/999999999', { method: 'PATCH', token: adminToken, body: { name: 'X' } })).status, 404);
    assert.equal((await api(baseUrl, '/admin/variants/999999999', { method: 'PATCH', token: adminToken, body: { sellingPrice: 100 } })).status, 404);
    assert.equal((await api(baseUrl, '/admin/suppliers/999999999', { method: 'PATCH', token: adminToken, body: { name: 'X' } })).status, 404);
    assert.equal((await api(baseUrl, '/admin/images/999999999', { method: 'DELETE', token: adminToken })).status, 404);
    assert.equal((await api(baseUrl, '/admin/inventory/stock-documents/999999999', { token: adminToken })).status, 404);
    assert.equal((await api(baseUrl, '/admin/inventory/stock-documents/999999999/post', { method: 'POST', token: adminToken })).status, 404);
  });

  it('enforces product publish rules (no publish without active variant) and hides DRAFT/HIDDEN from public', async () => {
    const p1 = await api(baseUrl, '/admin/products', {
      method: 'POST',
      token: adminToken,
      body: {
        categoryId: created.categoryIds[0],
        brandId: created.brandId,
        name: `Sofa E2E ${suffix}`,
        slug: `sofa-e2e-${suffix}`,
        description: 'Nordic sofa',
        roomType: 'LIVING_ROOM',
        styleIds: [created.styleId],
      },
    });
    assert.equal(p1.status, 201);
    const productId = p1.json.data.id;
    created.productIds.push(productId);

    // Duplicate slug -> 409
    const dupProd = await api(baseUrl, '/admin/products', {
      method: 'POST',
      token: adminToken,
      body: {
        categoryId: created.categoryIds[0],
        name: 'Dup',
        slug: `sofa-e2e-${suffix}`,
        description: 'Dup',
        roomType: 'LIVING_ROOM',
      },
    });
    assert.equal(dupProd.status, 409);

    // Public GET DRAFT -> 404; Admin GET DRAFT -> 200 with variants/images/styleIds
    assert.equal((await api(baseUrl, `/products/${productId}`)).status, 404);
    const adminDraft = await api(baseUrl, `/admin/products/${productId}`, { token: adminToken });
    assert.equal(adminDraft.status, 200);
    assert.deepEqual(adminDraft.json.data.styleIds, [created.styleId]);

    // Publish with 0 variants -> 409
    assert.equal((await api(baseUrl, `/admin/products/${productId}`, { method: 'PATCH', token: adminToken, body: { status: 'ACTIVE' } })).status, 409);

    // Add variant, then hide it -> publish still 409 because 0 ACTIVE variants
    const v1 = await api(baseUrl, `/admin/products/${productId}/variants`, {
      method: 'POST',
      token: adminToken,
      body: { sku: `SKU-E2E-${suffix}`, colorId: created.colorId, materialId: created.materialId, lengthCm: 200, widthCm: 90, heightCm: 80, sellingPrice: 5000000 },
    });
    assert.equal(v1.status, 201);
    const variantId = v1.json.data.id;
    created.variantIds.push(variantId);

    // Duplicate SKU -> 409
    const dupSku = await api(baseUrl, `/admin/products/${productId}/variants`, {
      method: 'POST',
      token: adminToken,
      body: { sku: `SKU-E2E-${suffix}`, colorId: created.colorId, materialId: created.materialId, lengthCm: 200, widthCm: 90, heightCm: 80, sellingPrice: 5000000 },
    });
    assert.equal(dupSku.status, 409);

    await api(baseUrl, `/admin/variants/${variantId}`, { method: 'PATCH', token: adminToken, body: { status: 'HIDDEN' } });
    assert.equal((await api(baseUrl, `/admin/products/${productId}`, { method: 'PATCH', token: adminToken, body: { status: 'ACTIVE' } })).status, 409);

    // Re-activate variant -> publish succeeds -> visible publicly
    await api(baseUrl, `/admin/variants/${variantId}`, { method: 'PATCH', token: adminToken, body: { status: 'ACTIVE', sellingPrice: 5500000 } });
    assert.equal((await api(baseUrl, `/admin/products/${productId}`, { method: 'PATCH', token: adminToken, body: { status: 'ACTIVE' } })).status, 200);

    const pubDetail = await api(baseUrl, `/products/${productId}`);
    assert.equal(pubDetail.status, 200);
    assert.equal(Number(pubDetail.json.data.variants[0].selling_price), 5500000);
  });

  it('rejects image upload when variantId belongs to a different product', async () => {
    const p2 = await api(baseUrl, '/admin/products', {
      method: 'POST',
      token: adminToken,
      body: { categoryId: created.categoryIds[0], name: `Other ${suffix}`, slug: `other-${suffix}`, description: 'Other', roomType: 'BEDROOM' },
    });
    created.productIds.push(p2.json.data.id);

    const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7]);
    const form = new FormData();
    form.append('image', new Blob([jpegHeader], { type: 'image/jpeg' }), 'ok.jpg');
    form.append('variantId', created.variantIds[0]); // belongs to product 1, not p2
    const res = await api(baseUrl, `/admin/products/${p2.json.data.id}/images`, { method: 'POST', token: adminToken, formData: form });
    assert.equal(res.status, 400);
  });

  it('handles full inventory lifecycle: IMPORT weighted avg, ADJUST reserved guard, RETURN, and concurrent double-post', async () => {
    created.supplierId = (await api(baseUrl, '/admin/suppliers', { method: 'POST', token: adminToken, body: { name: `Sup ${suffix}` } })).json.data.id;
    const variantId = created.variantIds[0];

    // 1. IMPORT +10 @ 1,000,000
    const imp1 = await api(baseUrl, '/admin/inventory/stock-documents', {
      method: 'POST',
      token: adminToken,
      body: { code: `IMP1-${suffix}`, type: 'IMPORT', supplierId: created.supplierId, items: [{ variantId, quantityDelta: 10, unitCost: 1000000 }] },
    });
    created.docIds.push(imp1.json.data.id);

    // Concurrent double-post race: only 1 succeeds (200), other fails (409)
    const [r1, r2] = await Promise.all([
      api(baseUrl, `/admin/inventory/stock-documents/${imp1.json.data.id}/post`, { method: 'POST', token: adminToken }),
      api(baseUrl, `/admin/inventory/stock-documents/${imp1.json.data.id}/post`, { method: 'POST', token: adminToken }),
    ]);
    assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);

    // 2. Second IMPORT +10 @ 2,000,000 -> avg_unit_cost becomes 1,500,000
    const imp2 = await api(baseUrl, '/admin/inventory/stock-documents', {
      method: 'POST',
      token: adminToken,
      body: { code: `IMP2-${suffix}`, type: 'IMPORT', supplierId: created.supplierId, items: [{ variantId, quantityDelta: 10, unitCost: 2000000 }] },
    });
    created.docIds.push(imp2.json.data.id);
    assert.equal((await api(baseUrl, `/admin/inventory/stock-documents/${imp2.json.data.id}/post`, { method: 'POST', token: adminToken })).status, 200);

    // 3. Simulate reserved = 15, then try ADJUST -6 (would leave 14 < 15 reserved) -> 409 CONFLICT
    await pool.query('UPDATE inventories SET reserved = 15 WHERE variant_id = ?', [variantId]);
    const badAdj = await api(baseUrl, '/admin/inventory/stock-documents', {
      method: 'POST',
      token: adminToken,
      body: { code: `ADJ-RES-${suffix}`, type: 'ADJUST', note: 'Damaged items', items: [{ variantId, quantityDelta: -6, unitCost: 0 }] },
    });
    created.docIds.push(badAdj.json.data.id);
    assert.equal((await api(baseUrl, `/admin/inventory/stock-documents/${badAdj.json.data.id}/post`, { method: 'POST', token: adminToken })).status, 409);

    // 4. Valid ADJUST -5 (leaves 15 == reserved) -> 200, avg_unit_cost stays 1,500,000
    const okAdj = await api(baseUrl, '/admin/inventory/stock-documents', {
      method: 'POST',
      token: adminToken,
      body: { code: `ADJ-OK-${suffix}`, type: 'ADJUST', note: 'Damaged items', items: [{ variantId, quantityDelta: -5, unitCost: 0 }] },
    });
    created.docIds.push(okAdj.json.data.id);
    assert.equal((await api(baseUrl, `/admin/inventory/stock-documents/${okAdj.json.data.id}/post`, { method: 'POST', token: adminToken })).status, 200);

    // 5. Check lowStock=true filter (available_qty = 0 <= threshold 5) & movements
    const lowStockRes = await api(baseUrl, '/admin/inventory?lowStock=true', { token: adminToken });
    assert.equal(lowStockRes.status, 200);
    const invItem = lowStockRes.json.data.find((i) => String(i.variant_id) === variantId);
    assert.ok(invItem);
    assert.equal(Number(invItem.on_hand), 15);
    assert.equal(Number(invItem.avg_unit_cost), 1500000);
    assert.equal(Number(invItem.total_value), 22500000);

    // 6. RETURN +2 -> on_hand becomes 17, avg_unit_cost stays 1,500,000
    const retDoc = await api(baseUrl, '/admin/inventory/stock-documents', {
      method: 'POST',
      token: adminToken,
      body: { code: `RET-${suffix}`, type: 'RETURN', items: [{ variantId, quantityDelta: 2, unitCost: 0 }] },
    });
    created.docIds.push(retDoc.json.data.id);
    assert.equal((await api(baseUrl, `/admin/inventory/stock-documents/${retDoc.json.data.id}/post`, { method: 'POST', token: adminToken })).status, 200);

    const detail = await api(baseUrl, `/admin/inventory/stock-documents/${retDoc.json.data.id}`, { token: adminToken });
    assert.equal(detail.status, 200);
    assert.equal(detail.json.data.status, 'POSTED');
    assert.equal(detail.json.data.items.length, 1);

    const movs = await api(baseUrl, `/admin/inventory/movements?variantId=${variantId}`, { token: adminToken });
    assert.equal(movs.status, 200);
    assert.equal(movs.json.data.length, 4); // 2 IMPORT + 1 ADJUST + 1 RETURN
  });

  it(
    'uploads a real PNG image to Cloudinary and deletes it cleanly',
    { skip: !env.cloudinary.cloudName || !env.cloudinary.apiKey || !env.cloudinary.apiSecret },
    async () => {
      // Valid 1x1 transparent PNG
      const png1x1 = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64'
      );
      const form = new FormData();
      form.append('image', new Blob([png1x1], { type: 'image/png' }), 'test-1x1.png');
      form.append('variantId', created.variantIds[0]);
      form.append('isPrimary', 'true');

      const upRes = await api(baseUrl, `/admin/products/${created.productIds[0]}/images`, {
        method: 'POST',
        token: adminToken,
        formData: form,
      });
      assert.equal(upRes.status, 201);
      assert.ok(upRes.json.data.id);
      assert.ok(upRes.json.data.publicId);

      const pubDetail = await api(baseUrl, `/products/${created.productIds[0]}`);
      assert.equal(pubDetail.status, 200);
      assert.equal(pubDetail.json.data.images.length, 1);

      const delRes = await api(baseUrl, `/admin/images/${upRes.json.data.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(delRes.status, 200);

      // Cleanup media_assets row created during test
      await pool.query('DELETE FROM media_assets WHERE public_id = ?', [upRes.json.data.publicId]).catch(() => {});
    }
  );
});
