import test from 'node:test';
import assert from 'node:assert/strict';
import { sameDeliveryAddress } from '../src/modules/users/addressIdentity.js';

const saved = {
  recipient_name: 'Nguyễn Văn An',
  phone: '0901 234 567',
  street_address: '12 Nguyễn Trãi',
  ward: 'Phường Bến Thành',
  district: null,
  province: 'TP. Hồ Chí Minh',
};

const input = {
  recipientName: ' Nguyễn  Văn An ',
  phone: '+84 901-234-567',
  streetAddress: ' 12  Nguyễn Trãi ',
  ward: 'PHƯỜNG BẾN THÀNH',
  district: '',
  province: 'tp. hồ chí minh',
};

test('checkout reuses the same contact and delivery location despite formatting differences', () => {
  assert.equal(sameDeliveryAddress(saved, input), true);
});

test('checkout keeps separate recipients and different houses as separate delivery contacts', () => {
  assert.equal(sameDeliveryAddress(saved, { ...input, recipientName: 'Nguyễn Văn Bình' }), false);
  assert.equal(sameDeliveryAddress(saved, { ...input, phone: '0987654321' }), false);
  assert.equal(sameDeliveryAddress(saved, { ...input, streetAddress: '14 Nguyễn Trãi' }), false);
});
