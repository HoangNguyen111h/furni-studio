import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { formatVnd } from '../../../services/api.js';
import { getCustomerOrderStatusMeta, getStatusMeta, ORDER_STATUS_META, PAYMENT_STATUS_LABELS } from '../../orders/orderLabels.js';
import { AdminPageHeader } from '../components/AdminUi.jsx';
import * as api from './admin-orders.api.js';
import {
  needsTransitionReason,
  NEXT_ORDER_STATUS,
  ORDER_ACTION_LABELS,
  OrderTransitionModal,
} from './OrderTransitionModal.jsx';

/**
 * Trang quản lý danh sách đơn đặt hàng: lọc theo trạng thái/từ khóa,
 * chuyển trạng thái nhanh và xác nhận thu COD.
 */
export function AdminOrdersPage() {
  const notify = useNotification();
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 1, summary: null });
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pendingTransition, setPendingTransition] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await api.fetchAdminOrders({ status: statusFilter, q: searchQuery, page, limit: 20 });
      setOrders(res.data || []);
      const total = Number(res.meta?.total || 0);
      setMeta({ page: res.meta?.page || 1, total, totalPages: Math.max(1, Math.ceil(total / 20)), summary: res.meta?.summary || null });
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter, searchQuery, page]);

  useEffect(() => {
    load();
  }, [load]);

  async function executeStatus({ id, toStatus, reason = '', receivedBack = false }) {
    setBusy(true);
    try {
      await api.updateAdminOrderStatus(id, { toStatus, ...(reason ? { reason } : {}), receivedBack });
      notify?.success(`Đã chuyển đơn sang ${getStatusMeta(toStatus).label}`);
      setPendingTransition(null);
      await load({ silent: true });
    } catch (err) {
      notify?.error(err.message);
      // Tải lại danh sách khi gặp lỗi xung đột trạng thái (409).
      if (err.status === 409) await load({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  function handleActionClick(order, toStatus) {
    if (needsTransitionReason(order.status, toStatus)) {
      setPendingTransition({ order, toStatus });
    } else {
      executeStatus({ id: order.id, toStatus });
    }
  }

  async function handleCollectCod(id) {
    setBusy(true);
    try {
      await api.collectAdminCod(id);
      notify?.success('Đã xác nhận thu tiền COD.');
      await load({ silent: true });
    } catch (err) {
      notify?.error(err.message);
      if (err.status === 409) await load({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  const shippingCount = meta.summary?.preparingOrShipping ?? orders.filter((o) => ['PREPARING', 'SHIPPING'].includes(o.status)).length;
  const completedCount = meta.summary?.completed ?? orders.filter((o) => o.status === 'COMPLETED' && !o.active_return_status).length;

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Quản lý bán hàng"
        title="Quản lý đơn đặt hàng"
        subtitle="Theo dõi, xác nhận, xuất kho giao hàng và đối soát COD theo từng đơn."
        actions={
          <div className="flex gap-2">
            <Link to="/admin/returns" className="btn btn-outline">
              Trả hàng &amp; Hoàn tiền
            </Link>
            <button type="button" className="btn btn-outline" onClick={load} disabled={loading}>
              Làm mới
            </button>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <div className="card p-gutter-md flex flex-col gap-1">
          <span className="font-label text-label-sm uppercase text-on-surface-variant">Tổng đơn (bộ lọc)</span>
          <span className="font-headline text-headline-md text-on-surface tabular-nums">{meta.total}</span>
        </div>
        <div className="card p-gutter-md flex flex-col gap-1">
          <span className="font-label text-label-sm uppercase text-on-surface-variant">Chuẩn bị / Đang giao</span>
          <span className="font-headline text-headline-md text-secondary tabular-nums">{shippingCount}</span>
        </div>
        <div className="card p-gutter-md flex flex-col gap-1">
          <span className="font-label text-label-sm uppercase text-on-surface-variant">Hoàn thành</span>
          <span className="font-headline text-headline-md text-success tabular-nums">{completedCount}</span>
        </div>
      </div>

      {/* Filters */}
      <div className="card flex flex-col gap-gutter-md">
        <form
          className="flex flex-wrap gap-gutter-sm items-center"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearchQuery(searchInput);
          }}
        >
          <input
            className="input flex-1 min-w-[220px]"
            placeholder="Tìm theo mã đơn, tên khách hàng hoặc email..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <button type="submit" className="btn btn-outline">
            Tìm kiếm
          </button>
          {(searchQuery || statusFilter) && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setSearchInput('');
                setSearchQuery('');
                setStatusFilter('');
                setPage(1);
              }}
            >
              Xóa lọc
            </button>
          )}
        </form>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('');
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-full font-label text-label-md border transition-colors cursor-pointer ${
              statusFilter === ''
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-primary'
            }`}
          >
            Tất cả
          </button>
          {Object.entries(ORDER_STATUS_META).map(([key, info]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setStatusFilter(key);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-full font-label text-label-md border transition-colors cursor-pointer ${
                statusFilter === key
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-primary'
              }`}
            >
              {info.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setStatusFilter('RETURNS');
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-full font-label text-label-md border transition-colors cursor-pointer ${
              statusFilter === 'RETURNS'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-primary'
            }`}
          >
            Trả hàng / hoàn tiền
          </button>
        </div>
      </div>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {/* Table */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table">
            <thead className="bg-surface-container-low/60">
              <tr>
                <th>Mã đơn hàng</th>
                <th>Khách hàng</th>
                <th>Thanh toán</th>
                <th className="text-right">Tổng tiền</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-on-surface-variant">
                    Đang tải danh sách đơn hàng...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-on-surface-variant">
                    Không có đơn hàng nào phù hợp.
                  </td>
                </tr>
              ) : (
                orders.map((o) => {
                  const statusMeta = getCustomerOrderStatusMeta(o.status, o.active_return_status, o.refund_status);
                  return (
                    <tr key={o.id} className="hover:bg-surface-container-low/40">
                      <td>
                        <Link to={`/admin/orders/${o.id}`} className="font-title text-label-lg text-primary hover:underline">
                          {o.code}
                        </Link>
                        <div className="text-body-sm text-on-surface-variant">
                          {new Date(o.created_at).toLocaleString('vi-VN')} · {o.item_count || 0} SP
                        </div>
                      </td>
                      <td>
                        <div className="font-medium text-on-surface">{o.customer_name || `#${o.user_id}`}</div>
                        {o.customer_email && <div className="text-body-sm text-on-surface-variant">{o.customer_email}</div>}
                      </td>
                      <td>
                        <div className="text-body-sm font-medium">{o.payment_method}</div>
                        {o.payment_status && (
                          <span className="text-body-sm text-on-surface-variant">
                            {PAYMENT_STATUS_LABELS[o.payment_status] || o.payment_status}
                          </span>
                        )}
                      </td>
                      <td className="text-right tabular-nums font-medium">{formatVnd(o.total)}</td>
                      <td>
                        <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Link to={`/admin/orders/${o.id}`} className="btn btn-outline h-8 px-2.5 text-label-md">
                            Chi tiết
                          </Link>
                          {(NEXT_ORDER_STATUS[o.status] || []).map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={busy || (st === 'COMPLETED' && o.payment_status !== 'PAID')}
                              title={
                                st === 'COMPLETED' && o.payment_status !== 'PAID'
                                  ? o.payment_method === 'COD'
                                    ? 'Xác nhận đã thu COD trước khi hoàn tất đơn'
                                    : 'Chờ thanh toán VNPay thành công'
                                  : undefined
                              }
                              onClick={() => handleActionClick(o, st)}
                              className={`btn h-8 px-2.5 text-label-md ${
                                st === 'CANCELLED'
                                  ? 'btn-outline text-error border-outline-variant hover:border-error'
                                  : 'btn-outline'
                              }`}
                            >
                              {ORDER_ACTION_LABELS[st] || st}
                            </button>
                          ))}
                          {o.status === 'DELIVERED' && o.payment_status !== 'PAID' && (
                            <span className="self-center text-label-sm text-on-surface-variant">
                              {o.payment_method === 'COD'
                                ? 'Thu COD trước khi hoàn tất'
                                : 'Chờ VNPay xác nhận'}
                            </span>
                          )}
                          {o.payment_method === 'COD' &&
                            ['DELIVERED', 'COMPLETED'].includes(o.status) &&
                            o.payment_status !== 'PAID' && (
                              <button
                                type="button"
                                className="btn h-8 px-2.5 text-label-md"
                                disabled={busy}
                                onClick={() => handleCollectCod(o.id)}
                              >
                                Đã thu COD
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {meta.totalPages > 1 && (
          <div className="px-gutter-md py-3 border-t border-outline-variant flex items-center justify-between text-body-sm">
            <span className="text-on-surface-variant tabular-nums">
              Trang {meta.page} / {meta.totalPages} ({meta.total} đơn)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-outline h-8 px-3"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Trước
              </button>
              <button
                type="button"
                className="btn btn-outline h-8 px-3"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Sau →
              </button>
            </div>
          </div>
        )}
      </div>

      <OrderTransitionModal
        transition={pendingTransition}
        busy={busy}
        onClose={() => setPendingTransition(null)}
        onConfirm={executeStatus}
      />
    </section>
  );
}
