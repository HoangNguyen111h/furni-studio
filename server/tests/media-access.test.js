import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessPrivateMedia } from '../src/modules/media/media.routes.js';

const returnEvidence = { owner_user_id: 10, purpose: 'RETURN_EVIDENCE' };
const reviewImage = { owner_user_id: 10, purpose: 'REVIEW_IMAGE' };

test('internal roles with return permissions can access return evidence photos', () => {
  assert.equal(canAccessPrivateMedia({ id: '20', role: 'SALES', permissions: ['returns.review'] }, returnEvidence), true);
  assert.equal(canAccessPrivateMedia({ id: '21', role: 'WAREHOUSE', permissions: ['returns.pickup', 'returns.receive'] }, returnEvidence), true);
  assert.equal(canAccessPrivateMedia({ id: '22', role: 'FINANCE', permissions: ['returns.view'] }, returnEvidence), true);
  assert.equal(canAccessPrivateMedia({ id: '23', role: 'STAFF', permissions: ['orders.manage'] }, returnEvidence), true);
  assert.equal(canAccessPrivateMedia({ id: '24', role: 'ADMIN', permissions: [] }, returnEvidence), true);
  assert.equal(canAccessPrivateMedia({ id: '10', role: 'CUSTOMER', permissions: [] }, returnEvidence), true);
});

test('unrelated users and roles without matching permissions are denied private media', () => {
  assert.equal(canAccessPrivateMedia({ id: '99', role: 'CUSTOMER', permissions: [] }, returnEvidence), false);
  assert.equal(canAccessPrivateMedia({ id: '25', role: 'MARKETING', permissions: ['marketing.manage'] }, returnEvidence), false);
  assert.equal(canAccessPrivateMedia({ id: '26', role: 'SUPPORT', permissions: ['support.manage'] }, returnEvidence), false);
  assert.equal(canAccessPrivateMedia({ id: '26', role: 'SUPPORT', permissions: ['support.manage'] }, reviewImage), true);
  assert.equal(canAccessPrivateMedia({ id: '20', role: 'SALES', permissions: ['returns.review'] }, reviewImage), false);
});
