import assert from 'node:assert/strict';
import test from 'node:test';
import { createReturnSchema } from '../src/modules/orders/orders.schema.js';
import { returnFeeApplies } from '../src/modules/orders/orders.service.js';
import { parseImagePayload, saveWithImages } from '../src/modules/media/attachments.service.js';

const request = { orderId: '1', reason: '', items: [{ orderItemId: '2', quantity: 1 }],
  refundBank: { bankName: 'Bank', accountNumber: '123456789', accountHolder: 'TEST USER' } };

test('return categories preserve fault and customer fee rules independently', () => {
  for (const reasonCategory of ['DAMAGED', 'DEFECTIVE', 'NOT_AS_DESCRIBED']) {
    assert.equal(createReturnSchema.parse({ ...request, reasonCategory }).reasonCategory, reasonCategory);
    assert.equal(returnFeeApplies(reasonCategory), false);
  }
  for (const reasonCategory of ['CHANGED_MIND', 'OTHER']) {
    assert.equal(returnFeeApplies(reasonCategory), true);
  }
  assert.equal(createReturnSchema.safeParse({ ...request, reasonCategory: 'OTHER' }).success, false);
  assert.equal(createReturnSchema.safeParse({ ...request, reasonCategory: 'OTHER', reason: 'Không vừa vị trí đã chuẩn bị' }).success, true);
  assert.equal(createReturnSchema.safeParse({ ...request, reasonCategory: 'STORE_FAULT' }).success, false);
});

test('image upload rejects spoofed content before reaching Cloudinary or the database', async () => {
  const fake = { mimetype: 'image/jpeg', buffer: Buffer.from('not a JPEG image'), size: 16 };
  await assert.rejects(saveWithImages({
    files: [fake], ownerUserId: '1', purpose: 'RETURN_EVIDENCE', folder: 'test',
    persist: () => { throw new Error('Database must not be called'); },
  }), (err) => err.statusCode === 400);
});

test('malformed image submission is rejected as a client error', () => {
  assert.deepEqual(parseImagePayload({ payload: '{"rating":5}' }), { rating: 5 });
  assert.throws(() => parseImagePayload({ payload: '{broken' }), (err) => err.statusCode === 400);
});
