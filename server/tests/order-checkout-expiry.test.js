import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { closePool, getPool } from '../src/config/db.js';
import { register } from '../src/modules/auth/auth.service.js';
import { createAddress } from '../src/modules/users/users.service.js';
import {
  createAttribute,
  createCategory,
  createProduct,
  createVariant,
  updateCategory,
  updateProduct,
} from '../src/modules/catalog/catalog.service.js';
import { createCustomerOrder } from '../src/modules/orders/orders.service.js';
import { expireUnpaidOrders } from '../src/jobs/expiryCleanup.js';

const hasDb = Boolean(env.db.host && env.db.user);

describe('Checkout, Category Parent Clear, and Unpaid Expiry (Live TiDB)', { skip: !hasDb }, () => {
  let pool;
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const created = { orderIds: [], variantIds: [], productIds: [], categoryIds: [], colorIds: [], materialIds: [], userIds: [] };

  before(() => {
    pool = getPool();
  });

  after(async () => {
    if (!pool) return;
    for (const orderId of created.orderIds) {
      await pool.query('DELETE FROM notifications WHERE order_id = ?', [orderId]).catch(() => {});
      await pool.query('DELETE FROM order_status_history WHERE order_id = ?', [orderId]).catch(() => {});
      await pool.query('DELETE FROM inventory_movements WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)', [orderId]).catch(() => {});
      await pool.query('DELETE FROM order_items WHERE order_id = ?', [orderId]).catch(() => {});
      await pool.query('DELETE FROM orders WHERE id = ?', [orderId]).catch(() => {});
    }
    for (const variantId of created.variantIds) {
      await pool.query('DELETE FROM inventories WHERE variant_id = ?', [variantId]).catch(() => {});
      await pool.query('DELETE FROM product_variants WHERE id = ?', [variantId]).catch(() => {});
    }
    for (const productId of created.productIds) {
      await pool.query('DELETE FROM products WHERE id = ?', [productId]).catch(() => {});
    }
    for (const categoryId of [...created.categoryIds].reverse()) {
      await pool.query('DELETE FROM categories WHERE id = ?', [categoryId]).catch(() => {});
    }
    for (const colorId of created.colorIds) {
      await pool.query('DELETE FROM colors WHERE id = ?', [colorId]).catch(() => {});
    }
    for (const materialId of created.materialIds) {
      await pool.query('DELETE FROM materials WHERE id = ?', [materialId]).catch(() => {});
    }
    for (const userId of created.userIds) {
      await pool.query('DELETE FROM addresses WHERE user_id = ?', [userId]).catch(() => {});
      await pool.query('DELETE FROM refresh_tokens WHERE user_id = ?', [userId]).catch(() => {});
      await pool.query('DELETE FROM users WHERE id = ?', [userId]).catch(() => {});
    }
    await closePool();
  });

  it('clears parent_id when updateCategory receives parentId: null', async () => {
    const parent = await createCategory({ name: `Parent-${suffix}`, slug: `parent-${suffix}` });
    created.categoryIds.push(parent.id);
    const child = await createCategory({ parentId: parent.id, name: `Child-${suffix}`, slug: `child-${suffix}` });
    created.categoryIds.push(child.id);

    await updateCategory(child.id, { parentId: null });
    const [rows] = await pool.query('SELECT parent_id FROM categories WHERE id = ?', [child.id]);
    assert.equal(rows[0].parent_id, null);
  });

  it('creates COD order with stock reservation, replays idempotently, and expires unpaid online order', async () => {
    const auth = await register({
      email: `checkout-${suffix}@example.com`,
      password: 'Password123',
      fullName: 'Checkout Tester',
    });
    const userId = auth.user.id;
    created.userIds.push(userId);

    const addr = await createAddress(userId, {
      recipientName: 'Checkout Tester',
      phone: '0901234567',
      province: 'TP.HCM',
      district: 'Quan 3',
      ward: 'Phuong 6',
      streetAddress: '128 Nguyen Thi Minh Khai',
      isDefault: true,
    });

    const cat = await createCategory({ name: `Cat-${suffix}`, slug: `cat-${suffix}` });
    created.categoryIds.push(cat.id);
    const color = await createAttribute('colors', { name: `Color-${suffix}`, hexCode: '#112233' }, true);
    created.colorIds.push(color.id);
    const material = await createAttribute('materials', { name: `Material-${suffix}` }, false);
    created.materialIds.push(material.id);

    const product = await createProduct({
      categoryId: cat.id,
      name: `Prod-${suffix}`,
      slug: `prod-${suffix}`,
      description: 'Test sofa',
      roomType: 'LIVING_ROOM',
      warrantyMonths: 12,
      assemblyRequired: false,
    });
    created.productIds.push(product.id);

    const variant = await createVariant(product.id, {
      colorId: color.id,
      materialId: material.id,
      lengthCm: 100,
      widthCm: 80,
      heightCm: 75,
      sellingPrice: 1000000,
    });
    created.variantIds.push(variant.id);
    await updateProduct(product.id, { status: 'ACTIVE' });
    await pool.query('UPDATE inventories SET on_hand = 5, reserved = 0 WHERE variant_id = ?', [variant.id]);

    const body = {
      addressId: addr.id,
      paymentMethod: 'COD',
      shippingMethod: 'STANDARD',
      items: [{ variantId: variant.id, quantity: 2 }],
    };
    const key = `idem-${suffix}`;
    const order = await createCustomerOrder({ userId, body, idempotencyKey: key });
    created.orderIds.push(order.id);
    assert.equal(order.status, 'PENDING_CONFIRMATION');

    const replay = await createCustomerOrder({ userId, body, idempotencyKey: key });
    assert.equal(replay.id, order.id);
    assert.equal(replay.idempotentReplay, true);

    const [[invAfterCod]] = await pool.query('SELECT on_hand, reserved FROM inventories WHERE variant_id = ?', [variant.id]);
    assert.equal(Number(invAfterCod.on_hand), 5);
    assert.equal(Number(invAfterCod.reserved), 2);

    const [expiredInsert] = await pool.query(
      `INSERT INTO orders (user_id, code, status, payment_method, address_snapshot, shipping_method, subtotal, discount_total, shipping_fee, total, expires_at, idempotency_key, request_hash)
       VALUES (?, ?, 'PENDING_PAYMENT', 'ONLINE', '{}', 'STANDARD', 1000000, 0, 50000, 1050000, DATE_SUB(NOW(3), INTERVAL 5 MINUTE), ?, ?)`,
      [userId, `EXP-${suffix}`, `exp-key-${suffix}`, '0'.repeat(64)]
    );
    const expiredOrderId = String(expiredInsert.insertId);
    created.orderIds.push(expiredOrderId);

    await expireUnpaidOrders();

    const [[expiredRow]] = await pool.query('SELECT status FROM orders WHERE id = ?', [expiredOrderId]);
    assert.equal(expiredRow.status, 'CANCELLED');

    const [[invAfterExpire]] = await pool.query('SELECT on_hand, reserved FROM inventories WHERE variant_id = ?', [variant.id]);
    assert.equal(Number(invAfterExpire.reserved), 2);
  });
});
