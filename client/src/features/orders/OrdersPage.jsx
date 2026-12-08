import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useNotification } from '../../app/NotificationContext.jsx';
import { apiRequest, formatVnd } from '../../services/api.js';
import { fetchOrderTabCounts, markOrderTabSeen } from './orderTabs.api.js';
import { ActionSpinner } from './components/ActionSpinner.jsx';
import {
  getProductImageUrl,
  getCustomerOrderStatusMeta,
  getStatusMeta,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  REFUND_STATUS_LABELS,
  RETURN_STATUS_META,
} from './orderLabels.js';

const FILTER_TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'PENDING_PAYMENT', label: 'Chờ thanh toán' },
  { key: 'PENDING_CONFIRMATION', label: 'Chờ xác nhận' },
  { key: 'CONFIRMED', label: 'Đã xác nhận' },
  { key: 'PREPARING', label: 'Đang chuẩn bị' },
  { key: 'SHIPPING', label: 'Đang giao' },
  { key: 'DELIVERED', label: 'Đã giao' },
  { key: 'COMPLETED', label: 'Hoàn thành' },
  { key: 'RETURNS', label: 'Trả hàng / hoàn tiền' },
  { key: 'CANCELLED', label: 'Đã hủy' },
];

function OrderCard({ order, busy, disableActions, onConfirmReceipt }) {
  const hasActiveReturn = Boolean(order.active_return_status);
  const status = getCustomerOrderStatusMeta(order.status, order.active_return_status, order.refund_status);
  const returned = order.return_status && getStatusMeta(order.return_status, RETURN_STATUS_META);
  const extraItems = Math.max(0, Number(order.item_count || 1) - 1);
  const detailUrl = `/orders/${order.id}`;

  return (
    <article className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest transition-colors hover:border-primary/50">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-outline-variant px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">Đơn hàng</span>
          <Link to={detailUrl} className="font-title text-label-lg text-on-surface hover:text-primary">
            {order.code}
          </Link>
          <span className="text-body-sm text-on-surface-variant">
            {new Date(order.created_at).toLocaleString('vi-VN')}
          </span>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-label text-label-sm ${status.badgeClass}`}>
          {status.icon && (
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {status.icon}
            </span>
          )}
          {status.label}
        </span>
      </div>

      <div className="flex items-start gap-4 px-4 py-4 sm:items-center sm:px-5">
        <Link
          to={detailUrl}
          className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-outline-variant bg-surface-container-low sm:h-22 sm:w-22"
        >
          <img
            src={getProductImageUrl(order.first_item_image_public_id, order.first_item_image_version)}
            alt={order.first_item_name || 'Sản phẩm trong đơn'}
            className="h-full w-full object-cover"
          />
          {extraItems > 0 && (
            <span className="absolute bottom-1 right-1 rounded bg-on-surface/80 px-1.5 py-0.5 font-label text-label-sm text-surface">
              +{extraItems}
            </span>
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={detailUrl} className="line-clamp-2 font-title text-title-md text-on-surface hover:text-primary">
            {order.first_item_name || 'Sản phẩm FURNI STUDIO'}
          </Link>
          <p className="mb-0 mt-1 text-body-sm text-on-surface-variant">
            {extraItems ? `Cùng ${extraItems} sản phẩm khác` : '1 sản phẩm'}
          </p>
          {(returned || order.refund_status) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {returned && !hasActiveReturn && (
                <span className={`rounded-full px-2.5 py-0.5 font-label text-label-sm ${returned.badgeClass}`}>
                  Trả hàng · {returned.label}
                </span>
              )}
              {order.refund_status && !hasActiveReturn && (
                <span className="rounded-full bg-secondary-container px-2.5 py-0.5 font-label text-label-sm text-on-secondary-container">
                  Hoàn tiền · {REFUND_STATUS_LABELS[order.refund_status] || order.refund_status}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="hidden shrink-0 text-right sm:block">
          <span className="block text-body-sm text-on-surface-variant">Tổng thanh toán</span>
          <strong className="font-title text-title-lg tabular-nums text-primary">{formatVnd(order.total)}</strong>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-outline-variant bg-surface-container-low/40 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-body-sm text-on-surface-variant">
          <span>{PAYMENT_METHOD_LABELS[order.payment_method] || order.payment_method}</span>
          {order.payment_status && (
            <span className="font-medium">
              · {PAYMENT_STATUS_LABELS[order.payment_status] || order.payment_status}
            </span>
          )}
          <strong className="font-title text-title-md tabular-nums text-primary sm:hidden">
            {formatVnd(order.total)}
          </strong>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {order.status === 'DELIVERED' && !hasActiveReturn && order.payment_status !== 'PAID' && (
            <span className="text-body-sm text-on-surface-variant">Chờ cửa hàng ghi nhận thanh toán</span>
          )}
          <Link to={detailUrl} className="inline-flex h-9 items-center gap-1 font-label text-label-lg text-primary hover:underline">
            Xem chi tiết
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">arrow_forward</span>
          </Link>
          {order.status === 'DELIVERED' && !hasActiveReturn && (
            <button
              type="button"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 font-label text-label-lg text-on-primary transition-colors hover:bg-on-primary-container disabled:cursor-not-allowed disabled:bg-surface-container-high disabled:text-on-surface-variant"
              disabled={disableActions || order.payment_status !== 'PAID'}
              onClick={() => onConfirmReceipt(order)}
            >
              {busy ? (
                <ActionSpinner>Đang xác nhận...</ActionSpinner>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">task_alt</span>
                  Đã nhận được hàng
                </>
              )}
            </button>
          )}
          {order.status === 'COMPLETED' && !hasActiveReturn && Number(order.unreviewed_count) > 0 && (
            <Link
              to={`${detailUrl}#review`}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 font-label text-label-lg text-on-primary transition-colors hover:bg-on-primary-container"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">star</span>
              Đánh giá
            </Link>
          )}
          {hasActiveReturn && (
            <Link to="/returns" className="inline-flex h-9 items-center gap-1 font-label text-label-lg text-primary hover:underline">
              Theo dõi trả hàng
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">arrow_forward</span>
            </Link>
          )}
          {order.status === 'COMPLETED' && !hasActiveReturn && Number(order.unreviewed_count) === 0 && (
            <span className="inline-flex items-center gap-1 text-body-sm text-success">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">check_circle</span>
              Đã đánh giá
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

/** Trang danh sách đơn hàng của khách hàng: lọc theo tab trạng thái, theo dõi badge cập nhật mới và xác nhận nhận hàng. */
export function OrdersPage() {
  const notify = useNotification();
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [tabCounts, setTabCounts] = useState({});

  const loadCounts = useCallback(() => fetchOrderTabCounts()
    .then((res) => setTabCounts(res.data || {}))
    .catch(() => setTabCounts({})), []);

  // Làm mới số lượng cập nhật chưa xem trên các tab mỗi 45 giây.
  useEffect(() => {
    loadCounts();
    const timer = setInterval(loadCounts, 45000);
    return () => clearInterval(timer);
  }, [loadCounts]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    apiRequest(`/orders${qs}`)
      .then((res) => {
        if (!active) return;
        setOrders(res.data || []);
        // Đánh dấu tab hiện tại đã xem để xóa badge đếm mới sau khi tải xong danh sách.
        if (statusFilter) {
          markOrderTabSeen(statusFilter)
            .then(() => {
              if (active) loadCounts();
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, loadCounts]);

  async function confirmReceipt(order) {
    setBusyOrderId(order.id);
    setError('');
    try {
      await apiRequest(`/orders/${order.id}/confirm-receipt`, { method: 'POST' });
      setOrders((previous) => previous
        .map((item) => String(item.id) === String(order.id)
          ? { ...item, status: 'COMPLETED', unreviewed_count: item.item_count }
          : item)
        .filter((item) => statusFilter !== 'DELIVERED' || item.status === 'DELIVERED'));
      notify?.success('Đã xác nhận nhận hàng. Bạn có thể đánh giá sản phẩm trong đơn.');
      loadCounts();
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally { setBusyOrderId(null); }
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline-variant pb-gutter-md">
        <div>
          <span className="font-label text-label-sm uppercase tracking-wider text-secondary">Tài khoản</span>
          <h1 className="mb-0 mt-1 font-headline text-headline-lg">Đơn hàng của tôi</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/returns" className="btn btn-outline inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">assignment_return</span>
            Theo dõi trả hàng &amp; hoàn tiền
          </Link>
          <Link to="/catalog" className="btn btn-outline">Tiếp tục mua sắm</Link>
        </div>
      </div>

      <nav aria-label="Lọc đơn hàng theo trạng thái" className="flex gap-1.5 overflow-x-auto border-b border-outline-variant pb-3">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.key || 'all'}
            type="button"
            aria-pressed={statusFilter === tab.key}
            onClick={() => setStatusFilter(tab.key)}
            className={`shrink-0 rounded-full px-3 py-1.5 font-label text-label-md transition-colors ${
              statusFilter === tab.key
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container-low hover:text-primary'
            }`}
          >
            {tab.label}
            {tab.key !== statusFilter && Number(tabCounts[tab.key]) > 0 && (
              <span
                className="ml-1.5 rounded-full bg-primary-container px-1.5 py-0.5 text-label-sm tabular-nums text-on-primary-container"
                aria-label={`${tabCounts[tab.key]} cập nhật mới chưa xem`}
              >
                {tabCounts[tab.key]}
              </span>
            )}
          </button>
        ))}
      </nav>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {loading ? (
        <div className="card text-on-surface-variant">Đang tải danh sách đơn hàng...</div>
      ) : orders.length ? (
        <div className="flex flex-col gap-gutter-md">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              busy={busyOrderId === order.id}
              disableActions={busyOrderId !== null}
              onConfirmReceipt={confirmReceipt}
            />
          ))}
        </div>
      ) : (
        <div className="card flex flex-col items-center gap-gutter-md py-gutter-xl text-center">
          <p className="m-0 font-title text-title-lg">
            {statusFilter ? 'Không có đơn hàng ở trạng thái này' : 'Bạn chưa có đơn hàng nào'}
          </p>
          <Link to="/catalog" className="btn">Khám phá sản phẩm</Link>
        </div>
      )}
    </section>
  );
}
