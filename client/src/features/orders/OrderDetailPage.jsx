import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useNotification } from '../../app/NotificationContext.jsx';
import { apiRequest, formatVnd } from '../../services/api.js';
import {
  formatAddress,
  getCustomerOrderStatusMeta,
  getProductImageUrl,
  getStatusMeta,
  parseJsonField,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  REFUND_STATUS_LABELS,
  RETURN_STATUS_META,
  SHIPPING_METHOD_LABELS,
} from './orderLabels.js';
import { AuthenticatedImages, ImagePicker } from './components/AttachedImages.jsx';
import { OrderDialog } from './components/OrderDialog.jsx';
import { ActionSpinner } from './components/ActionSpinner.jsx';
import { OrderActivityTimeline } from './components/OrderActivityTimeline.jsx';
import { BankAccountFields } from './components/BankAccountFields.jsx';
import { RefundComplaint } from './components/RefundComplaint.jsx';

const RETURN_REASONS = [
  { value: 'DAMAGED', label: 'Hàng bị hư hại khi nhận' },
  { value: 'DEFECTIVE', label: 'Sản phẩm bị lỗi hoặc hỏng' },
  { value: 'NOT_AS_DESCRIBED', label: 'Hàng không đúng mô tả / quảng cáo' },
  { value: 'CHANGED_MIND', label: 'Đổi ý, không còn nhu cầu mua' },
  { value: 'OTHER', label: 'Lý do khác (vui lòng mô tả)' },
];

const STEPS = [
  { key: 'PENDING', label: 'Đặt hàng', icon: 'receipt_long' },
  { key: 'CONFIRMED', label: 'Đã xác nhận', icon: 'task_alt' },
  { key: 'PREPARING', label: 'Chuẩn bị hàng', icon: 'inventory_2' },
  { key: 'SHIPPING', label: 'Đang giao', icon: 'local_shipping' },
  { key: 'DELIVERED', label: 'Hoàn tất', icon: 'check_circle' },
];

function getStepIndex(status) {
  if (status === 'PENDING_PAYMENT' || status === 'PENDING_CONFIRMATION') return 0;
  if (status === 'CONFIRMED') return 1;
  if (status === 'PREPARING') return 2;
  if (status === 'SHIPPING' || status === 'DELIVERY_FAILED') return 3;
  if (status === 'DELIVERED' || status === 'COMPLETED') return 4;
  return -1;
}

