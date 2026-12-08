import { useCallback, useEffect, useState } from 'react';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest } from '../../../services/api.js';
import { getRoleLabel } from '../../../services/labels.js';
import { OrderDialog } from '../../orders/components/OrderDialog.jsx';
import { AdminFilterBar, AdminPageHeader, EmptyState, StatusBadge } from '../components/AdminUi.jsx';
import { AdminPagination } from '../components/AdminPagination.jsx';

const PERMISSION_LABELS = {
  'catalog.manage': 'Quản lý sản phẩm và danh mục',
  'inventory.manage': 'Quản lý kho và nhập xuất',
  'orders.manage': 'Xử lý đơn hàng',
  'returns.manage': 'Toàn quyền xử lý trả hàng',
  'returns.view': 'Xem hồ sơ trả hàng',
  'returns.review': 'Duyệt yêu cầu trả hàng',
  'returns.pickup': 'Điều phối lấy hàng hoàn',
  'returns.receive': 'Kiểm nhận hàng hoàn',
  'payments.manage': 'Quản lý thanh toán và hoàn tiền',
  'marketing.manage': 'Quản lý voucher và tiếp thị',
  'support.manage': 'Hỗ trợ khách và kiểm duyệt đánh giá',
  'reports.view': 'Xem báo cáo kinh doanh',
  'users.manage': 'Quản trị người dùng và vai trò',
  'settings.manage': 'Cấu hình hệ thống',
  'ai.manage': 'Quản trị AI',
};

// Các quyền hệ thống nhạy cảm không cho phép gán qua giao diện vai trò nhân sự.
const RESERVED_CODES = new Set(['users.manage', 'settings.manage', 'ai.manage']);

/**
 * Chuẩn hóa tên vai trò tiếng Việt thành mã vai trò viết hoa không dấu.
 * @param {string} name Tên vai trò nhập từ biểu mẫu.
 * @returns {string}
 */
