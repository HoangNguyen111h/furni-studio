import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest } from '../../../services/api.js';
import { AdminFilterBar, AdminPageHeader, EmptyState } from '../components/AdminUi.jsx';
import { AdminPagination } from '../components/AdminPagination.jsx';

const LABELS = { OPEN: 'Mới tiếp nhận', IN_PROGRESS: 'Đang xử lý', CLOSED: 'Đã đóng' };

/**
 * Trang quản lý yêu cầu hỗ trợ và khiếu nại từ khách hàng.
 */
export function SupportAdminPage() {
  const notify = useNotification();
  const [requests, setRequests] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    // Debounce ô tìm kiếm để tránh gửi request liên tục khi đang nhập liệu.
    const timer = setTimeout(() => {
      setPage(1);
      setQ(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (q) params.set('q', q);
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiRequest(`/admin/support?${params.toString()}`);
      setRequests(res.data || []);
      setTotal(res.meta?.total ?? 0);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, q, statusFilter]);

  useEffect(() => { load(); }, [load]);

  async function update(id, status) {
    setBusyId(String(id));
    try {
      await apiRequest(`/admin/support/${id}`, { method: 'PATCH', body: { status } });
      window.dispatchEvent(new Event('admin:work-queue-updated'));
      notify?.success(`Đã chuyển yêu cầu #${id} sang ${LABELS[status] || status}`);
      await load({ silent: true });
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusyId('');
    }
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Chăm sóc khách hàng"
        title="Yêu cầu hỗ trợ"
        subtitle="Theo dõi và phản hồi khiếu nại, bao gồm trường hợp khách chưa nhận được tiền hoàn."
      />

      <AdminFilterBar
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Tìm theo tiêu đề, nội dung hoặc khách hàng..."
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
          aria-label="Lọc theo tiến độ"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả tiến độ</option>
          {Object.entries(LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <span className="ml-auto font-label text-label-md text-on-surface-variant tabular-nums">
          {total} hồ sơ
        </span>
      </AdminFilterBar>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {loading ? (
        <div className="card text-on-surface-variant">Đang tải danh sách yêu cầu hỗ trợ...</div>
      ) : requests.length === 0 ? (
        <EmptyState icon="support_agent" title="Chưa có yêu cầu hỗ trợ" subtitle="Không có hồ sơ nào khớp với bộ lọc hiện tại." />
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="table">
              <thead className="bg-surface-container-low/60">
                <tr>
                  <th>Yêu cầu</th>
                  <th>Khách hàng</th>
                  <th>Nội dung</th>
                  <th>Tiến độ</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link className="font-medium text-primary hover:underline" to={`/admin/support/${s.id}`}>{s.subject}</Link>
                      <span className="block text-body-sm text-on-surface-variant tabular-nums">#{s.id}</span>
                    </td>
                    <td>
                      <span className="font-medium">{s.customer_name || `Khách #${s.user_id}`}</span>
                      {s.customer_email && <span className="block text-body-sm text-on-surface-variant">{s.customer_email}</span>}
                    </td>
                    <td className="max-w-md"><p className="m-0 line-clamp-2">{s.description}</p></td>
                    <td>
                      <select
                        className="input"
                        aria-label={`Trạng thái yêu cầu ${s.id}`}
                        disabled={busyId === String(s.id)}
                        value={s.status}
                        onChange={(e) => update(s.id, e.target.value)}
                      >
                        {Object.entries(LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-gutter-md border-t border-outline-variant">
            <AdminPagination page={page} total={total} onPageChange={setPage} loading={loading || Boolean(busyId)} />
          </div>
        </div>
      )}
    </section>
  );
}