/** Trang chi tiết đơn hàng: hiển thị tiến trình giao hàng, thanh toán, hủy đơn, hoàn tiền, trả hàng và đánh giá sản phẩm. */
export function OrderDetailPage() {
  const { id } = useParams();
  const { hash } = useLocation();
  const notify = useNotification();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const [returnReason, setReturnReason] = useState('');
  const [returnReasonCategory, setReturnReasonCategory] = useState('DAMAGED');
  const [returnImages, setReturnImages] = useState([]);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnQuantities, setReturnQuantities] = useState({});
  const [refundBank, setRefundBank] = useState({ bankName: '', accountNumber: '', accountHolder: '' });
  const [bankModalId, setBankModalId] = useState(null);
  const [reviewItemId, setReviewItemId] = useState(null);
  const [refunds, setRefunds] = useState([]);
  const [bankDraft, setBankDraft] = useState({});
  const [customerFeePercent, setCustomerFeePercent] = useState(5);
  const [feeAccepted, setFeeAccepted] = useState(false);
  const [reviewDrafts, setReviewDrafts] = useState({});

  function refresh() {
    return Promise.all([apiRequest(`/orders/${id}`), apiRequest('/me/refunds'), apiRequest('/returns/policy')])
      .then(([res, refundRes, policyRes]) => {
        setOrder(res.data);
        setRefunds((refundRes.data || []).filter((refund) => String(refund.order_id) === String(id)));
        setCustomerFeePercent(policyRes.data.customerFeePercent);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    setLoading(true);
    refresh();
  }, [id]);

  // Khi điều hướng tới #review trên đơn đã hoàn thành và chưa trả hàng, tự động mở form đánh giá sản phẩm đầu tiên chưa đánh giá.
  useEffect(() => {
    if (hash !== '#review' || order?.status !== 'COMPLETED' || order.returns?.some((request) => request.status !== 'REJECTED')) return;
    const reviewed = new Set((order.reviews || []).map((review) => String(review.order_item_id)));
    const nextItem = order.items?.find((item) => !reviewed.has(String(item.id)));
    if (nextItem) setReviewItemId(String(nextItem.id));
    document.getElementById('review')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hash, order]);

  useEffect(() => {
    if (hash === '#refunds' && !loading && refunds.length) {
      document.getElementById('refunds')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash, loading, refunds.length]);

  async function handlePay() {
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest(`/orders/${id}/payments`, { method: 'POST' });
      window.location.assign(res.data.paymentUrl);
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/orders/${id}/cancel`, {
        method: 'POST',
        body: cancelReason.trim() ? { reason: cancelReason.trim() } : undefined,
      });
      notify?.success('Đơn hàng đã được hủy.');
      setShowCancelBox(false);
      setCancelReason('');
      await refresh();
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReceipt() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/orders/${id}/confirm-receipt`, { method: 'POST' });
      notify?.success('Cảm ơn bạn! Đơn hàng đã chuyển sang trạng thái Hoàn thành.');
      await refresh();
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function requestReturn(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const items = (order?.items || []).filter((item) => Number(returnQuantities[item.id] || 0) > 0).map((item) => ({
        orderItemId: String(item.id),
        quantity: Number(returnQuantities[item.id]),
      }));
      if (!items.length) throw new Error('Đơn hàng không có sản phẩm để trả');
      if (returnImages.length < 1 || returnImages.length > 5) throw new Error('Vui lòng chọn từ 1 đến 5 ảnh minh chứng');
      const form = new FormData();
      form.append('payload', JSON.stringify({ orderId: id, reason: returnReason, reasonCategory: returnReasonCategory, acceptedFeePercent: customerFeePercent, feeAccepted, items, refundBank }));
      returnImages.forEach((file) => form.append('images', file));
      await apiRequest('/returns', { method: 'POST', body: form });
      notify?.success('Đã gửi yêu cầu trả hàng. Nhân viên sẽ kiểm tra và phản hồi.');
      setReturnReason('');
      setReturnImages([]);
      setRefundBank({ bankName: '', accountNumber: '', accountHolder: '' });
      setReturnQuantities({});
      setReturnOpen(false);
      setFeeAccepted(false);
      await refresh();
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveBankDetails(e, refundId) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest(`/me/refunds/${refundId}/bank-details`, { method: 'PUT', body: bankDraft[refundId] });
      setBankDraft((previous) => ({ ...previous, [refundId]: {} }));
      setBankModalId(null);
      notify?.success('Đã lưu tài khoản nhận hoàn tiền.');
      await refresh();
    } catch (err) { notify?.error(err.message); }
    finally { setBusy(false); }
  }

  async function submitItemReview(orderItemId) {
    if (busy) return;
    if (order?.returns?.some((request) => request.status !== 'REJECTED')) {
      notify?.warning('Đơn đang hoặc đã trả hàng không thể đánh giá.');
      return;
    }
    const draft = reviewDrafts[orderItemId] || { rating: 5, content: '' };
    if (!draft.content || draft.content.trim().length < 10) {
      notify?.warning('Nhận xét cần tối thiểu 10 ký tự.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('payload', JSON.stringify({ orderItemId: String(orderItemId), rating: Number(draft.rating || 5), content: draft.content.trim() }));
      (draft.files || []).forEach((file) => form.append('images', file));
      await apiRequest('/reviews', { method: 'POST', body: form });
      notify?.success('Đánh giá của bạn đã được đăng. Cảm ơn bạn đã chia sẻ trải nghiệm!');
      setReviewDrafts((prev) => {
        const next = { ...prev };
        delete next[orderItemId];
        return next;
      });
      setReviewItemId(null);
      await refresh();
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="card text-on-surface-variant">Đang tải chi tiết đơn hàng...</div>;
  if (!order && error) {
    return (
      <div className="card text-center py-gutter-xl flex flex-col items-center gap-gutter-md">
        <p className="error-text m-0">{error}</p>
        <Link to="/orders" className="btn btn-outline">← Quay lại danh sách đơn hàng</Link>
      </div>
    );
  }
  if (!order) return null;

  const hasActiveReturn = order.returns?.some((request) => request.status !== 'REJECTED');
  const latestActiveReturn = order.returns?.find((request) => request.status !== 'REJECTED');
  const statusMeta = getCustomerOrderStatusMeta(order.status, latestActiveReturn?.status,
    refunds.find((refund) => String(refund.return_id) === String(latestActiveReturn?.id))?.status);
  const addr = formatAddress(order.address_snapshot);
  const stepIdx = getStepIndex(order.status);
  const reviewedSet = new Set((order.reviews || []).map((r) => String(r.order_item_id)));
  const unreviewedItems = (order.items || []).filter((item) => !reviewedSet.has(String(item.id)));
  const latestPayment = order.payments?.[0];
  // Tính tổng giá trị hàng dự kiến hoàn (có trừ tỷ lệ giảm giá đã phân bổ cho từng dòng).
  const returnGoodsEstimate = (order.items || []).reduce((sum, item) => {
    const quantity = Number(returnQuantities[item.id] || 0);
    return sum + Number(item.unit_price) * quantity - Math.round(Number(item.discount_allocated || 0) * quantity / Number(item.quantity));
  }, 0);
  const customerReason = ['CHANGED_MIND', 'OTHER'].includes(returnReasonCategory);
  const returnFeeEstimate = customerReason ? Math.round(returnGoodsEstimate * customerFeePercent / 100) : 0;
  // Gom số lượng đã yêu cầu trả từ các phiếu không bị từ chối để giới hạn số lượng còn có thể trả thêm.
  const claimedQuantities = new Map();
  for (const request of order.returns || []) {
    if (request.status === 'REJECTED') continue;
    for (const item of request.items || []) {
      const key = String(item.order_item_id);
      claimedQuantities.set(key, (claimedQuantities.get(key) || 0) + Number(item.quantity));
    }
  }
  const returnableQuantity = (item) => Math.max(0, Number(item.quantity) - (claimedQuantities.get(String(item.id)) || 0));
  const canReturn = order.items?.some((item) => returnableQuantity(item) > 0);

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col gap-2 border-b border-outline-variant pb-gutter-md">
        <div className="flex items-center gap-2 text-body-sm text-on-surface-variant">
          <Link to="/orders" className="hover:text-primary">Đơn hàng của tôi</Link>
          <span>/</span>
          <span className="text-on-surface">{order.code}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-headline text-headline-lg m-0">Đơn hàng {order.code}</h1>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-md ${statusMeta.badgeClass}`}>
              {statusMeta.icon && (
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {statusMeta.icon}
                </span>
              )}
              <span>{statusMeta.label}</span>
            </span>
          </div>
          <span className="text-body-sm text-on-surface-variant">
            Đặt lúc {new Date(order.created_at).toLocaleString('vi-VN')}
          </span>
        </div>
      </div>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {/* Progress Tracker */}
      {order.status === 'CANCELLED' ? (
        <div className="card border-error/40 bg-error-container/30 flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-error text-on-error flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">cancel</span>
          </div>
          <div>
            <p className="font-title text-title-md text-on-surface m-0">Đơn hàng đã bị hủy</p>
            <p className="font-body text-body-sm text-on-surface-variant m-0 mt-0.5">
              {(order.history || []).find((h) => h.to_status === 'CANCELLED')?.reason ||
                'Đơn hàng không còn hiệu lực xử lý.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <div className="flex items-start justify-between min-w-[360px]">
            {STEPS.map((s, idx) => {
              const reached = stepIdx >= idx;
              const isCurrent = stepIdx === idx;
              const isFailedDelivery = order.status === 'DELIVERY_FAILED' && s.key === 'SHIPPING';
              const stepIcon = isFailedDelivery ? 'error' : s.icon;
              const stepLabel = isFailedDelivery ? 'Giao thất bại' : s.label;

              return (
                <div key={s.key} className="relative flex-1 flex flex-col items-center text-center px-1">
                  {/* Left connector */}
                  {idx > 0 && (
                    <div
                      aria-hidden="true"
                      className={`absolute top-5 right-1/2 w-full h-1 -translate-y-1/2 transition-colors ${
                        stepIdx >= idx ? 'bg-primary' : 'bg-outline-variant'
                      }`}
                    />
                  )}

                  {/* Icon Circle */}
                  <div
                    className={`relative z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border-2 transition-all ${
                      isFailedDelivery
                        ? 'bg-error text-on-error border-error ring-4 ring-error/20'
                        : isCurrent
                          ? 'bg-primary text-on-primary border-primary ring-4 ring-primary/20'
                          : reached
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px] sm:text-[22px]" aria-hidden="true">
                      {stepIcon}
                    </span>
                  </div>

                  {/* Label */}
                  <span
                    className={`mt-2 font-label text-label-sm sm:text-label-md leading-tight ${
                      isFailedDelivery
                        ? 'text-error font-semibold'
                        : reached
                          ? 'text-on-surface font-semibold'
                          : 'text-on-surface-variant'
                    }`}
                  >
                    {stepLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Action Bar */}
      {(['PENDING_PAYMENT', 'PENDING_CONFIRMATION'].includes(order.status) ||
        (order.status === 'DELIVERED' && !hasActiveReturn)) && (
        <div className="card flex flex-col gap-gutter-md bg-surface-container-low">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-body-md text-on-surface">
              {order.status === 'PENDING_PAYMENT' && 'Vui lòng hoàn tất thanh toán trực tuyến để đơn hàng được xác nhận.'}
              {order.status === 'PENDING_CONFIRMATION' && 'Đơn hàng đang chờ nhân viên FURNI STUDIO xác nhận.'}
              {order.status === 'DELIVERED' && (latestPayment?.status === 'PAID'
                ? 'Đơn hàng đã được giao. Hãy xác nhận nếu bạn đã nhận đủ sản phẩm.'
                : 'Đơn hàng đã được giao. Cửa hàng cần ghi nhận thanh toán trước khi bạn xác nhận đã nhận hàng.')}
            </div>
            <div className="flex flex-wrap gap-2">
              {order.status === 'PENDING_PAYMENT' && (
                <button type="button" className="btn" disabled={busy} onClick={handlePay}>
                  Thanh toán VNPay ngay
                </button>
              )}
              {order.status === 'DELIVERED' && (
                <button type="button" className="btn" disabled={busy || latestPayment?.status !== 'PAID'} onClick={handleConfirmReceipt}>
                  {busy ? <ActionSpinner>Đang xác nhận nhận hàng...</ActionSpinner> : 'Đã nhận được hàng'}
                </button>
              )}
              {['PENDING_PAYMENT', 'PENDING_CONFIRMATION'].includes(order.status) && !showCancelBox && (
                <button
                  type="button"
                  className="btn btn-outline text-error border-outline-variant hover:border-error"
                  disabled={busy}
                  onClick={() => setShowCancelBox(true)}
                >
                  Hủy đơn hàng
                </button>
              )}
            </div>
          </div>

          {showCancelBox && (
            <form onSubmit={handleCancel} className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-outline-variant">
              <input
                className="input flex-1"
                placeholder="Lý do hủy đơn (không bắt buộc)..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
              <button type="submit" className="btn btn-outline text-error border-error" disabled={busy}>
                Xác nhận hủy đơn
              </button>
              <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setShowCancelBox(false)}>
                Đóng
              </button>
            </form>
          )}
        </div>
      )}

      {/* Shipping & Payment Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        <div className="card flex flex-col gap-2">
          <h2 className="font-headline text-headline-sm m-0">Địa chỉ nhận hàng</h2>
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
          <h2 className="font-headline text-headline-sm m-0">Vận chuyển &amp; Thanh toán</h2>
          <div className="flex flex-col gap-1 text-body-md">
            <div>
              <span className="text-on-surface-variant">Thanh toán: </span>
              <span>{PAYMENT_METHOD_LABELS[order.payment_method] || order.payment_method}</span>
              {latestPayment && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-surface-container-low text-body-sm">
                  {PAYMENT_STATUS_LABELS[latestPayment.status] || latestPayment.status}
                </span>
              )}
            </div>
            <div>
              <span className="text-on-surface-variant">Giao hàng: </span>
              <span>{SHIPPING_METHOD_LABELS[order.shipping_method] || order.shipping_method}</span>
            </div>
            {order.shipment && (
              <div className="text-body-sm text-on-surface-variant">
                Đơn vị: <strong className="text-on-surface">{order.shipment.carrier || 'Đang cập nhật'}</strong>
                {' · '}Mã vận đơn:{' '}
                <strong className="text-on-surface tabular-nums">{order.shipment.tracking_code || 'Chưa có'}</strong>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Items & Totals */}
      <div className="card flex flex-col gap-gutter-md">
        <h2 className="font-headline text-headline-sm m-0">Sản phẩm trong đơn</h2>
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
              {order.items.map((item) => {
                const snap = parseJsonField(item.variant_snapshot);
                const lineTotal = Number(item.unit_price) * Number(item.quantity);
                const imgUrl = getProductImageUrl(item.image_public_id, item.image_version);
                return (
                  <tr key={item.id}>
                    <td>
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <img
                          src={imgUrl}
                          alt={item.name_snapshot}
                          className="w-12 h-12 rounded object-cover border border-outline-variant bg-surface-container-low shrink-0"
                        />
                        <span className="font-medium text-on-surface">{item.name_snapshot}</span>
                      </div>
                    </td>
                    <td className="text-on-surface-variant tabular-nums">{item.sku_snapshot}</td>
                    <td className="text-body-sm text-on-surface-variant">
                      {snap ? [snap.color, snap.material, snap.dimensions].filter(Boolean).join(' · ') : '—'}
                    </td>
                    <td className="text-right tabular-nums">{item.quantity}</td>
                    <td className="text-right tabular-nums">{formatVnd(item.unit_price)}</td>
                    <td className="text-right tabular-nums font-medium">{formatVnd(lineTotal)}</td>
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

      {refunds.length > 0 && (
        <section id="refunds" className="card space-y-4 scroll-mt-24" aria-label="Hoàn tiền">
          <h2 className="font-headline text-headline-sm">Hoàn tiền chuyển khoản</h2>
          {refunds.map((refund) => (
            <div key={refund.id} className="rounded-md border border-outline-variant p-4 space-y-3">
              <p className="font-medium">
                Khoản hoàn #{refund.id} · {REFUND_STATUS_LABELS[refund.status] || refund.status}
              </p>
              <p className="text-body-sm">
                Tiền hàng: {formatVnd(refund.gross_amount ?? refund.amount)} · Phí trả hàng: {formatVnd(refund.fee_amount || 0)} · Thực nhận:{' '}
                <strong>{formatVnd(refund.amount)}</strong>
              </p>
              {refund.bank_account_last4 && (
                <p className="text-body-sm">
                  Chuyển tới: {refund.bank_name} ····{refund.bank_account_last4} · {refund.beneficiary_name}
                </p>
              )}
              {refund.status === 'COMPLETED' && <RefundComplaint refund={refund} />}
              {refund.status === 'PENDING' && (
                <p className="text-body-sm">Vui lòng cung cấp tài khoản để nhận khoản hoàn này.</p>
              )}
              {['PENDING', 'READY_TO_TRANSFER'].includes(refund.status) && (
                <button type="button" className="btn btn-outline" onClick={() => setBankModalId(refund.id)}>
                  {refund.bank_account_last4 ? 'Đổi tài khoản nhận tiền' : 'Cung cấp tài khoản nhận tiền'}
                </button>
              )}
              {bankModalId === refund.id && (
                <OrderDialog
                  title="Tài khoản nhận tiền hoàn"
                  subtitle={`Khoản hoàn #${refund.id} · ${formatVnd(refund.amount)}`}
                  onClose={() => setBankModalId(null)}
                >
                  <form className="flex flex-col gap-4" onSubmit={(event) => saveBankDetails(event, refund.id)}>
                    <BankAccountFields
                      value={bankDraft[refund.id] || {}}
                      onChange={(value) => setBankDraft((previous) => ({ ...previous, [refund.id]: value }))}
                    />
                    <button type="submit" className="btn self-end" disabled={busy}>
                      Lưu tài khoản nhận tiền
                    </button>
                  </form>
                </OrderDialog>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Existing Return Requests */}
      {order.returns?.length > 0 && (
        <div className="card flex flex-col gap-gutter-sm">
          <h2 className="font-headline text-headline-sm m-0">Yêu cầu trả hàng đã gửi</h2>
          <div className="flex flex-col gap-2">
            {order.returns.map((ret) => {
              const rMeta = getStatusMeta(ret.status, RETURN_STATUS_META);
              return (
                <div key={ret.id} className="p-3 rounded border border-outline-variant flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-title text-label-lg">Yêu cầu #{ret.id}</span>
                    <p className="m-0 text-body-sm text-on-surface-variant mt-0.5">{ret.reason}</p>
                    {ret.refund_bank_account_last4 && <p className="mb-0 mt-1 text-body-sm text-on-surface-variant">Nhận tiền tại: {ret.refund_bank_name} ·•••• {ret.refund_bank_account_last4} · {ret.refund_beneficiary_name}</p>}
                    {ret.pickup_carrier && <p className="mb-0 mt-1 text-body-sm text-on-surface-variant">Vận chuyển trả hàng: {ret.pickup_carrier} · Mã vận đơn: {ret.pickup_tracking_code}</p>}
                    {ret.pickup_failure_reason && <p className="mb-0 mt-1 text-body-sm text-error">Chưa lấy được hàng: {ret.pickup_failure_reason}</p>}
                    {ret.decision_note && <p className="mb-0 mt-1 text-body-sm"><strong>Phản hồi xử lý:</strong> {ret.decision_note}</p>}
                    {ret.inspection_note && <p className="mb-0 mt-1 text-body-sm"><strong>Tình trạng hàng đã nhận:</strong> {ret.inspection_note}</p>}
                    <AuthenticatedImages images={ret.images || []} />
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${rMeta.badgeClass}`}>
                    {rMeta.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Request Return Form */}
      {['DELIVERED', 'COMPLETED'].includes(order.status) && canReturn && (
        <div className="card flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="m-0 font-title text-title-md">Cần trả hàng hoặc hoàn tiền?</h2>
            <p className="mb-0 mt-1 text-body-sm text-on-surface-variant">
              Chọn sản phẩm, gửi ảnh tình trạng hàng và cung cấp tài khoản để nhận tiền hoàn.
            </p>
          </div>
          <button type="button" className="btn" onClick={() => setReturnOpen(true)}>
            Tạo yêu cầu trả hàng
          </button>
        </div>
      )}
      {returnOpen && (
        <OrderDialog
          title="Yêu cầu trả hàng & hoàn tiền"
          subtitle={`Đơn hàng ${order.code} · Chọn sản phẩm và số lượng cần trả`}
          wide
          onClose={() => {
            if (!busy) setReturnOpen(false);
          }}
        >
        <form className="flex flex-col gap-gutter-md" onSubmit={requestReturn}>
          <div className="border-b border-outline-variant pb-3">
            <h2 className="font-headline text-headline-sm m-0">Yêu cầu trả hàng / hoàn tiền</h2>
            <p className="muted m-0 mt-1">Gửi yêu cầu hoàn trả đối với các sản phẩm trong đơn hàng {order.code}.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            {order.items.map((item) => {
              const imgUrl = getProductImageUrl(item.image_public_id, item.image_version);
              const remaining = returnableQuantity(item);
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3 p-3 rounded-md border border-outline-variant bg-surface-container-lowest"
                >
                  <img
                    src={imgUrl}
                    alt={item.name_snapshot}
                    className="w-12 h-12 rounded object-cover border border-outline-variant bg-surface-container-low shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-body-md truncate">{item.name_snapshot}</div>
                    <div className="text-body-sm text-on-surface-variant">
                      {item.sku_snapshot} · Còn có thể trả: {remaining}/{item.quantity}
                    </div>
                  </div>
                  <label className="ml-auto shrink-0 text-body-sm text-on-surface-variant">Trả
                    <input className="input ml-2 w-16 text-center" type="number" min="0" max={remaining} disabled={!remaining} value={returnQuantities[item.id] ?? 0} onChange={(event) => setReturnQuantities((previous) => ({ ...previous, [item.id]: event.target.value }))} />
                  </label>
                </div>
              );
            })}
          </div>
          <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface">
            <span>Nguyên nhân trả hàng</span>
            <select className="input" value={returnReasonCategory} onChange={(e) => { setReturnReasonCategory(e.target.value); setFeeAccepted(false); }}>
              {RETURN_REASONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <p className="rounded-lg bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
            Tạm tính theo số lượng đã chọn: {formatVnd(returnGoodsEstimate)} − phí {formatVnd(returnFeeEstimate)} ={' '}
            <strong className="text-primary">{formatVnd(returnGoodsEstimate - returnFeeEstimate)}</strong> hoàn lại. Số tiền chính thức được xác nhận sau khi kiểm tra hàng.
          </p>
          {customerReason && (
            <label className="flex items-center gap-2 text-body-sm">
              <input
                type="checkbox"
                required
                checked={feeAccepted}
                onChange={(e) => setFeeAccepted(e.target.checked)}
              />
              Tôi đã xem mức phí {customerFeePercent}% nếu yêu cầu được xác định là đổi ý hoặc do nhu cầu cá nhân. Nếu lỗi thuộc cửa hàng, phí này sẽ không áp dụng.
            </label>
          )}
          <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface">
            <span>Chi tiết tình trạng {returnReasonCategory === 'OTHER' ? '(bắt buộc, ít nhất 10 ký tự)' : '(nếu cần bổ sung)'}</span>
            <textarea
              className="input w-full h-auto min-h-[96px] py-2.5 resize-y"
              rows={3}
              minLength={returnReasonCategory === 'OTHER' ? 10 : undefined}
              required={returnReasonCategory === 'OTHER'}
              placeholder="Mô tả tình trạng sản phẩm hoặc lý do hoàn trả..."
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
            />
          </label>
          <ImagePicker files={returnImages} onChange={setReturnImages} required disabled={busy} />
          <fieldset className="rounded-xl border border-outline-variant p-4">
            <legend className="px-1 font-title text-title-md">Tài khoản nhận tiền hoàn</legend>
            <p className="mt-0 text-body-sm text-on-surface-variant">Điền đúng ngân hàng, số tài khoản và tên chủ tài khoản. Sau khi cửa hàng nhận hàng hoàn và xác định số tiền, nhân viên sẽ dùng thông tin này để chuyển khoản. Bạn có thể khiếu nại nếu hệ thống báo hoàn tiền thành công mà chưa nhận được.</p>
            <BankAccountFields value={refundBank} onChange={setRefundBank} />
          </fieldset>
          <div className="flex justify-end">
            <button className="btn btn-outline" disabled={busy}>
              {busy ? <ActionSpinner>Đang tải ảnh và gửi yêu cầu...</ActionSpinner> : 'Gửi yêu cầu trả hàng'}
            </button>
          </div>
        </form>
      </OrderDialog>
      )}

      {/* Review Form & Submitted Reviews */}
      {hasActiveReturn && order.status === 'COMPLETED' && (
        <div className="card text-body-sm text-on-surface-variant">
          Đơn hàng có yêu cầu trả hàng. Đánh giá đã đăng vẫn hiển thị trên sản phẩm; bạn có thể{' '}
          <Link to="/returns" className="text-primary underline">theo dõi trả hàng và hoàn tiền</Link>.
        </div>
      )}
      {order.status === 'COMPLETED' && !hasActiveReturn && (
        <div id="review" className="card flex flex-col gap-gutter-md">
          <div className="border-b border-outline-variant pb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm m-0">Đánh giá đơn hàng &amp; sản phẩm</h2>
            {order.reviews?.length > 0 && (
              <span className="font-label text-label-sm text-on-surface-variant">
                Đã đánh giá {order.reviews.length}/{order.items.length} sản phẩm
              </span>
            )}
          </div>

          {order.reviews?.length > 0 && (
            <div className="flex flex-col gap-2">
              {order.reviews.map((rev) => {
                const itemObj = (order.items || []).find((i) => String(i.id) === String(rev.order_item_id));
                return (
                  <div
                    key={rev.order_item_id}
                    className="p-3 rounded-md border border-outline-variant bg-surface-container-low/50 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-title text-label-lg text-on-surface">
                        {itemObj?.name_snapshot || `Sản phẩm #${rev.order_item_id}`}
                      </div>
                      <div className="text-body-sm text-primary">
                        {'★'.repeat(Number(rev.rating || 5))} ({rev.rating} sao)
                      </div>
                      {!!rev.images?.length && <div className="flex flex-wrap gap-2 mt-2">{rev.images.map((image) =>
                        <img key={image.id} src={getProductImageUrl(image.public_id, image.version)} alt="Ảnh đánh giá" className="h-20 w-20 rounded object-cover" />
                      )}</div>}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label text-label-sm">
                      {rev.status === 'PUBLISHED' ? 'Đã đăng' : rev.status === 'REJECTED' ? 'Đã ẩn' : 'Đang cập nhật'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {unreviewedItems.length === 0 ? (
            <p className="muted m-0">Bạn đã đánh giá tất cả sản phẩm trong đơn hàng này. Cảm ơn phản hồi của bạn!</p>
          ) : (
            <div className="flex flex-col gap-3">
              {unreviewedItems.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant p-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={getProductImageUrl(item.image_public_id, item.image_version)}
                      alt=""
                      className="h-12 w-12 rounded-lg object-cover"
                    />
                    <span className="font-medium">{item.name_snapshot}</span>
                  </div>
                  <button type="button" className="btn btn-outline" onClick={() => setReviewItemId(String(item.id))}>
                    Viết đánh giá
                  </button>
                </div>
              ))}
            </div>
          )}
          {reviewItemId && (
            <OrderDialog
              title="Đánh giá sản phẩm"
              subtitle="Chia sẻ trải nghiệm và hình ảnh thực tế của bạn"
              onClose={() => {
                if (!busy) setReviewItemId(null);
              }}
            >
            <div className="flex flex-col gap-gutter-md">
              {unreviewedItems.filter((item) => String(item.id) === reviewItemId).map((item) => {
                const draft = reviewDrafts[item.id] || { rating: 5, content: '' };
                const imgUrl = getProductImageUrl(item.image_public_id, item.image_version);
                return (
                  <div
                    key={item.id}
                    className="p-gutter-md rounded-md border border-outline-variant bg-surface-container-lowest flex flex-col gap-gutter-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={imgUrl}
                          alt={item.name_snapshot}
                          className="w-12 h-12 rounded object-cover border border-outline-variant bg-surface-container-low shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-title text-title-md text-on-surface truncate">
                            {item.name_snapshot}
                          </div>
                          <div className="text-body-sm text-on-surface-variant">
                            SKU: {item.sku_snapshot} · SL: {item.quantity}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => {
                          const active = Number(draft.rating) >= n;
                          return (
                            <button
                              key={n}
                              type="button"
                              onClick={() =>
                                setReviewDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: { ...draft, rating: n },
                                }))
                              }
                              aria-label={`${n} sao`}
                              className="p-0.5 cursor-pointer transition-transform hover:scale-110"
                            >
                              <span
                                className={`material-symbols-outlined text-[24px] ${
                                  active ? 'text-primary' : 'text-outline-variant'
                                }`}
                                style={{ fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0" }}
                                aria-hidden="true"
                              >
                                star
                              </span>
                            </button>
                          );
                        })}
                        <span className="ml-1.5 text-body-sm text-on-surface-variant">({draft.rating} sao)</span>
                      </div>
                    </div>

                    <textarea
                      className="input w-full h-auto min-h-[88px] py-2.5 resize-y"
                      rows={3}
                      placeholder="Chia sẻ trải nghiệm sử dụng chất liệu, độ hoàn thiện và dịch vụ giao hàng (tối thiểu 10 ký tự)..."
                      value={draft.content}
                      onChange={(e) =>
                        setReviewDrafts((prev) => ({
                          ...prev,
                          [item.id]: { ...draft, content: e.target.value },
                        }))
                      }
                    />

                    <ImagePicker files={draft.files || []} disabled={busy} onChange={(files) => setReviewDrafts((prev) => ({
                      ...prev, [item.id]: { ...draft, files },
                    }))} />

                    <div className="flex justify-end">
                      <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={() => submitItemReview(item.id)}
                      >
                        {busy ? <ActionSpinner>Đang tải ảnh và đăng đánh giá...</ActionSpinner> : 'Gửi đánh giá'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </OrderDialog>
          )}
        </div>
      )}

      {/* Order Status History */}
      <div className="card flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-headline-sm m-0">Lịch sử trạng thái đơn hàng</h2>
        <OrderActivityTimeline activity={order.activity || order.history} />
      </div>
    </section>
  );
}
