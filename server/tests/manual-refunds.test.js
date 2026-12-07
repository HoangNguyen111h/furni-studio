import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateReturnRefund } from '../src/modules/orders/orders.service.js';
import { createPendingRefund } from '../src/modules/payments/refunds.repository.js';
import { assertCanVerifyTransfer, assertBankDetailsUnchanged, completeVerifiedRefund, recordCompletedTransfer } from '../src/modules/payments/manualRefunds.service.js';
import crypto from 'node:crypto';

test('customer return fee applies to returned goods after discount and rounds to VND', () => {
  assert.deepEqual(calculateReturnRefund('10001', 500), { fee: 500n, net: 9501n });
  assert.deepEqual(calculateReturnRefund('999', 0), { fee: 0n, net: 999n });
  assert.throws(() => calculateReturnRefund('100', 10001), /Invalid return/);
});

test('refund creation never exceeds payment and rejects duplicate return', async () => {
  const conn = { async query(sql) {
    if (sql.includes('FROM payments')) return [[{ amount: '100000' }]];
    if (sql.includes('SUM(amount)')) return [[{ amount: '60000' }]];
    if (sql.includes('FROM refunds WHERE return_id')) return [[{ id: 4 }]];
    throw Error('Unexpected query');
  } };
  await assert.rejects(createPendingRefund(conn, { paymentId: 1, amount: '50000', reason: 'Return' }), /exceeds/);
  await assert.rejects(createPendingRefund(conn, { paymentId: 1, returnId: 2, amount: '20000', reason: 'Return' }), /already exists/);
});

test('previously recorded transfers can be completed without a second employee', () => {
  assert.throws(() => assertCanVerifyTransfer({ status: 'READY_TO_TRANSFER' }), /not been recorded/);
  assert.doesNotThrow(() => assertCanVerifyTransfer({ status: 'TRANSFER_RECORDED', transfer_recorded_by: 1 }));
});

test('recording a bank transfer completes refund and return in the same transaction', async () => {
  const calls = [];
  const conn = { async query(sql, params) {
    calls.push({ sql, params });
    return [{ affectedRows: 1 }];
  } };
  const refund = { id: 12, status: 'READY_TO_TRANSFER', bank_details_ciphertext: 'encrypted-bank-details', return_id: 15, payment_id: 21 };
  const fingerprint = crypto.createHash('sha256').update(refund.bank_details_ciphertext).digest('hex');
  const result = await recordCompletedTransfer(conn, { user: { id: 8 }, requestId: 'test-refund' }, refund, 'BANK-1234', fingerprint);
  assert.deepEqual(result, { id: '12', status: 'COMPLETED' });
  assert.ok(calls.some(({ sql, params }) => sql.includes("status = 'COMPLETED'") && sql.includes('refunded_at = NOW(3)') && params[0] === 'BANK-1234'));
  assert.ok(calls.some(({ sql }) => sql.includes("return_requests SET status = 'RESOLVED'")));
  assert.ok(calls.some(({ sql }) => sql.includes('INSERT INTO notifications')));
  assert.ok(calls.some(({ sql, params }) => sql.includes('INSERT INTO audit_logs') && params[1] === 'REFUND_TRANSFER_COMPLETED'));
  const count = calls.length;
  assert.deepEqual(await recordCompletedTransfer(conn, { user: { id: 8 } }, { ...refund, status: 'COMPLETED', external_ref: 'BANK-1234' }, 'BANK-1234', fingerprint),
    { id: '12', status: 'COMPLETED', alreadyRecorded: true });
  assert.equal(calls.length, count);
});

test('staff cannot record a transfer using bank details changed since viewing', () => {
  const original = 'encrypted-bank-details-v1';
  const fingerprint = crypto.createHash('sha256').update(original).digest('hex');
  assert.doesNotThrow(() => assertBankDetailsUnchanged(original, fingerprint));
  assert.throws(() => assertBankDetailsUnchanged('encrypted-bank-details-v2', fingerprint), (err) => err.statusCode === 409);
});

test('return refund carries saved bank details and is ready for staff transfer', async () => {
  let inserted;
  const conn = { async query(sql, params) {
    if (sql.includes('FROM payments')) return [[{ amount: '100000' }]];
    if (sql.includes('SUM(amount)')) return [[{ amount: '0' }]];
    if (sql.includes('FROM refunds WHERE return_id')) return [[]];
    if (sql.startsWith('INSERT INTO refunds')) { inserted = { sql, params }; return [{ insertId: 12 }]; }
    throw Error(`Unexpected query: ${sql}`);
  } };
  const bank = { ciphertext: 'encrypted', bankName: 'Bank', accountLast4: '6789', accountHolder: 'CUSTOMER' };
  assert.equal(await createPendingRefund(conn, { paymentId: 1, returnId: 2, amount: '95000', reason: 'Return', refundBank: bank }), '12');
  assert.match(inserted.sql, /bank_details_ciphertext/);
  assert.equal(inserted.params[6], 'READY_TO_TRANSFER');
  assert.equal(inserted.params[8], 'encrypted');
  assert.deepEqual(inserted.params.slice(-4), ['encrypted', 'Bank', '6789', 'CUSTOMER']);
});

test('verifying a return transfer completes its case and notifies the customer', async () => {
  const calls = [];
  const conn = { async query(sql, params) {
    calls.push({ sql, params });
    return [{ affectedRows: 1 }];
  } };
  const result = await completeVerifiedRefund(conn, { user: { id: 8 }, requestId: 'test-refund' },
    { id: 12, return_id: 15, payment_id: 21 }, 'BANK-1234');
  assert.deepEqual(result, { id: '12', status: 'COMPLETED' });
  assert.ok(calls.some(({ sql, params }) => sql.includes("return_requests SET status = 'RESOLVED'") && params[0] === 15));
  assert.ok(calls.some(({ sql, params }) => sql.includes('INSERT INTO notifications') && params[2] === 21));
  assert.ok(calls.some(({ sql, params }) => sql.includes('INSERT INTO audit_logs') && params[1] === 'RETURN_STATUS'));
});
