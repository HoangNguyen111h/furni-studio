import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { closePool, getPool } from '../src/config/db.js';
import { createBanner, listBanners, listCoupons } from '../src/modules/marketing/marketing.service.js';
import { listAdminOrders } from '../src/modules/orders/orders.service.js';
import { listAdminPayments } from '../src/modules/payments/payments.service.js';
import { listAdminReviews, listAdminSupport } from '../src/modules/support/support.service.js';
import { createAdminUser, createRole, listAdminUsers, updateAdminUser } from '../src/modules/users/users.service.js';
import { requireRoles } from '../src/middleware/permission.js';

const hasDb = Boolean(env.db.host && env.db.user);

describe('Admin List Filters, Order Summary & Banner Validation', { skip: !hasDb }, () => {
  const createdRoleIds = [];
  const createdUserIds = [];

  after(async () => {
    const pool = getPool();
    for (const uid of createdUserIds) {
      await pool.query('DELETE FROM audit_logs WHERE entity_type = ? AND entity_id = ?', ['user', uid]).catch(() => {});
      await pool.query('DELETE FROM users WHERE id = ?', [uid]).catch(() => {});
    }
    for (const id of createdRoleIds) {
      await pool.query('DELETE FROM audit_logs WHERE entity_type = ? AND entity_id = ?', ['role', id]).catch(() => {});
      await pool.query('DELETE FROM role_permissions WHERE role_id = ?', [id]).catch(() => {});
      await pool.query('DELETE FROM roles WHERE id = ?', [id]).catch(() => {});
    }
    await closePool();
  });

  it('rejects creating a banner without an image file or mediaId', async () => {
    await assert.rejects(createBanner({ title: 'Test Banner', sortOrder: 0 }, null, '1'), /Banner image or mediaId is required/);
  });

  it('creates a custom internal role, rejects duplicate or reserved codes, and allows it past STAFF gate', async () => {
    const [[actor]] = await getPool().query('SELECT id FROM users LIMIT 1');
    const code = `LEAD_${Date.now().toString().slice(-6)}`;
    const req = { user: { id: String(actor.id), role: 'ADMIN' }, requestId: 'test', ip: '127.0.0.1' };
    const created = await createRole(req, { code, name: 'Trưởng nhóm', permissionIds: [] });
    createdRoleIds.push(created.id);
    assert.equal(created.code, code);

    await assert.rejects(createRole(req, { code, name: 'Trùng mã', permissionIds: [] }), /tồn tại/);
    await assert.rejects(createRole(req, { code: 'ADMIN', name: 'Reserved', permissionIds: [] }), /reserved/);

    let gateErr = null;
    requireRoles('ADMIN', 'STAFF')({ user: { role: code, permissions: [] } }, null, (err) => { gateErr = err || null; });
    assert.equal(gateErr, null);
  });

  it('supports filters on admin users, payments, support, reviews, coupons, banners and returns order summary', async () => {
    const [users, customers, internals, payments, support, reviews, coupons, banners, orders] = await Promise.all([
      listAdminUsers({ q: 'nonexistent-query-xyz', status: 'ACTIVE', page: '1' }),
      listAdminUsers({ scope: 'customers', page: '1' }),
      listAdminUsers({ scope: 'internal', page: '1' }),
      listAdminPayments({ provider: 'vnpay', status: 'PAID', page: '1' }),
      listAdminSupport({ status: 'OPEN', q: 'nonexistent-query-xyz', page: '1' }),
      listAdminReviews({ status: 'PUBLISHED', rating: '5', page: '1' }),
      listCoupons({ q: 'NONEXISTENT', status: 'ACTIVE', page: '1' }),
      listBanners({ page: '1' }),
      listAdminOrders({ page: '1' }),
    ]);

    assert.equal(Array.isArray(users.rows), true);
    assert.equal(customers.rows.every((u) => u.role === 'CUSTOMER'), true);
    assert.equal(internals.rows.every((u) => u.role !== 'CUSTOMER'), true);
    assert.equal(Array.isArray(payments.rows), true);
    assert.equal(Array.isArray(support.rows), true);
    assert.equal(Array.isArray(reviews.rows), true);
    assert.equal(Array.isArray(coupons.rows), true);
    assert.equal(Array.isArray(banners.rows), true);
    assert.equal(typeof orders.meta.summary?.preparingOrShipping, 'number');
    assert.equal(typeof orders.meta.summary?.completed, 'number');
  });

  it('prevents locking or changing role of an ADMIN account and blocks assigning ADMIN role', async () => {
    const [[adminRow]] = await getPool().query("SELECT u.id, r.id AS role_id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'ADMIN' LIMIT 1");
    if (!adminRow) return;
    const req = { user: { id: '0', role: 'ADMIN' }, requestId: 'test', ip: '127.0.0.1' };
    await assert.rejects(updateAdminUser(req, String(adminRow.id), { status: 'LOCKED' }), /ADMIN/);
    await assert.rejects(updateAdminUser(req, String(adminRow.id), { roleId: String(adminRow.role_id) }), /ADMIN/);
  });

  it('creates an internal staff user directly and rejects ADMIN/CUSTOMER roles', async () => {
    const [[actor]] = await getPool().query('SELECT id FROM users LIMIT 1');
    const [[staffRole]] = await getPool().query("SELECT id FROM roles WHERE code NOT IN ('ADMIN', 'CUSTOMER') LIMIT 1");
    const [[adminRole]] = await getPool().query("SELECT id FROM roles WHERE code = 'ADMIN' LIMIT 1");
    const req = { user: { id: String(actor.id), role: 'ADMIN' }, requestId: 'test', ip: '127.0.0.1' };

    await assert.rejects(
      createAdminUser(req, { email: `bad-${Date.now()}@example.com`, password: 'Password123', fullName: 'Bad', roleId: String(adminRole.id) }),
      /nhân sự nội bộ/
    );

    const created = await createAdminUser(req, {
      email: `staff-${Date.now()}@example.com`,
      password: 'Password123',
      fullName: 'Nhân viên mới',
      roleId: String(staffRole.id),
    });
    createdUserIds.push(created.id);
    assert.equal(created.fullName, 'Nhân viên mới');
  });

  it('allows SUPPORT and WAREHOUSE staff to access /admin/support and /admin/returns without catalog.manage', async () => {
    const [[supportUser]] = await getPool().query(
      "SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'SUPPORT' AND u.status = 'ACTIVE' LIMIT 1"
    );
    const [[warehouseUser]] = await getPool().query(
      "SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'WAREHOUSE' AND u.status = 'ACTIVE' LIMIT 1"
    );
    const server = http.createServer(createApp());
    await new Promise((r) => server.listen(0, r));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
    try {
      if (supportUser) {
        const token = jwt.sign({ sub: String(supportUser.id) }, env.jwt.accessSecret, { expiresIn: '5m' });
        const res = await fetch(`${baseUrl}/admin/support?page=1&limit=20`, { headers: { Authorization: `Bearer ${token}` } });
        assert.equal(res.status, 200);
      }
      if (warehouseUser) {
        const token = jwt.sign({ sub: String(warehouseUser.id) }, env.jwt.accessSecret, { expiresIn: '5m' });
        const res = await fetch(`${baseUrl}/admin/returns?page=1`, { headers: { Authorization: `Bearer ${token}` } });
        assert.equal(res.status, 200);
      }
      const [[anyStaff]] = await getPool().query("SELECT id FROM users WHERE status = 'ACTIVE' LIMIT 1");
      if (anyStaff) {
        const adminRes = await fetch(`${baseUrl}/admin/returns?page=1`, {
          headers: { Authorization: `Bearer ${jwt.sign({ sub: String(anyStaff.id) }, env.jwt.accessSecret, { expiresIn: '5m' })}` },
        });
        assert.notEqual(adminRes.status, 500);
      }
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
