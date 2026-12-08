import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { formatVnd } from '../../../services/api.js';
import {
  formatAddress,
  getCustomerOrderStatusMeta,
  getStatusMeta,
  parseJsonField,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  RETURN_STATUS_META,
  SHIPPING_METHOD_LABELS,
} from '../../orders/orderLabels.js';
import { AdminPageHeader } from '../components/AdminUi.jsx';
import { OrderActivityTimeline } from '../../orders/components/OrderActivityTimeline.jsx';
import * as api from './admin-orders.api.js';
import {
  needsTransitionReason,
  NEXT_ORDER_STATUS,
  ORDER_ACTION_LABELS,
  OrderTransitionModal,
} from './OrderTransitionModal.jsx';

/**
 * Trang chi tiết đơn hàng quản trị: hiển thị sản phẩm, vận đơn, thanh toán,
 * hồ sơ trả hàng và cho phép chuyển trạng thái hoặc xác nhận thu COD.
 */
export function AdminOrderDetailPage() {
  const { id } = useParams();
  const notify = useNotification();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shipmentForm, setShipmentForm] = useState({ carrier: '', trackingCode: '' });
  const [pendingTransition, setPendingTransition] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await api.fetchAdminOrderDetail(id);
      setOrder(res.data);
      setShipmentForm({
        carrier: res.data.shipment?.carrier || '',
        trackingCode: res.data.shipment?.tracking_code || '',
      });
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function executeStatus({ id: targetId, toStatus, reason = '', receivedBack = false }) {
    setBusy(true);
    try {
      await api.updateAdminOrderStatus(targetId, { toStatus, ...(reason ? { reason } : {}), receivedBack });
      notify?.success(`Đã chuyển đơn sang ${getStatusMeta(toStatus).label}`);
      setPendingTransition(null);
      await load({ silent: true });
    } catch (err) {
      notify?.error(err.message);
      // Tải lại đơn khi xung đột phiên bản/trạng thái để đồng bộ dữ liệu mới nhất.
      if (err.status === 409) await load({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  function handleActionClick(toStatus) {
    if (!order) return;
    if (needsTransitionReason(order.status, toStatus)) {
      setPendingTransition({ order, toStatus });
    } else {
      executeStatus({ id: order.id, toStatus });
    }
  }

  async function handleCollectCod() {
    setBusy(true);
    try {
      await api.collectAdminCod(id);
      notify?.success('Đã xác nhận thu tiền COD.');
      await load({ silent: true });
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveShipment(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.updateAdminOrderShipment(id, shipmentForm);
      notify?.success('Đã cập nhật thông tin vận đơn.');
      await load({ silent: true });
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="card text-on-surface-variant">Đang tải chi tiết đơn hàng...</div>;
  if (!order && error) {
    return (
      <div className="card flex flex-col gap-3 items-start">
        <p className="error-text m-0">{error}</p>
        <Link to="/admin/orders" className="btn btn-outline">← Quay lại danh sách đơn hàng</Link>
      </div>
    );
  }
  if (!order) return null;

  const activeReturn = order.returns?.find((entry) => entry.status !== 'REJECTED');
  const statusMeta = getCustomerOrderStatusMeta(order.status, activeReturn?.status, activeReturn?.refund_status);
  const addr = formatAddress(order.address_snapshot);
  const hasPaidPayment = order.payments?.some((payment) => payment.status === 'PAID');
  const nextActions = NEXT_ORDER_STATUS[order.status] || [];

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow={`Đơn hàng #${order.id}`}
        title={order.code}
        subtitle={`Đặt lúc ${new Date(order.created_at).toLocaleString('vi-VN')} · ${SHIPPING_METHOD_LABELS[order.shipping_method] || order.shipping_method}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/admin/orders" className="btn btn-outline">
              ← Danh sách
            </Link>
            <span className={`px-3 py-1.5 rounded-full font-label text-label-md ${statusMeta.badgeClass}`}>
              {statusMeta.label}
            </span>
          </div>
        }
      />

      {/* Action Toolbar */}
      {(nextActions.length > 0 ||
        (order.payment_method === 'COD' && ['DELIVERED', 'COMPLETED'].includes(order.status) && !hasPaidPayment)) && (
        <div className="card bg-surface-container-low flex flex-wrap items-center justify-between gap-3">
          <span className="font-title text-label-lg text-on-surface">Xử lý trạng thái đơn hàng</span>
          <div className="flex flex-wrap gap-2">
            {nextActions.map((st) => (
              <button
                key={st}
                type="button"
                disabled={busy || (st === 'COMPLETED' && !hasPaidPayment)}
                title={
                  st === 'COMPLETED' && !hasPaidPayment
                    ? order.payment_method === 'COD'
                      ? 'Ghi nhận đã thu COD trước khi hoàn tất'
                      : 'Chờ VNPay thanh toán thành công'
                    : undefined
                }
                onClick={() => handleActionClick(st)}
                className={st === 'CANCELLED' ? 'btn btn-outline text-error border-error' : 'btn'}
              >
                {ORDER_ACTION_LABELS[st] || st}
              </button>
            ))}
            {nextActions.includes('COMPLETED') && !hasPaidPayment && (
              <span className="self-center text-body-sm text-on-surface-variant">
                {order.payment_method === 'COD'
                  ? 'Ghi nhận tiền COD trước'
                  : 'Chờ VNPay xác nhận thanh toán'}
              </span>
            )}
            {order.payment_method === 'COD' &&
              ['DELIVERED', 'COMPLETED'].includes(order.status) &&
              !hasPaidPayment && (
                <button type="button" className="btn" disabled={busy} onClick={handleCollectCod}>
                  Xác nhận đã thu COD
                </button>
              )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left Main */}
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          <div className="card flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-sm m-0">Sản phẩm đặt mua ({order.items?.length || 0})</h2>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Sản phẩm</th>
                    <th>SKU</th>
                    <th>Phiên bản</th>
                    <th className="text-right">SL</th>
                    <th className="text-right">Đơn giá</th>
                    <th className="text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items?.map((item) => {
                    const snap = parseJsonField(item.variant_snapshot);
                    return (
                      <tr key={item.id}>
                        <td className="font-medium">{item.name_snapshot}</td>
                        <td className="tabular-nums text-on-surface-variant">{item.sku_snapshot}</td>
                        <td className="text-body-sm text-on-surface-variant">
                          {snap ? [snap.color, snap.material, snap.dimensions].filter(Boolean).join(' · ') : '—'}
                        </td>
                        <td className="text-right tabular-nums">{item.quantity}</td>
                        <td className="text-right tabular-nums">{formatVnd(item.unit_price)}</td>
                        <td className="text-right tabular-nums font-medium">
                          {formatVnd(Number(item.unit_price) * Number(item.quantity))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col items-end gap-1.5 pt-gutter-md border-t border-outline-variant text-body-md">
              <div className="flex justify-between w-full max-w-xs">
                <span className="text-on-surface-variant">Tạm tính</span>
                <span className="tabular-nums">{formatVnd(order.subtotal)}</span>
              </div>
              {Number(order.discount_total) > 0 && (
                <div className="flex justify-between w-full max-w-xs">
                  <span className="text-on-surface-variant">Giảm giá</span>
                  <span className="tabular-nums text-success">−{formatVnd(order.discount_total)}</span>
                </div>
              )}
              <div className="flex justify-between w-full max-w-xs">
                <span className="text-on-surface-variant">Phí vận chuyển</span>
                <span className="tabular-nums">{formatVnd(order.shipping_fee)}</span>
              </div>
              <div className="flex justify-between w-full max-w-xs pt-2 border-t border-outline-variant">
                <span className="font-title text-title-md">Tổng cộng</span>
                <span className="font-headline text-headline-sm text-primary tabular-nums">{formatVnd(order.total)}</span>
              </div>
            </div>
          </div>

          {['SHIPPING', 'DELIVERY_FAILED', 'DELIVERED'].includes(order.status) && (
            <form onSubmit={handleSaveShipment} className="card flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm m-0">Thông tin vận đơn</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm items-end">
                <label className="flex flex-col gap-1 text-body-sm font-medium">
                  <span>Đơn vị vận chuyển</span>
                  <input
                    className="input w-full"
                    required
                    minLength={2}
                    placeholder="VD: Giao Hàng Nhanh"
                    value={shipmentForm.carrier}
                    onChange={(e) => setShipmentForm({ ...shipmentForm, carrier: e.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-1 text-body-sm font-medium">
                  <span>Mã vận đơn</span>
                  <input
                    className="input w-full tabular-nums"
                    required
                    minLength={3}
                    placeholder="VD: GHN123456"
                    value={shipmentForm.trackingCode}
                    onChange={(e) => setShipmentForm({ ...shipmentForm, trackingCode: e.target.value })}
                  />
                </label>
                <button type="submit" className="btn" disabled={busy}>
                  Lưu vận đơn
                </button>
              </div>
            </form>
          )}

          <div className="card flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm m-0">Lịch sử xử lý</h2>
            <OrderActivityTimeline activity={order.activity || order.history} showActor />
          </div>
        </div>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 flex flex-col gap-gutter-lg">
          <div className="card flex flex-col gap-2">
            <h2 className="font-headline text-headline-sm m-0">Khách hàng</h2>
            <div className="text-body-md font-medium">{order.customer_name}</div>
            <div className="text-body-sm text-on-surface-variant">{order.customer_email}</div>
            {order.customer_phone && (
              <div className="text-body-sm text-on-surface-variant tabular-nums">{order.customer_phone}</div>
            )}
          </div>

          <div className="card flex flex-col gap-2">
            <h2 className="font-headline text-headline-sm m-0">Địa chỉ giao hàng</h2>
            {typeof addr === 'string' ? (
              <p className="m-0 text-body-md text-on-surface-variant">{addr}</p>
            ) : (
              <div className="flex flex-col gap-1 text-body-md">
                <span className="font-title text-label-lg">{addr.recipient} · {addr.phone}</span>
                <span className="text-on-surface-variant">{addr.line}</span>
              </div>
            )}
          </div>

          <div className="card flex flex-col gap-2">
            <h2 className="font-headline text-headline-sm m-0">Thanh toán</h2>
            <div className="text-body-md">{PAYMENT_METHOD_LABELS[order.payment_method] || order.payment_method}</div>
            {order.payments?.length ? (
              <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant">
                {order.payments.map((p) => (
                  <div key={p.id} className="text-body-sm flex justify-between gap-2">
                    <span className="tabular-nums font-medium">{p.merchant_ref}</span>
                    <span>{PAYMENT_STATUS_LABELS[p.status] || p.status}</span>
                  </div>
                ))}
              </div>
            ) : (
              <span className="muted">Chưa có giao dịch thanh toán</span>
            )}
          </div>

          {order.returns?.length > 0 && (
            <div className="card flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-sm m-0">Trả hàng</h2>
                <Link to="/admin/returns" className="text-body-sm text-primary hover:underline">
                  Xử lý →
                </Link>
              </div>
              {order.returns.map((r) => {
                const rm = getStatusMeta(r.status, RETURN_STATUS_META);
                return (
                  <div key={r.id} className="p-2.5 rounded border border-outline-variant flex items-center justify-between gap-2">
                    <span className="text-body-sm">YC #{r.id}</span>
                    <span className={`px-2 py-0.5 rounded-full font-label text-label-sm ${rm.badgeClass}`}>
                      {rm.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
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
