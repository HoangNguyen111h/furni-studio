import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, formatVnd } from '../../../services/api.js';
import { PAYMENT_STATUS_LABELS } from '../../orders/orderLabels.js';
import { AdminFilterBar, AdminPageHeader, EmptyState, StatusBadge } from '../components/AdminUi.jsx';
import { AdminPagination } from '../components/AdminPagination.jsx';
import { useAuth } from '../../../app/AuthContext.jsx';
import { canAccess } from '../adminAccess.js';

/**
 * Trang theo dõi giao dịch thanh toán VNPay Sandbox và thu tiền COD.
 */
export function AdminPaymentsPage() {
  const { user } = useAuth();
  const canViewOrders = canAccess(user, 'orders.manage');
  const [payments, setPayments] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [providerFilter, setProviderFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    // Debounce ô tìm kiếm theo mã giao dịch hoặc mã đơn.
    const timer = setTimeout(() => {
      setPage(1);
      setQ(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (q) params.set('q', q);
      if (providerFilter) params.set('provider', providerFilter);
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiRequest(`/admin/payments?${params.toString()}`);
      setPayments(res.data || []);
      setTotal(res.meta?.total ?? 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, q, providerFilter, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Tài chính & Đối soát"
        title="Giao dịch thanh toán"
        subtitle="Theo dõi lịch sử thanh toán VNPay Sandbox và thu tiền COD."
        actions={
          <div className="flex gap-2">
            {canViewOrders && (
              <Link to="/admin/orders" className="btn btn-outline">
                ← Đơn đặt hàng
              </Link>
            )}
            <button type="button" className="btn btn-outline" onClick={load} disabled={loading}>
              Làm mới
            </button>
          </div>
        }
      />

      <AdminFilterBar
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Tìm theo mã giao dịch hoặc mã đơn..."
        hasActiveFilters={Boolean(searchInput || providerFilter || statusFilter)}
        onReset={() => {
          setSearchInput('');
          setQ('');
          setProviderFilter('');
          setStatusFilter('');
          setPage(1);
        }}
      >
        <select
          className="input"
          aria-label="Lọc theo cổng thanh toán"
          value={providerFilter}
          onChange={(e) => {
            setProviderFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả cổng</option>
          <option value="vnpay">VNPay</option>
          <option value="cod">COD</option>
        </select>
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
          <option value="PAID">Đã thanh toán</option>
          <option value="PENDING">Chờ thanh toán</option>
          <option value="FAILED">Thất bại</option>
        </select>
      </AdminFilterBar>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {loading ? (
        <div className="card text-on-surface-variant">Đang tải giao dịch...</div>
      ) : payments.length === 0 ? (
        <EmptyState icon="payments" title="Chưa có giao dịch phù hợp" subtitle="Thử đổi từ khóa hoặc bộ lọc cổng, trạng thái." />
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table">
              <thead className="bg-surface-container-low/60">
                <tr>
                  <th>Mã giao dịch</th>
                  <th>Đơn hàng</th>
                  <th>Cổng</th>
                  <th className="text-right">Số tiền</th>
                  <th>Trạng thái</th>
                  <th>Thời gian thanh toán</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="tabular-nums font-medium">{p.merchant_ref}</td>
                    <td>
                      {canViewOrders ? (
                        <Link to={`/admin/orders/${p.order_id}`} className="text-primary hover:underline tabular-nums">Đơn #{p.order_id}</Link>
                      ) : (
                        <span>Đơn #{p.order_id}</span>
                      )}
                    </td>
                    <td className="uppercase text-body-sm font-medium">{p.provider}</td>
                    <td className="text-right tabular-nums font-medium">{formatVnd(p.amount)}</td>
                    <td>
                      <StatusBadge tone={p.status === 'PAID' ? 'success' : p.status === 'FAILED' ? 'error' : 'warning'}>
                        {PAYMENT_STATUS_LABELS[p.status] || p.status}
                      </StatusBadge>
                    </td>
                    <td className="text-body-sm text-on-surface-variant tabular-nums">
                      {p.paid_at ? new Date(p.paid_at).toLocaleString('vi-VN') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-gutter-md border-t border-outline-variant">
            <AdminPagination page={page} total={total} onPageChange={setPage} loading={loading} />
          </div>
        </div>
      )}
    </section>
  );
}