function toRoleCode(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

/**
 * Trang phân quyền nội bộ: tạo vai trò, gán quyền theo phân hệ
 * và quản lý danh sách tài khoản nhân sự.
 */
export function RolesPage() {
  const notify = useNotification();
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [selected, setSelected] = useState('');
  const [granted, setGranted] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [newRole, setNewRole] = useState({ name: '', code: '', permissionIds: [] });

  const [staffUsers, setStaffUsers] = useState([]);
  const [staffPage, setStaffPage] = useState(1);
  const [staffTotal, setStaffTotal] = useState(0);
  const [staffSearchInput, setStaffSearchInput] = useState('');
  const [staffQ, setStaffQ] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState('');
  const [staffStatusFilter, setStaffStatusFilter] = useState('');
  const [staffLoading, setStaffLoading] = useState(true);
  const [staffBusyId, setStaffBusyId] = useState('');

  const [promoteOpen, setPromoteOpen] = useState(false);
  const [addMode, setAddMode] = useState('create');
  const [newStaff, setNewStaff] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [customerQuery, setCustomerQuery] = useState('');
  const [customerResults, setCustomerResults] = useState([]);
  const [promoteRoleId, setPromoteRoleId] = useState('');
  const [promoteBusy, setPromoteBusy] = useState(false);

  const loadRolesMeta = useCallback(async () => {
    const [r, p] = await Promise.all([apiRequest('/admin/roles'), apiRequest('/admin/roles/permissions')]);
    setRoles(r.data || []);
    setPermissions((p.data || []).filter((item) => !RESERVED_CODES.has(item.code)));
  }, []);

  useEffect(() => {
    loadRolesMeta().catch((err) => setError(err.message));
  }, [loadRolesMeta]);

  useEffect(() => {
    // Debounce ô tìm kiếm nhân sự trước khi truy vấn lại danh sách.
    const timer = setTimeout(() => {
      setStaffPage(1);
      setStaffQ(staffSearchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [staffSearchInput]);

  const loadStaffUsers = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setStaffLoading(true);
    try {
      const params = new URLSearchParams({ page: String(staffPage), limit: '20', scope: 'internal' });
      if (staffQ) params.set('q', staffQ);
      if (staffRoleFilter) params.set('role', staffRoleFilter);
      if (staffStatusFilter) params.set('status', staffStatusFilter);
      const res = await apiRequest(`/admin/users?${params.toString()}`);
      setStaffUsers(res.data || []);
      setStaffTotal(res.meta?.total ?? 0);
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setStaffLoading(false);
    }
  }, [staffPage, staffQ, staffRoleFilter, staffStatusFilter]);

  useEffect(() => {
    loadStaffUsers();
  }, [loadStaffUsers]);

  const selectRole = useCallback(async (id) => {
    setSelected(id);
    setGranted([]);
    setError('');
    if (!id) return;
    try {
      const res = await apiRequest(`/admin/roles/${id}/permissions`);
      setGranted(res.data.filter((p) => !RESERVED_CODES.has(p.code)).map((p) => String(p.id)));
    } catch (err) {
      setError(err.message);
    }
  }, []);

  async function savePermissions() {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/admin/roles/${selected}/permissions`, { method: 'PUT', body: { permissionIds: granted } });
      notify?.success('Đã lưu quyền cho vai trò này');
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRole(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const created = await apiRequest('/admin/roles', {
        method: 'POST',
        body: {
          name: newRole.name.trim(),
          code: (newRole.code || toRoleCode(newRole.name)).trim().toUpperCase(),
          permissionIds: newRole.permissionIds,
        },
      });
      notify?.success(`Đã tạo vai trò "${created.data.name}" (${created.data.code})`);
      setNewRole({ name: '', code: '', permissionIds: [] });
      setShowCreate(false);
      await loadRolesMeta();
      await selectRole(created.data.id);
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateStaffUser(user, body, successText) {
    setStaffBusyId(String(user.id));
    setError('');
    try {
      await apiRequest(`/admin/users/${user.id}`, { method: 'PATCH', body });
      notify?.success(successText);
      await loadStaffUsers({ silent: true });
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setStaffBusyId('');
    }
  }

  const staffRoles = roles.filter((r) => r.code !== 'ADMIN' && r.code !== 'CUSTOMER');
  const assignableRoles = roles.filter((r) => r.code !== 'ADMIN');
  const internalRoles = roles.filter((r) => r.code !== 'CUSTOMER');

  async function openPromoteModal() {
    setPromoteOpen(true);
    setAddMode('create');
    setNewStaff({ fullName: '', email: '', phone: '', password: '' });
    setCustomerQuery('');
    setPromoteRoleId(staffRoles[0]?.id ? String(staffRoles[0].id) : '');
    try {
      const res = await apiRequest('/admin/users?scope=customers&limit=10');
      setCustomerResults(res.data || []);
    } catch (err) {
      notify?.error(err.message);
    }
  }

  async function handleCreateStaffUser(e) {
    e.preventDefault();
    if (!promoteRoleId) return;
    setPromoteBusy(true);
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: {
          fullName: newStaff.fullName.trim(),
          email: newStaff.email.trim(),
          phone: newStaff.phone.trim(),
          password: newStaff.password,
          roleId: promoteRoleId,
        },
      });
      notify?.success(`Đã tạo tài khoản nhân sự ${newStaff.email.trim()}`);
      setPromoteOpen(false);
      await loadStaffUsers({ silent: true });
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setPromoteBusy(false);
    }
  }

  async function searchCustomersForPromote(q) {
    setCustomerQuery(q);
    try {
      const res = await apiRequest(`/admin/users?scope=customers&limit=10${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`);
      setCustomerResults(res.data || []);
    } catch (err) {
      notify?.error(err.message);
    }
  }

  async function promoteCustomer(customer) {
    if (!promoteRoleId) return;
    setPromoteBusy(true);
    try {
      await apiRequest(`/admin/users/${customer.id}`, { method: 'PATCH', body: { roleId: promoteRoleId } });
      notify?.success(`Đã cấp vai trò nội bộ cho ${customer.email}`);
      setPromoteOpen(false);
      await loadStaffUsers({ silent: true });
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setPromoteBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Nhân sự & bảo mật"
        title="Phân quyền nội bộ"
        subtitle="Tạo vai trò vận hành, cấu hình quyền truy cập từng phân hệ và quản lý danh sách nhân sự nội bộ."
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline" onClick={() => setShowCreate((v) => !v)}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{showCreate ? 'close' : 'add'}</span>
              <span>{showCreate ? 'Đóng biểu mẫu' : 'Tạo vai trò mới'}</span>
            </button>
            <button type="button" className="btn" onClick={openPromoteModal}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person_add</span>
              <span>Thêm nhân sự nội bộ</span>
            </button>
          </div>
        }
      />

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {showCreate && (
        <form className="card p-gutter-lg flex flex-col gap-gutter-md" onSubmit={handleCreateRole}>
          <h2 className="font-title text-title-md m-0">Tạo vai trò nội bộ mới</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Tên vai trò *</span>
              <input
                className="input w-full"
                required
                minLength={2}
                maxLength={100}
                placeholder="VD: Trưởng kho vận"
                value={newRole.name}
                onChange={(e) => setNewRole((prev) => ({ ...prev, name: e.target.value, code: toRoleCode(e.target.value) }))}
              />
            </label>
            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Mã vai trò *</span>
              <input
                className="input w-full font-mono uppercase"
                required
                pattern="[A-Z][A-Z0-9_]{1,31}"
                placeholder="VD: WAREHOUSE_LEAD"
                value={newRole.code}
                onChange={(e) => setNewRole((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))}
              />
            </label>
          </div>
          <div>
            <p className="font-label text-label-md m-0 mb-2">Quyền mặc định của vai trò</p>
            <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
              {permissions.map((p) => {
                const checked = newRole.permissionIds.includes(String(p.id));
                return (
                  <label
                    key={p.id}
                    className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer ${
                      checked ? 'border-primary bg-primary-container/30' : 'border-outline-variant'
                    }`}
                  >
                    <input
                      className="mt-1"
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setNewRole((prev) => ({
                          ...prev,
                          permissionIds: e.target.checked
                            ? [...prev.permissionIds, String(p.id)]
                            : prev.permissionIds.filter((id) => id !== String(p.id)),
                        }))
                      }
                    />
                    <span>
                      <strong className="block text-body-sm">{PERMISSION_LABELS[p.code] || p.name}</strong>
                      <small className="text-on-surface-variant">{p.code}</small>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-outline" onClick={() => setShowCreate(false)}>Hủy</button>
            <button type="submit" className="btn" disabled={busy}>{busy ? 'Đang tạo...' : 'Tạo vai trò'}</button>
          </div>
        </form>
      )}

      {/* Cấu hình quyền theo vai trò */}
      <div className="card flex flex-col gap-gutter-md">
        <div>
          <label className="block font-medium" htmlFor="staff-role">Cấu hình quyền cho vai trò</label>
          <select
            id="staff-role"
            className="input mt-2 w-full max-w-md"
            value={selected}
            onChange={(e) => selectRole(e.target.value)}
          >
            <option value="">Chọn vai trò nội bộ để chỉnh sửa quyền</option>
            {staffRoles.map((r) => <option key={r.id} value={r.id}>{getRoleLabel(r.code, r.name)}</option>)}
          </select>
          <p className="mb-0 text-body-sm text-on-surface-variant mt-2">
            Quản trị viên có toàn quyền mặc định và được hệ thống bảo vệ, không thể khóa hay thay đổi vai trò.
          </p>
        </div>

        {selected && (
          <div className="border-t border-outline-variant pt-gutter-md">
            <h2 className="mt-0 font-title text-title-md">Quyền truy cập</h2>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {permissions.map((p) => {
                const checked = granted.includes(String(p.id));
                return (
                  <label
                    key={p.id}
                    className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer ${
                      checked ? 'border-primary bg-primary-container/30' : 'border-outline-variant'
                    }`}
                  >
                    <input
                      className="mt-1"
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setGranted(
                          e.target.checked
                            ? [...granted, String(p.id)]
                            : granted.filter((id) => id !== String(p.id))
                        )
                      }
                    />
                    <span>
                      <strong className="block">{PERMISSION_LABELS[p.code] || p.name}</strong>
                      <small className="text-on-surface-variant">{p.code}</small>
                    </span>
                  </label>
                );
              })}
            </div>
            <button type="button" className="btn mt-5" disabled={busy} onClick={savePermissions}>
              {busy ? 'Đang lưu...' : 'Lưu phân quyền'}
            </button>
          </div>
        )}
      </div>

      {/* Danh sách nhân sự nội bộ */}
      <div className="flex flex-col gap-gutter-md">
        <AdminFilterBar
          search={staffSearchInput}
          onSearchChange={setStaffSearchInput}
          searchPlaceholder="Tìm nhân sự nội bộ theo email, tên, SĐT..."
          hasActiveFilters={Boolean(staffSearchInput || staffRoleFilter || staffStatusFilter)}
          onReset={() => {
            setStaffSearchInput('');
            setStaffQ('');
            setStaffRoleFilter('');
            setStaffStatusFilter('');
            setStaffPage(1);
          }}
        >
          <select
            className="input"
            aria-label="Lọc theo vai trò nội bộ"
            value={staffRoleFilter}
            onChange={(e) => {
              setStaffRoleFilter(e.target.value);
              setStaffPage(1);
            }}
          >
            <option value="">Tất cả vai trò nội bộ</option>
            {internalRoles.map((r) => (
              <option key={r.id} value={r.code}>
                {getRoleLabel(r.code, r.name)}
              </option>
            ))}
          </select>
          <select
            className="input"
            aria-label="Lọc theo trạng thái"
            value={staffStatusFilter}
            onChange={(e) => {
              setStaffStatusFilter(e.target.value);
              setStaffPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="LOCKED">Đã khóa</option>
          </select>
        </AdminFilterBar>

        {staffLoading ? (
          <div className="card text-on-surface-variant">Đang tải danh sách nhân sự nội bộ...</div>
        ) : staffUsers.length === 0 ? (
          <EmptyState icon="manage_accounts" title="Chưa có nhân sự phù hợp" subtitle="Thử đổi từ khóa hoặc nhấn Thêm nhân sự nội bộ để cấp vai trò cho tài khoản." />
        ) : (
          <div className="card overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="table">
                <thead className="bg-surface-container-low/60">
                  <tr>
                    <th>Nhân sự</th>
                    <th>Vai trò vận hành</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {staffUsers.map((u) => {
                    const isAdmin = u.role === 'ADMIN';
                    return (
                      <tr key={u.id}>
                        <td>
                          <strong>{u.full_name || 'Chưa cập nhật'}</strong>
                          <span className="block text-body-sm text-on-surface-variant">{u.email}{u.phone ? ` · ${u.phone}` : ''}</span>
                        </td>
                        <td>
                          {isAdmin ? (
                            <StatusBadge tone="primary">{getRoleLabel('ADMIN')}</StatusBadge>
                          ) : (
                            <select
                              className="input"
                              aria-label={`Vai trò của ${u.email}`}
                              disabled={staffBusyId === String(u.id)}
                              value={roles.find((r) => r.code === u.role)?.id || ''}
                              onChange={(e) => updateStaffUser(u, { roleId: String(e.target.value) }, `Đã cập nhật vai trò cho ${u.email}`)}
                            >
                              {assignableRoles.map((r) => <option key={r.id} value={r.id}>{getRoleLabel(r.code, r.name)}</option>)}
                            </select>
                          )}
                        </td>
                        <td>
                          <StatusBadge tone={u.status === 'ACTIVE' ? 'success' : 'error'}>
                            {u.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã khóa'}
                          </StatusBadge>
                        </td>
                        <td className="text-right">
                          {isAdmin ? (
                            <span className="text-body-sm text-on-surface-variant">Được bảo vệ</span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-outline h-8 px-3"
                              disabled={staffBusyId === String(u.id)}
                              onClick={() => updateStaffUser(
                                u,
                                { status: u.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE' },
                                u.status === 'ACTIVE' ? `Đã khóa ${u.email}` : `Đã mở khóa ${u.email}`
                              )}
                            >
                              {u.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-gutter-md border-t border-outline-variant">
              <AdminPagination page={staffPage} total={staffTotal} onPageChange={setStaffPage} loading={staffLoading || Boolean(staffBusyId)} />
            </div>
          </div>
        )}
      </div>

      {promoteOpen && (
        <OrderDialog title="Thêm nhân sự nội bộ" onClose={() => setPromoteOpen(false)}>
          <div className="flex flex-col gap-gutter-md">
            <div className="bg-surface-container-low p-1 rounded-md inline-flex gap-1 self-start border border-outline-variant">
              <button
                type="button"
                onClick={() => setAddMode('create')}
                className={`px-3 py-1.5 rounded font-label text-label-md cursor-pointer ${
                  addMode === 'create' ? 'bg-surface-container-lowest text-on-surface shadow-xs' : 'text-on-surface-variant'
                }`}
              >
                Tạo tài khoản mới
              </button>
              <button
                type="button"
                onClick={() => setAddMode('existing')}
                className={`px-3 py-1.5 rounded font-label text-label-md cursor-pointer ${
                  addMode === 'existing' ? 'bg-surface-container-lowest text-on-surface shadow-xs' : 'text-on-surface-variant'
                }`}
              >
                Từ tài khoản có sẵn
              </button>
            </div>

            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Vai trò nội bộ sẽ gán *</span>
              <select className="input w-full" value={promoteRoleId} onChange={(e) => setPromoteRoleId(e.target.value)}>
                {staffRoles.map((r) => <option key={r.id} value={r.id}>{getRoleLabel(r.code, r.name)}</option>)}
              </select>
            </label>

            {addMode === 'create' ? (
              <form className="flex flex-col gap-gutter-sm" onSubmit={handleCreateStaffUser}>
                <label className="flex flex-col gap-1 font-label text-label-md">
                  <span>Họ và tên *</span>
                  <input
                    className="input w-full"
                    required
                    minLength={2}
                    maxLength={150}
                    placeholder="VD: Nguyễn Văn A"
                    value={newStaff.fullName}
                    onChange={(e) => setNewStaff((p) => ({ ...p, fullName: e.target.value }))}
                  />
                </label>
                <label className="flex flex-col gap-1 font-label text-label-md">
                  <span>Email đăng nhập *</span>
                  <input
                    className="input w-full"
                    type="email"
                    required
                    placeholder="nhanvien@furnistudio.vn"
                    value={newStaff.email}
                    onChange={(e) => setNewStaff((p) => ({ ...p, email: e.target.value }))}
                  />
                </label>
                <label className="flex flex-col gap-1 font-label text-label-md">
                  <span>Số điện thoại (tùy chọn)</span>
                  <input
                    className="input w-full"
                    placeholder="09xxxxxxxx"
                    value={newStaff.phone}
                    onChange={(e) => setNewStaff((p) => ({ ...p, phone: e.target.value }))}
                  />
                </label>
                <label className="flex flex-col gap-1 font-label text-label-md">
                  <span>Mật khẩu * (tối thiểu 8 ký tự, gồm chữ và số)</span>
                  <input
                    className="input w-full"
                    type="password"
                    required
                    minLength={8}
                    value={newStaff.password}
                    onChange={(e) => setNewStaff((p) => ({ ...p, password: e.target.value }))}
                  />
                </label>
                <div className="flex justify-end gap-2 mt-2">
                  <button type="button" className="btn btn-outline" onClick={() => setPromoteOpen(false)}>Hủy</button>
                  <button type="submit" className="btn" disabled={promoteBusy || !promoteRoleId}>
                    {promoteBusy ? 'Đang tạo...' : 'Tạo tài khoản'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <label className="flex flex-col gap-1.5 font-label text-label-md">
                  <span>Tìm tài khoản khách hàng</span>
                  <input
                    type="search"
                    className="input w-full"
                    placeholder="Nhập email, họ tên hoặc SĐT..."
                    value={customerQuery}
                    onChange={(e) => searchCustomersForPromote(e.target.value)}
                  />
                </label>
                <ul className="list-none p-0 m-0 flex flex-col gap-1.5 max-h-56 overflow-y-auto">
                  {customerResults.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 rounded bg-surface-container-low px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-body-sm font-medium truncate">{c.full_name || c.email}</div>
                        <div className="text-label-sm text-on-surface-variant truncate">{c.email}</div>
                      </div>
                      <button
                        type="button"
                        className="btn h-7 px-3 text-label-sm shrink-0"
                        disabled={promoteBusy || !promoteRoleId}
                        onClick={() => promoteCustomer(c)}
                      >
                        Cấp quyền
                      </button>
                    </li>
                  ))}
                  {customerResults.length === 0 && <li className="text-body-sm text-on-surface-variant">Không tìm thấy tài khoản khách hàng phù hợp.</li>}
                </ul>
              </>
            )}
          </div>
        </OrderDialog>
      )}
    </section>
  );
}
