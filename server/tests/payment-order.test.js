import test from 'node:test';
import assert from 'node:assert/strict';
import { createPaymentUrl, signature, signedFields, verifySignature, vnpDate } from '../src/modules/payments/vnpay.js';
import { processVnpayCallback } from '../src/modules/payments/payments.routes.js';
import { allocateLineDiscounts } from '../src/modules/orders/orders.service.js';
import { assertTransition, changeOrderStatus } from '../src/modules/orders/orders.service.js';
import { calculateDiscount, couponDiscount, shippingFee } from '../src/modules/cart/pricing.js';

test('VNPay signs sorted encoded fields, exact VND cents and GMT+7 expiry', () => {
  const config = { tmnCode: 'TEST123', hashSecret: 'sandbox-secret', returnUrl: 'https://shop.example/payment/return', payUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html' };
  const url = new URL(createPaymentUrl({ amount: '150000', txnRef: 'PAY123', ip: '127.0.0.1', now: new Date('2026-12-02T00:00:00Z'), expiresAt: '2026-12-02T00:15:00Z', config }));
  const fields = Object.fromEntries(url.searchParams);
  assert.equal(fields.vnp_Amount, '15000000');
  assert.equal(fields.vnp_CreateDate, '20261202070000');
  assert.equal(fields.vnp_ExpireDate, '20261202071500');
  assert.equal(signedFields({ vnp_OrderInfo: 'Thanh toan don hang', vnp_Amount: '100' }), 'vnp_Amount=100&vnp_OrderInfo=Thanh+toan+don+hang');
  assert.equal(fields.vnp_SecureHash, signature(fields, config.hashSecret));
  assert.equal(verifySignature(fields, config.hashSecret), true);
  assert.equal(verifySignature({ ...fields, vnp_Amount: '100' }, config.hashSecret), false);
  assert.equal(verifySignature({ ...fields, vnp_SecureHash: '' }, config.hashSecret), false);
  assert.equal(vnpDate(new Date('2026-12-02T00:00:00Z')), '20261202070000');
});

test('order states reject skipping dispatch, duplicate dispatch, and cancellation after dispatch', () => {
  assert.doesNotThrow(() => assertTransition('PREPARING', 'SHIPPING'));
  for (const [from, to] of [['PENDING_CONFIRMATION', 'SHIPPING'], ['SHIPPING', 'SHIPPING'], ['SHIPPING', 'CANCELLED'], ['COMPLETED', 'CANCELLED']]) {
    assert.throws(() => assertTransition(from, to), /Cannot transition/);
  }
});

test('voucher math uses integer VND, percentage cap, and never exceeds subtotal', () => {
  assert.equal(calculateDiscount({ discount_type: 'PERCENT', discount_value: '12.50', max_discount: null }, 999), 124);
  assert.equal(calculateDiscount({ discount_type: 'PERCENT', discount_value: '50.00', max_discount: '100' }, 1000), 100);
  assert.equal(calculateDiscount({ discount_type: 'FIXED', discount_value: '200000.00', max_discount: null }, 150000), 150000);
  assert.throws(() => calculateDiscount({ discount_type: 'FIXED', discount_value: '1.00', max_discount: null }, Number.MAX_SAFE_INTEGER + 1));
});

test('shipping voucher caps discount at shippingFee while checking min_order_value against subtotal', async () => {
  const db = {
    async query(sql) {
      if (sql.includes('FROM coupons')) {
        return [[{
          id: 9,
          code: 'FREESHIP',
          discount_type: 'FIXED',
          apply_to: 'SHIPPING',
          discount_value: '100000.00',
          max_discount: null,
          min_order_value: '500000',
          usage_limit: null,
          per_user_limit: 1,
        }]];
      }
      return [[{ total: 0, per_user: 0 }]];
    },
  };
  const result = await couponDiscount(db, 'FREESHIP', '1', 800000, false, 50000);
  assert.equal(result.applyTo, 'SHIPPING');
  assert.equal(result.discount, 50000);
});

test('dispatch decrements on-hand and reserved together and snapshots cost', async () => {
  const calls = [];
  const conn = { async query(sql, params) {
    calls.push({ sql, params });
    if (sql.startsWith('SELECT * FROM order_items')) return [[{ id: 21, variant_id: 7, quantity: 2 }]];
    if (sql.startsWith('SELECT * FROM inventories')) return [[{ on_hand: 5, reserved: 2, avg_unit_cost: '300000' }]];
    return [{ affectedRows: 1 }];
  } };
  await changeOrderStatus(conn, { id: 4, status: 'PREPARING' }, 'SHIPPING', 9, 'Packed');
  const stockUpdate = calls.find((call) => call.sql.startsWith('UPDATE inventories'));
  assert.deepEqual(stockUpdate.params, [2, 2, 7]);
  const movement = calls.find((call) => call.sql.startsWith('INSERT INTO inventory_movements'));
  assert.deepEqual(movement.params.slice(3, 8), ['SHIP', -2, -2, 3, 0]);
  assert.equal(movement.params.at(-1), 'order:4:ship:21');
});

test('failed delivery cannot restock before staff confirms physical receipt', async () => {
  await assert.rejects(
    changeOrderStatus({ query() { throw new Error('Must not touch DB'); } }, { id: 4, status: 'DELIVERY_FAILED' }, 'CANCELLED', 9, 'Lost package'),
    /Confirm physical receipt/
  );
});

test('shipping quote uses configured price and safe defaults', async () => {
  assert.equal(await shippingFee({ query: async () => [[{ value_json: '75000' }]] }, 'STANDARD'), 75000);
  assert.equal(await shippingFee({ query: async () => [[{ value_json: '-1' }]] }, 'EXPRESS'), 150000);
});

test('confirming receipt requires paid payment record and marks coupon used', async () => {
  await assert.rejects(
    changeOrderStatus(
      { async query() { return [[]]; } },
      { id: 10, status: 'DELIVERED' },
      'COMPLETED',
      3,
      'Customer confirmed receipt'
    ),
    /Confirm payment collection/
  );

  const calls = [];
  await changeOrderStatus(
    {
      async query(sql, params) {
        calls.push({ sql, params });
        if (sql.startsWith('SELECT id FROM payments')) return [[{ id: 8 }]];
        return [{ affectedRows: 1 }];
      },
    },
    { id: 10, status: 'DELIVERED' },
    'COMPLETED',
    3,
    'Customer confirmed receipt'
  );
  assert.ok(calls.some((c) => c.sql.includes('coupon_redemptions SET status = ?') && c.params[0] === 'USED'));
  assert.ok(calls.some((c) => c.sql.includes('UPDATE orders SET status = ?') && c.params[0] === 'COMPLETED'));
});

test('cancelling PENDING_PAYMENT online order does not touch inventories.reserved', async () => {
  const calls = [];
  await changeOrderStatus(
    {
      async query(sql, params) {
        calls.push({ sql, params });
        return [[], { affectedRows: 1 }];
      },
    },
    { id: 12, status: 'PENDING_PAYMENT' },
    'CANCELLED',
    3,
    'Payment gateway init failed'
  );
  assert.equal(calls.some((c) => c.sql.includes('inventories')), false);
  assert.ok(calls.some((c) => c.sql.includes('UPDATE orders SET status = ?') && c.params[0] === 'CANCELLED'));
});

test('processVnpayCallback rejects forged or invalid signatures before touching database', async () => {
  const res = await processVnpayCallback({
    vnp_TxnRef: 'PAY123',
    vnp_Amount: '1000000',
    vnp_ResponseCode: '00',
    vnp_TransactionStatus: '00',
    vnp_SecureHash: '0'.repeat(128),
  });
  assert.deepEqual(res, ['97', 'Invalid signature']);
});

test('allocateLineDiscounts handles zero-price items without division by zero', () => {
  const items = [
    { quantity: 1, variant: { selling_price: 0 } },
    { quantity: 2, variant: { selling_price: 0 } },
  ];
  assert.deepEqual(allocateLineDiscounts(items, 0, 0), [0, 0]);
  assert.deepEqual(
    allocateLineDiscounts(
      [
        { quantity: 1, variant: { selling_price: 100000 } },
        { quantity: 1, variant: { selling_price: 200000 } },
      ],
      300000,
      30000
    ),
    [10000, 20000]
  );
});
