import { useCallback, useEffect, useState } from 'react';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest } from '../../../services/api.js';
import { AdminFilterBar, AdminPageHeader, EmptyState, StatCard, StatusBadge } from '../components/AdminUi.jsx';
import { AdminPagination } from '../components/AdminPagination.jsx';

/**
 * Trang quản trị tài khoản khách hàng: tìm kiếm, lọc trạng thái và khóa/mở khóa tài khoản.
 */
export function UsersPage() {
  const notify = useNotification();
  const [users, setUsers] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    // Debounce ô tìm kiếm trước khi reset về trang 1 và gọi lại API.
    const timer = setTimeout(() => {
      setPage(1);
      setQ(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20', scope: 'customers' });
      if (q) params.set('q', q);
      if (statusFilter) params.set('status', statusFilter);
      const people = await apiRequest(`/admin/users?${params.toString()}`);
      setUsers(people.data || []);
      setTotal(people.meta?.total ?? 0);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, q, statusFilter]);

  useEffect(() => { load(); }, [load]);

  async function toggleStatus(user) {
    const nextStatus = user.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
    setBusy(String(user.id));
    setError('');
    try {
      await apiRequest(`/admin/users/${user.id}`, { method: 'PATCH', body: { status: nextStatus } });
      notify?.success(nextStatus === 'LOCKED' ? `Đã khóa tài khoản ${user.email}` : `Đã mở khóa tài khoản ${user.email}`);
      await load({ silent: true });
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy('');
    }
  }

  const activeCount = users.filter((u) => u.status === 'ACTIVE').length;
  const lockedCount = users.filter((u) => u.status === 'LOCKED').length;

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Khách hàng"
        title="Quản trị người dùng"
        subtitle="Tra cứu tài khoản khách hàng, theo dõi trạng thái hoạt động và khóa hoặc mở khóa truy cập."
      />

      <div className="grid gap-gutter-md sm:grid-cols-3">
        <StatCard label="Tổng khách hàng phù hợp" value={total} icon="group" tone="primary" />
        <StatCard label="Đang hoạt động (trang này)" value={activeCount} icon="check_circle" tone="success" />
        <StatCard label="Đã khóa (trang này)" value={lockedCount} icon="lock" tone="warning" />
      </div>

      <AdminFilterBar
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Tìm khách hàng theo email, họ tên hoặc SĐT..."
        hasActiveFilters={Boolean(searchInput || statusFilter)}
        onReset={() => {
          setSearchInput('');
          setQ('');
          setStatusFilter('');
          setPage(1);
        }}
      >
        <select
          className="input"
          aria-label="Lọc theo trạng thái"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="LOCKED">Đã khóa</option>
        </select>
      </AdminFilterBar>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {loading ? (
        <div className="card text-on-surface-variant">Đang tải danh sách khách hàng...</div>
      ) : users.length === 0 ? (
        <EmptyState icon="group" title="Không tìm thấy khách hàng" subtitle="Thử đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái." />
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="table">
              <thead className="bg-surface-container-low/60">
                <tr>
                  <th>Khách hàng</th>
                  <th>Số điện thoại</th>
                  <th>Ngày đăng ký</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.full_name || 'Chưa cập nhật'}</strong>
                      <span className="block text-body-sm text-on-surface-variant">{u.email}</span>
                    </td>
                    <td className="tabular-nums text-body-sm">{u.phone || '—'}</td>
                    <td className="text-body-sm text-on-surface-variant tabular-nums">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString('vi-VN') : '—'}
                    </td>
                    <td>
                      <StatusBadge tone={u.status === 'ACTIVE' ? 'success' : 'error'}>
                        {u.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã khóa'}
                      </StatusBadge>
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn btn-outline h-8 px-3"
                        disabled={busy === String(u.id)}
                        onClick={() => toggleStatus(u)}
                      >
                        {u.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-gutter-md border-t border-outline-variant">
            <AdminPagination page={page} total={total} onPageChange={setPage} loading={loading || Boolean(busy)} />
          </div>
        </div>
      )}
    </section>
  );
}
