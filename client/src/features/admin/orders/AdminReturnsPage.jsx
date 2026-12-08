import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../app/AuthContext.jsx';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest, formatVnd } from '../../../services/api.js';
import { AuthenticatedImages } from '../../orders/components/AttachedImages.jsx';
import { OrderDialog } from '../../orders/components/OrderDialog.jsx';
import { getStatusMeta, REFUND_STATUS_LABELS, RETURN_STATUS_META } from '../../orders/orderLabels.js';
import { canAccess } from '../adminAccess.js';
import { AdminPagination } from '../components/AdminPagination.jsx';
import { AdminPageHeader, EmptyState, StatCard, StatusBadge } from '../components/AdminUi.jsx';
import * as api from './admin-orders.api.js';

const REASONS = {
  DAMAGED: 'Hư hại khi nhận',
  DEFECTIVE: 'Sản phẩm bị lỗi',
  NOT_AS_DESCRIBED: 'Không đúng mô tả',
  CHANGED_MIND: 'Đổi ý không mua',
  OTHER: 'Lý do khác',
};

const STEPS = ['REQUESTED', 'APPROVED', 'PICKUP_REQUESTED', 'PICKED_UP', 'RECEIVED', 'RESOLVED'];
const STEP_LABELS = ['Tiếp nhận', 'Đã duyệt', 'Đến lấy hàng', 'Đã lấy hàng', 'Đã nhận hàng', 'Hoàn tất'];

const ACTION_BUTTON_LABEL = {
  REQUESTED: 'Duyệt / Từ chối',
  APPROVED: 'Điều phối lấy hàng',
  PICKUP_REQUESTED: 'Xác nhận lấy hàng',
  PICKUP_FAILED: 'Đặt lịch lấy lại',
  PICKED_UP: 'Kiểm nhận & hoàn tiền',
  RECEIVED: 'Xem / Hoàn tất',
};

/**
 * Hiển thị thông báo lỗi inline ngay dưới trường nhập liệu.
 */
const FieldError = ({ message }) =>
  message ? (
    <p className="m-0 mt-1 text-body-sm text-error" role="alert">
      {message}
    </p>
  ) : null;

/**
 * Trang xử lý yêu cầu trả hàng và chuyển khoản hoàn tiền theo quy trình từng bước:
 * duyệt hồ sơ -> điều phối lấy hàng -> kiểm nhận nhập kho -> chuyển khoản hoàn tiền.
 */
export function AdminReturnsPage() {
  const { user } = useAuth();
  const canReviewReturns = canAccess(user, ['returns.manage', 'returns.review']);
  const canHandlePickup = canAccess(user, ['returns.manage', 'returns.pickup']);
  const canReceiveReturns = canAccess(user, ['returns.manage', 'returns.receive']);
  const canViewOrders = canAccess(user, 'orders.manage');
  const notify = useNotification();

  const [canManageRefunds, setCanManageRefunds] = useState(() => canAccess(user, 'payments.manage'));
  const [returns, setReturns] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [returnPage, setReturnPage] = useState(1);
  const [refundPage, setRefundPage] = useState(1);
  const [returnTotal, setReturnTotal] = useState(0);
  const [refundTotal, setRefundTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [caseDetail, setCaseDetail] = useState(null);
  const [caseError, setCaseError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [reasonCode, setReasonCode] = useState('STORE_FAULT');
  const [note, setNote] = useState('');
  const [carrier, setCarrier] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [restock, setRestock] = useState({});
  const [receivedConfirmed, setReceivedConfirmed] = useState(false);
  const [codCollectedConfirmed, setCodCollectedConfirmed] = useState(false);

  const [refundModal, setRefundModal] = useState(null);
  const [refundError, setRefundError] = useState('');

  const invalidRestock = caseDetail?.items?.some((item) => {
    const quantity = Number(restock[item.order_item_id] ?? 0);
    return !Number.isInteger(quantity) || quantity < 0 || quantity > Number(item.quantity);
  });

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [retResult, refResult] = await Promise.allSettled([
        api.fetchAdminReturns(returnPage),
        canManageRefunds ? api.fetchAdminRefunds(refundPage) : Promise.resolve(null),
      ]);
      if (retResult.status === 'fulfilled') {
        setReturns(retResult.value.data || []);
        setReturnTotal(retResult.value.meta?.total ?? 0);
      }
      if (refResult.status === 'fulfilled' && refResult.value) {
        setRefunds(refResult.value.data || []);
        setRefundTotal(refResult.value.meta?.total ?? 0);
      }
      // Nếu tài khoản không có quyền xem hoàn tiền thì ẩn bảng chuyển khoản thay vì báo lỗi.
      if (refResult.status === 'rejected' && refResult.reason.status === 403) {
        setCanManageRefunds(false);
      }
      const failures = [retResult, refResult].filter(
        (result) => result.status === 'rejected' && !(result === refResult && result.reason.status === 403)
      );
      if (failures.length) setError(failures.map((result) => result.reason.message).join('; '));
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [returnPage, refundPage, canManageRefunds]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredReturns = useMemo(() => {
    if (!statusFilter) return returns;
    return returns.filter((r) => r.status === statusFilter);
  }, [returns, statusFilter]);

  const pendingReviewCount = returns.filter((r) => r.status === 'REQUESTED').length;
  const inTransitCount = returns.filter((r) => ['APPROVED', 'PICKUP_REQUESTED', 'PICKUP_FAILED', 'PICKED_UP'].includes(r.status)).length;
  const readyRefundCount = refunds.filter((r) => ['READY_TO_TRANSFER', 'TRANSFER_RECORDED'].includes(r.status)).length;

  async function openCase(id) {
    setBusy(true);
    setCaseError('');
    try {
      const detail = (await api.fetchAdminReturnDetail(id)).data;
      setCaseDetail(detail);
      setFieldErrors({});
      setReasonCode(detail.reason_code === 'CUSTOMER_REASON' ? 'CUSTOMER_REASON' : 'STORE_FAULT');
      setNote('');
      setCarrier(detail.pickup_carrier || '');
      setTrackingCode(detail.pickup_tracking_code || '');
      setReceivedConfirmed(false);
      setCodCollectedConfirmed(false);
      setRestock(Object.fromEntries((detail.items || []).map((item) => [String(item.order_item_id), Number(item.quantity)])));
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  function clearFieldError(key) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function validateCaseAction(status) {
    const errs = {};
    const trimmedNote = note.trim();
    if (status === 'REJECTED' && trimmedNote.length < 10) {
      errs.note = 'Vui lòng nhập lý do từ chối (tối thiểu 10 ký tự).';
    }
    if (status === 'PICKUP_REQUESTED') {
      if (carrier.trim().length < 2) errs.carrier = 'Vui lòng nhập tên đơn vị vận chuyển (tối thiểu 2 ký tự).';
      if (trackingCode.trim().length < 4) errs.trackingCode = 'Vui lòng nhập mã vận đơn hợp lệ (tối thiểu 4 ký tự).';
    }
    if (['PICKED_UP', 'PICKUP_FAILED'].includes(status) && trimmedNote.length < 10) {
      errs.note = status === 'PICKUP_FAILED'
        ? 'Vui lòng nêu rõ lý do lấy hàng chưa thành công (tối thiểu 10 ký tự).'
        : 'Vui lòng nhập ghi chú bàn giao / xác nhận (tối thiểu 10 ký tự).';
    }
    if (status === 'RECEIVED') {
      if (invalidRestock) errs.restock = 'Số lượng nhập kho phải là số nguyên từ 0 đến số lượng khách trả.';
      if (trimmedNote.length < 10) errs.note = 'Vui lòng ghi biên bản kiểm tra hàng nhận (tối thiểu 10 ký tự).';
      if (!receivedConfirmed) errs.receivedConfirmed = 'Vui lòng tích xác nhận đã nhận và kiểm đếm hàng hoàn thực tế.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function updateCase(status) {
    if (!caseDetail) return;
    if (!validateCaseAction(status)) return;
    setBusy(true);
    setCaseError('');
    try {
      const body = { status, note: note.trim() };
      if (status === 'APPROVED') body.reasonCode = reasonCode;
      if (status === 'PICKUP_REQUESTED') {
        body.carrier = carrier.trim();
        body.trackingCode = trackingCode.trim();
      }
      if (status === 'RECEIVED') {
        body.restock = caseDetail.items.map((item) => ({
          orderItemId: String(item.order_item_id),
          quantity: Number(restock[item.order_item_id] ?? 0),
        }));
      }
      await api.updateAdminReturn(caseDetail.id, body);
      window.dispatchEvent(new Event('admin:work-queue-updated'));
      // Nếu kiểm nhận xong và phát sinh khoản hoàn sẵn sàng chuyển, mở ngay modal chuyển khoản.
      if (status === 'RECEIVED' && canManageRefunds) {
        const updated = (await api.fetchAdminReturnDetail(caseDetail.id)).data;
        if (updated.refund?.status === 'READY_TO_TRANSFER') {
          setCaseDetail(null);
          await load({ silent: true });
          await openTransfer(updated.refund);
          return;
        }
      }
      notify?.success(`Đã cập nhật yêu cầu trả hàng #${caseDetail.id}.`);
      setCaseDetail(null);
      await load({ silent: true });
    } catch (err) {
      setCaseError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmCodCollection() {
    if (!caseDetail || busy) return;
    if (!codCollectedConfirmed) {
      setFieldErrors((prev) => ({ ...prev, codCollectedConfirmed: 'Vui lòng tích xác nhận đã thực nhận tiền COD trước khi tiếp tục.' }));
      return;
    }
    setBusy(true);
    setCaseError('');
    try {
      await api.collectAdminCod(caseDetail.order_id);
      setCaseDetail((await api.fetchAdminReturnDetail(caseDetail.id)).data);
      setCodCollectedConfirmed(false);
      notify?.success('Đã ghi nhận tiền COD thực tế. Có thể kiểm nhận hàng và tính tiền hoàn.');
      await load({ silent: true });
    } catch (err) {
      setCaseError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function openTransfer(refund, verify = false, readOnly = false) {
    setBusy(true);
    setRefundError('');
    try {
      let bank = null;
      if (refund.bank_account_last4) {
        bank = (await api.fetchRefundBankDetails(refund.id)).data;
      }
      setRefundModal({ refund, bank, reference: verify || readOnly ? refund.external_ref || '' : '', checked: false, verify, readOnly });
      setFieldErrors({});
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitTransfer(event) {
    event.preventDefault();
    if (!refundModal) return;
    const errs = {};
    if (refundModal.reference.trim().length < 4) {
      errs.reference = 'Vui lòng nhập mã giao dịch chuyển khoản (tối thiểu 4 ký tự).';
    }
    if (!refundModal.checked) {
      errs.refundChecked = 'Vui lòng tích xác nhận đã chuyển khoản đúng số tiền và tài khoản trên.';
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setBusy(true);
    setRefundError('');
    try {
      if (refundModal.verify) {
        await api.verifyAdminRefund(refundModal.refund.id, refundModal.reference.trim());
      } else {
        await api.recordAdminRefundTransfer(refundModal.refund.id, refundModal.reference.trim(), refundModal.bank.fingerprint);
      }
      window.dispatchEvent(new Event('admin:work-queue-updated'));
      notify?.success(refundModal.verify ? 'Đã hoàn tất khoản hoàn trước đó.' : 'Đã ghi nhận chuyển khoản và hoàn tất hoàn tiền.');
      setRefundModal(null);
      await load({ silent: true });
    } catch (err) {
      setRefundError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  const trimmedNoteLen = note.trim().length;

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Hậu mãi & hoàn tiền"
        title="Trả hàng & hoàn tiền"
        subtitle="Duyệt hồ sơ, điều phối lấy hàng, kiểm nhận nhập kho và xác nhận chuyển khoản hoàn tiền theo từng bước."
        actions={
          <div className="flex gap-2">
            {canViewOrders && (
              <Link className="btn btn-outline" to="/admin/orders">
                Đơn đặt hàng
              </Link>
            )}
            <button type="button" className="btn btn-outline" disabled={loading} onClick={() => load()}>
              Làm mới
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <StatCard icon="assignment_return" label="Tổng hồ sơ trả hàng" value={returnTotal} tone="primary" />
        <StatCard icon="pending_actions" label="Chờ duyệt / Đang xử lý (trang này)" value={pendingReviewCount + inTransitCount} tone="warning" />
        <StatCard icon="account_balance_wallet" label="Chờ chuyển khoản (trang này)" value={readyRefundCount} tone="success" />
      </div>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {/* Danh sách yêu cầu trả hàng */}
      <div className="card overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant px-5 py-4">
          <div>
            <h2 className="m-0 font-title text-title-md">Yêu cầu trả hàng</h2>
            <p className="m-0 mt-1 text-body-sm text-on-surface-variant">
              {returnTotal} hồ sơ · Nhấn nút xử lý tương ứng ở từng dòng để thao tác nhanh theo bước hiện tại.
            </p>
          </div>
          <select
            className="input"
            aria-label="Lọc theo trạng thái trả hàng"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Tất cả trạng thái (trang này)</option>
            {Object.entries(RETURN_STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>{meta.label}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="table">
            <thead className="bg-surface-container-low/60">
              <tr>
                <th>Yêu cầu</th>
                <th>Đơn hàng / Khách hàng</th>
                <th>Nguyên nhân</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-on-surface-variant">Đang tải dữ liệu...</td>
                </tr>
              ) : filteredReturns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-on-surface-variant">Chưa có yêu cầu trả hàng phù hợp.</td>
                </tr>
              ) : (
                filteredReturns.map((request) => {
                  const status = getStatusMeta(request.status, RETURN_STATUS_META);
                  const actionLabel = ACTION_BUTTON_LABEL[request.status] || 'Xem hồ sơ';
                  const isPendingAction = ['REQUESTED', 'APPROVED', 'PICKUP_REQUESTED', 'PICKUP_FAILED', 'PICKED_UP'].includes(request.status);
                  return (
                    <tr key={request.id}>
                      <td className="tabular-nums font-medium">
                        #{request.id}
                        <span className="block text-body-sm font-normal text-on-surface-variant">
                          {new Date(request.created_at).toLocaleDateString('vi-VN')}
                        </span>
                      </td>
                      <td>
                        {canViewOrders ? (
                          <Link className="font-medium text-primary hover:underline" to={`/admin/orders/${request.order_id}`}>
                            {request.order_code || `#${request.order_id}`}
                          </Link>
                        ) : (
                          <strong>{request.order_code || `#${request.order_id}`}</strong>
                        )}
                        <span className="block text-body-sm text-on-surface-variant">{request.customer_name}</span>
                      </td>
                      <td>
                        <span className="font-medium">{REASONS[request.reason_category] || 'Yêu cầu trước đây'}</span>
                        <span className="block max-w-xs truncate text-body-sm text-on-surface-variant" title={request.reason}>
                          {request.reason}
                        </span>
                      </td>
                      <td>
                        <span className={`rounded-full px-2.5 py-1 text-label-sm ${status.badgeClass}`}>{status.label}</span>
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            className="btn btn-outline h-8 px-3"
                            disabled={busy}
                            onClick={() => openCase(request.id)}
                          >
                            Xem chi tiết
                          </button>
                          {isPendingAction && (
                            <button
                              type="button"
                              className="btn h-8 px-3"
                              disabled={busy}
                              onClick={() => openCase(request.id)}
                            >
                              {actionLabel}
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
        <div className="px-gutter-md border-t border-outline-variant">
          <AdminPagination page={returnPage} total={returnTotal} loading={loading} onPageChange={setReturnPage} />
        </div>
      </div>

      {/* Danh sách chuyển khoản hoàn tiền */}
      {!canManageRefunds ? (
        <p className="m-0 text-body-sm text-on-surface-variant" role="status">
          Phần chuyển khoản hoàn tiền chỉ dành cho nhân viên có quyền quản lý thanh toán.
        </p>
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="border-b border-outline-variant px-5 py-4">
            <h2 className="m-0 font-title text-title-md">Chuyển khoản hoàn tiền</h2>
            <p className="mb-0 mt-1 text-body-sm text-on-surface-variant">
              {refundTotal} khoản hoàn · Chuyển khoản tới tài khoản khách đã cung cấp và ghi nhận mã giao dịch để hoàn tất.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead className="bg-surface-container-low/60">
                <tr>
                  <th>Khoản hoàn</th>
                  <th>Đơn hàng</th>
                  <th>Tiền hàng / Phí / Thực nhận</th>
                  <th>Tài khoản nhận</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-on-surface-variant">Đang tải dữ liệu...</td>
                  </tr>
                ) : refunds.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-on-surface-variant">Chưa có khoản hoàn tiền.</td>
                  </tr>
                ) : (
                  refunds.map((refund) => (
                    <tr key={refund.id}>
                      <td className="tabular-nums font-medium">
                        #{refund.id}
                        {refund.return_id && (
                          <button
                            type="button"
                            className="block text-body-sm font-normal text-primary hover:underline cursor-pointer"
                            onClick={() => openCase(refund.return_id)}
                          >
                            Hồ sơ trả #{refund.return_id}
                          </button>
                        )}
                      </td>
                      <td>
                        <span className="font-medium">{refund.order_code}</span>
                        <span className="block text-body-sm text-on-surface-variant">
                          {refund.provider?.toLowerCase() === 'cod' ? 'Thanh toán khi nhận hàng' : 'VNPay'}
                        </span>
                      </td>
                      <td className="tabular-nums text-body-sm">
                        {formatVnd(refund.gross_amount ?? refund.amount)}{' '}
                        <span className="text-on-surface-variant">− {formatVnd(refund.fee_amount || 0)}</span>
                        <strong className="block text-primary">{formatVnd(refund.amount)}</strong>
                      </td>
                      <td className="text-body-sm">
                        {refund.bank_account_last4 ? (
                          <>
                            {refund.bank_name}
                            <span className="block">•••• {refund.bank_account_last4} · {refund.beneficiary_name}</span>
                          </>
                        ) : (
                          'Chưa cung cấp'
                        )}
                      </td>
                      <td>
                        <StatusBadge tone={refund.status === 'COMPLETED' ? 'success' : 'warning'}>
                          {REFUND_STATUS_LABELS[refund.status] || refund.status}
                        </StatusBadge>
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-2 justify-end">
                          {refund.return_id && (
                            <button
                              type="button"
                              className="btn btn-outline h-8 px-3"
                              disabled={busy}
                              onClick={() => openCase(refund.return_id)}
                            >
                              Xem chi tiết
                            </button>
                          )}
                          {!refund.return_id && (
                            <button
                              type="button"
                              className="btn btn-outline h-8 px-3"
                              disabled={busy}
                              onClick={() => openTransfer(refund, false, true)}
                            >
                              Xem chi tiết
                            </button>
                          )}
                          {refund.status === 'READY_TO_TRANSFER' && (
                            <button type="button" className="btn h-8 px-3" disabled={busy} onClick={() => openTransfer(refund)}>
                              Ghi nhận chuyển khoản
                            </button>
                          )}
                          {refund.status === 'TRANSFER_RECORDED' && (
                            <button type="button" className="btn h-8 px-3" disabled={busy} onClick={() => openTransfer(refund, true)}>
                              Hoàn tất khoản đã chuyển
                            </button>
                          )}
                          {refund.status === 'PENDING' && (
                            <span className="text-body-sm text-on-surface-variant">Đang chờ khách</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-gutter-md border-t border-outline-variant">
            <AdminPagination page={refundPage} total={refundTotal} loading={loading} onPageChange={setRefundPage} />
          </div>
        </div>
      )}

      {/* Modal xử lý hồ sơ trả hàng */}
      {caseDetail && (
        <OrderDialog
          wide
          title={`Hồ sơ trả hàng #${caseDetail.id}`}
          subtitle={`Đơn ${caseDetail.order_code || `#${caseDetail.order_id}`} · ${getStatusMeta(caseDetail.status, RETURN_STATUS_META).label}`}
          onClose={() => { if (!busy) setCaseDetail(null); }}
        >
          <div className="flex flex-col gap-5">
            {caseError && <p className="error-text m-0" role="alert">{caseError}</p>}

            {/* Thanh tiến trình */}
            <div className="grid grid-cols-2 gap-1.5 text-center text-label-sm sm:grid-cols-3 lg:grid-cols-6">
              {STEPS.map((step, index) => {
                const activeIdx = caseDetail.status === 'PICKUP_FAILED' ? 2 : STEPS.indexOf(caseDetail.status);
                const passed = caseDetail.status !== 'REJECTED' && activeIdx >= index;
                return (
                  <span
                    key={step}
                    className={`rounded-lg px-2 py-2 font-label ${
                      passed ? 'bg-primary-container text-on-primary-container font-semibold' : 'bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    {index + 1}. {STEP_LABELS[index]}
                  </span>
                );
              })}
            </div>

            {caseDetail.status === 'REJECTED' && (
              <div className="rounded-lg bg-error-container p-3.5 text-body-sm text-error">
                <strong>Yêu cầu đã bị từ chối:</strong> {caseDetail.decision_note}
              </div>
            )}

            {/* Thông tin hồ sơ + Sản phẩm */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-outline-variant p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/60 pb-2.5 text-body-sm">
                  <div>
                    <span className="font-label text-label-sm uppercase text-on-surface-variant block">Khách hàng</span>
                    <strong className="text-on-surface">{caseDetail.customer_name || `Khách #${caseDetail.user_id}`}</strong>
                    {(caseDetail.customer_email || caseDetail.customer_phone) && (
                      <span className="block text-on-surface-variant">
                        {[caseDetail.customer_email, caseDetail.customer_phone].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>
                  <div className="text-right text-on-surface-variant tabular-nums">
                    <div>Tạo lúc: {caseDetail.created_at ? new Date(caseDetail.created_at).toLocaleString('vi-VN') : '—'}</div>
                    {caseDetail.resolved_at && (
                      <div>Hoàn tất: {new Date(caseDetail.resolved_at).toLocaleString('vi-VN')}</div>
                    )}
                  </div>
                </div>

                <div>
                  <span className="font-label text-label-sm uppercase text-on-surface-variant">
                    Lý do · {REASONS[caseDetail.reason_category] || 'Yêu cầu trước đây'}
                  </span>
                  <p className="mb-0 mt-1 font-medium text-on-surface">{caseDetail.reason}</p>
                </div>

                <div>
                  <span className="font-label text-label-sm uppercase text-on-surface-variant">Ảnh minh chứng</span>
                  {caseDetail.images?.length ? (
                    <AuthenticatedImages images={caseDetail.images} />
                  ) : (
                    <p className="mb-0 mt-1 text-body-sm text-on-surface-variant">Không có ảnh minh chứng.</p>
                  )}
                </div>

                {canViewOrders && (
                  <Link className="text-body-sm text-primary hover:underline self-start" to={`/admin/orders/${caseDetail.order_id}`}>
                    Xem chi tiết đơn {caseDetail.order_code || `#${caseDetail.order_id}`} →
                  </Link>
                )}
              </div>

              <div className="rounded-xl border border-outline-variant p-4 flex flex-col gap-3">
                <span className="font-label text-label-sm uppercase text-on-surface-variant">Sản phẩm khách trả</span>
                <div className="flex flex-col gap-2">
                  {caseDetail.items?.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-container-low/60 px-3 py-2.5 text-body-sm">
                      <div>
                        <strong className="text-on-surface">{item.sku_snapshot}</strong>
                        <span className="block text-on-surface-variant tabular-nums">
                          SL trả: {item.quantity} · {formatVnd(item.unit_price)}/sp
                        </span>
                      </div>
                      {canReceiveReturns && caseDetail.status === 'PICKED_UP' && Number(caseDetail.has_paid_payment) > 0 && (
                        <label className="flex items-center gap-2 font-label text-label-sm">
                          <span>Nhập kho lại:</span>
                          <input
                            type="number"
                            className={`input w-20 text-center tabular-nums ${fieldErrors.restock ? 'border-error focus:border-error' : ''}`}
                            min="0"
                            max={item.quantity}
                            value={restock[item.order_item_id] ?? 0}
                            onChange={(e) => {
                              clearFieldError('restock');
                              setRestock((prev) => ({ ...prev, [item.order_item_id]: e.target.value }));
                            }}
                          />
                        </label>
                      )}
                    </div>
                  ))}
                  <FieldError message={fieldErrors.restock} />
                </div>

                <div className="rounded-lg bg-surface-container-low p-3 text-body-sm">
                  <span className="font-label text-label-sm text-on-surface-variant block">Tài khoản nhận hoàn tiền</span>
                  <strong className="text-on-surface">
                    {caseDetail.refund_bank_name
                      ? `${caseDetail.refund_bank_name} · •••• ${caseDetail.refund_bank_account_last4} · ${caseDetail.refund_beneficiary_name}`
                      : 'Chưa có trong yêu cầu cũ'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Lịch sử ghi chú & vận chuyển */}
            {(caseDetail.decision_note || caseDetail.inspection_note || caseDetail.pickup_carrier || caseDetail.pickup_failure_reason || caseDetail.refund) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-body-sm">
                {caseDetail.decision_note && caseDetail.status !== 'REJECTED' && (
                  <div className="rounded-lg border border-outline-variant p-3">
                    <strong>Ghi chú duyệt:</strong> {caseDetail.decision_note}
                  </div>
                )}
                {caseDetail.inspection_note && (
                  <div className="rounded-lg border border-outline-variant p-3">
                    <strong>Biên bản nhận hàng:</strong> {caseDetail.inspection_note}
                  </div>
                )}
                {caseDetail.pickup_carrier && (
                  <div className="rounded-lg border border-outline-variant p-3">
                    <strong>Vận chuyển trả hàng:</strong> {caseDetail.pickup_carrier} · Mã: <strong>{caseDetail.pickup_tracking_code}</strong>
                    {caseDetail.picked_up_at && (
                      <span className="block text-on-surface-variant mt-0.5">
                        Đã lấy lúc: {new Date(caseDetail.picked_up_at).toLocaleString('vi-VN')}
                      </span>
                    )}
                  </div>
                )}
                {caseDetail.pickup_failure_reason && (
                  <div className="rounded-lg bg-warning-container p-3 text-on-warning-container">
                    <strong>Lần lấy trước thất bại:</strong> {caseDetail.pickup_failure_reason}
                  </div>
                )}
                {caseDetail.refund && (
                  <div className="rounded-lg border border-primary/40 bg-primary-container/25 p-3 flex items-center justify-between gap-2">
                    <span>
                      Khoản hoàn #{caseDetail.refund.id}: <strong>{formatVnd(caseDetail.refund.amount)}</strong> ({REFUND_STATUS_LABELS[caseDetail.refund.status] || caseDetail.refund.status})
                    </span>
                    {canManageRefunds && ['READY_TO_TRANSFER', 'TRANSFER_RECORDED'].includes(caseDetail.refund.status) && (
                      <button
                        type="button"
                        className="btn h-8 px-3 shrink-0"
                        disabled={busy}
                        onClick={() => {
                          const targetRefund = caseDetail.refund;
                          setCaseDetail(null);
                          openTransfer(targetRefund, targetRefund.status === 'TRANSFER_RECORDED');
                        }}
                      >
                        {caseDetail.refund.status === 'TRANSFER_RECORDED' ? 'Hoàn tất chuyển khoản' : 'Chuyển khoản ngay'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* KHUNG THAO TÁC BƯỚC HIỆN TẠI */}
            {canReviewReturns && caseDetail.status === 'REQUESTED' && (
              <div className="rounded-xl border border-primary/40 bg-primary-container/15 p-4 flex flex-col gap-3">
                <h3 className="m-0 font-title text-title-md text-on-surface">Bước 1 · Duyệt yêu cầu trả hàng</h3>
                <label className="block text-body-sm">
                  <span className="font-label text-label-md">Xác định nguyên nhân &amp; phí trả hàng</span>
                  <select className="input mt-1 w-full" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
                    <option value="STORE_FAULT">Lỗi cửa hàng / hư hại / sai mô tả (Miễn phí trả hàng)</option>
                    {caseDetail.reason_code === 'CUSTOMER_REASON' && (
                      <option value="CUSTOMER_REASON">Lý do từ khách (Áp dụng phí khách đã đồng ý)</option>
                    )}
                  </select>
                </label>
                <label className="block text-body-sm">
                  <span className="font-label text-label-md">
                    Ghi chú xử lý <span className="text-on-surface-variant">(bắt buộc tối thiểu 10 ký tự nếu từ chối — hiện {trimmedNoteLen}/10)</span>
                  </span>
                  <textarea
                    className={`input mt-1 min-h-20 w-full ${fieldErrors.note ? 'border-error focus:border-error' : ''}`}
                    value={note}
                    maxLength={2000}
                    onChange={(e) => { clearFieldError('note'); setNote(e.target.value); }}
                    placeholder="Ghi nhận tình trạng sản phẩm hoặc lý do từ chối..."
                  />
                  <FieldError message={fieldErrors.note} />
                </label>
                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <button
                    type="button"
                    className="btn btn-outline text-error"
                    disabled={busy}
                    onClick={() => updateCase('REJECTED')}
                  >
                    Từ chối yêu cầu
                  </button>
                  <button type="button" className="btn" disabled={busy} onClick={() => updateCase('APPROVED')}>
                    {busy ? 'Đang xử lý...' : 'Duyệt cho trả hàng'}
                  </button>
                </div>
              </div>
            )}

            {canHandlePickup && ['APPROVED', 'PICKUP_FAILED'].includes(caseDetail.status) && (
              <div className="rounded-xl border border-primary/40 bg-primary-container/15 p-4 flex flex-col gap-3">
                <h3 className="m-0 font-title text-title-md text-on-surface">
                  {caseDetail.status === 'PICKUP_FAILED' ? 'Điều phối lấy hàng lại' : 'Bước 2 · Điều phối vận chuyển lấy hàng'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-body-sm">
                    <span className="font-label text-label-md">Đơn vị vận chuyển *</span>
                    <input
                      className={`input mt-1 w-full ${fieldErrors.carrier ? 'border-error focus:border-error' : ''}`}
                      maxLength={150}
                      value={carrier}
                      onChange={(e) => { clearFieldError('carrier'); setCarrier(e.target.value); }}
                      placeholder="VD: GHN, GHTK, Viettel Post"
                    />
                    <FieldError message={fieldErrors.carrier} />
                  </label>
                  <label className="block text-body-sm">
                    <span className="font-label text-label-md">Mã vận đơn trả hàng *</span>
                    <input
                      className={`input mt-1 w-full font-mono ${fieldErrors.trackingCode ? 'border-error focus:border-error' : ''}`}
                      maxLength={150}
                      value={trackingCode}
                      onChange={(e) => { clearFieldError('trackingCode'); setTrackingCode(e.target.value); }}
                      placeholder="VD: GHN998877"
                    />
                    <FieldError message={fieldErrors.trackingCode} />
                  </label>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => updateCase('PICKUP_REQUESTED')}
                  >
                    {busy ? 'Đang lưu...' : caseDetail.status === 'PICKUP_FAILED' ? 'Xác nhận lịch lấy lại' : 'Xác nhận điều phối lấy hàng'}
                  </button>
                </div>
              </div>
            )}

            {canHandlePickup && caseDetail.status === 'PICKUP_REQUESTED' && (
              <div className="rounded-xl border border-primary/40 bg-primary-container/15 p-4 flex flex-col gap-3">
                <h3 className="m-0 font-title text-title-md text-on-surface">Bước 3 · Cập nhật kết quả lấy hàng</h3>
                <label className="block text-body-sm">
                  <span className="font-label text-label-md">
                    Ghi chú bàn giao / lý do chưa lấy được <span className="text-on-surface-variant">(tối thiểu 10 ký tự — hiện {trimmedNoteLen}/10)</span>
                  </span>
                  <textarea
                    className={`input mt-1 min-h-20 w-full ${fieldErrors.note ? 'border-error focus:border-error' : ''}`}
                    maxLength={2000}
                    value={note}
                    onChange={(e) => { clearFieldError('note'); setNote(e.target.value); }}
                    placeholder="Ghi thời điểm đơn vị vận chuyển đã lấy hàng hoặc lý do lấy hàng thất bại..."
                  />
                  <FieldError message={fieldErrors.note} />
                </label>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    className="btn btn-outline text-error"
                    disabled={busy}
                    onClick={() => updateCase('PICKUP_FAILED')}
                  >
                    Lấy hàng thất bại
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => updateCase('PICKED_UP')}
                  >
                    {busy ? 'Đang cập nhật...' : 'Xác nhận đã lấy hàng'}
                  </button>
                </div>
              </div>
            )}

            {caseDetail.status === 'PICKED_UP' && !Number(caseDetail.has_paid_payment) && (
              <div className="rounded-xl border border-warning bg-warning-container/40 p-4 flex flex-col gap-3 text-body-sm">
                <p className="m-0 font-semibold text-on-surface">
                  {caseDetail.payment_method === 'COD'
                    ? 'Đơn COD chưa được xác nhận thu tiền'
                    : 'Chưa có giao dịch VNPay thanh toán thành công'}
                </p>
                <p className="m-0 text-on-surface-variant">
                  Cần xác nhận cửa hàng đã thực nhận tiền thanh toán của đơn trước khi kiểm nhận và lập khoản hoàn.
                </p>
                {caseDetail.payment_method === 'COD' && canManageRefunds ? (
                  <>
                    <div>
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={codCollectedConfirmed}
                          onChange={(e) => { clearFieldError('codCollectedConfirmed'); setCodCollectedConfirmed(e.target.checked); }}
                        />
                        <span>Tôi xác nhận cửa hàng đã thực nhận tiền COD của đơn này.</span>
                      </label>
                      <FieldError message={fieldErrors.codCollectedConfirmed} />
                    </div>
                    <div>
                      <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={confirmCodCollection}
                      >
                        {busy ? 'Đang ghi nhận...' : 'Ghi nhận đã thu COD'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="m-0 text-on-surface-variant">Bộ phận tài chính cần xác nhận đã thu tiền trước khi kiểm nhận.</p>
                )}
              </div>
            )}

            {canReceiveReturns && caseDetail.status === 'PICKED_UP' && Number(caseDetail.has_paid_payment) > 0 && (
              <div className="rounded-xl border border-primary/40 bg-primary-container/15 p-4 flex flex-col gap-3">
                <h3 className="m-0 font-title text-title-md text-on-surface">Bước 4 · Kiểm nhận hàng hoàn &amp; Lập khoản hoàn tiền</h3>
                <p className="m-0 text-body-sm text-on-surface-variant">
                  Nhập số lượng đủ điều kiện nhập kho lại ở cột sản phẩm phía trên (hàng hỏng để 0), sau đó ghi biên bản kiểm tra.
                </p>
                <label className="block text-body-sm">
                  <span className="font-label text-label-md">
                    Biên bản kiểm tra hàng nhận * <span className="text-on-surface-variant">(tối thiểu 10 ký tự — hiện {trimmedNoteLen}/10)</span>
                  </span>
                  <textarea
                    className={`input mt-1 min-h-20 w-full ${fieldErrors.note ? 'border-error focus:border-error' : ''}`}
                    maxLength={2000}
                    value={note}
                    onChange={(e) => { clearFieldError('note'); setNote(e.target.value); }}
                    placeholder="Mô tả tình trạng hàng thực tế khi nhận về kho..."
                  />
                  <FieldError message={fieldErrors.note} />
                </label>
                <div>
                  <label className="flex items-start gap-2 text-body-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={receivedConfirmed}
                      onChange={(e) => { clearFieldError('receivedConfirmed'); setReceivedConfirmed(e.target.checked); }}
                    />
                    <span>Tôi xác nhận đã nhận và kiểm đếm hàng hoàn thực tế.</span>
                  </label>
                  <FieldError message={fieldErrors.receivedConfirmed} />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => updateCase('RECEIVED')}
                  >
                    {busy ? 'Đang kiểm nhận...' : 'Xác nhận nhận hàng & tính tiền hoàn'}
                  </button>
                </div>
              </div>
            )}

            {canReceiveReturns && caseDetail.status === 'RECEIVED' && !caseDetail.refund && (
              <div className="flex justify-end border-t border-outline-variant pt-3">
                <button type="button" className="btn" disabled={busy} onClick={() => updateCase('RESOLVED')}>
                  Hoàn tất hồ sơ (không phát sinh tiền hoàn)
                </button>
              </div>
            )}
          </div>
        </OrderDialog>
      )}

      {/* Modal xác nhận / xem chi tiết chuyển khoản hoàn tiền */}
      {refundModal && (
        <OrderDialog
          title={refundModal.readOnly ? 'Chi tiết khoản hoàn tiền' : refundModal.verify ? 'Hoàn tất khoản đã chuyển' : 'Ghi nhận chuyển khoản hoàn tiền'}
          subtitle={`Khoản hoàn #${refundModal.refund.id} · ${formatVnd(refundModal.refund.amount)}`}
          onClose={() => { if (!busy) setRefundModal(null); }}
        >
          <form noValidate className="flex flex-col gap-4" onSubmit={submitTransfer}>
            {refundError && <p className="error-text m-0" role="alert">{refundError}</p>}

            <div className="rounded-xl border border-primary/40 bg-primary-container/30 p-4">
              <p className="m-0 font-label text-label-md text-on-surface-variant">
                {refundModal.readOnly || refundModal.verify ? 'Số tiền hoàn cho khách' : 'Số tiền cần chuyển cho khách'}
              </p>
              <output className="mt-1 block font-headline text-headline-md text-primary tabular-nums" aria-label="Số tiền hoàn">
                {formatVnd(refundModal.refund.amount)}
              </output>
              <p className="mb-0 mt-1 text-body-sm text-on-surface-variant">
                Tiền hàng {formatVnd(refundModal.refund.gross_amount ?? refundModal.refund.amount)} · Phí trả hàng {formatVnd(refundModal.refund.fee_amount || 0)}
              </p>
            </div>

            {refundModal.bank ? (
              <div className="rounded-xl border border-outline-variant bg-surface-container-low/60 p-4 text-body-sm flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-md text-on-surface">Thông tin tài khoản nhận tiền</span>
                  <button
                    type="button"
                    className="btn btn-outline h-7 px-2.5 text-label-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(refundModal.bank.accountNumber);
                      notify?.success('Đã sao chép số tài khoản');
                    }}
                  >
                    Sao chép STK
                  </button>
                </div>
                <div>Ngân hàng: <strong>{refundModal.bank.bankName}</strong></div>
                <div>Số tài khoản: <strong className="tabular-nums font-mono">{refundModal.bank.accountNumber}</strong></div>
                <div>Chủ tài khoản: <strong>{refundModal.bank.accountHolder}</strong></div>
                {(refundModal.verify || refundModal.readOnly) && refundModal.refund.external_ref && (
                  <div className="pt-1 border-t border-outline-variant mt-1">
                    Mã giao dịch đã ghi: <strong className="font-mono">{refundModal.refund.external_ref}</strong>
                  </div>
                )}
              </div>
            ) : (
              <p className="m-0 text-body-sm text-on-surface-variant">Khách hàng chưa cung cấp thông tin tài khoản nhận tiền.</p>
            )}

            {!refundModal.readOnly ? (
              <>
                <label className="text-body-sm">
                  <span className="font-label text-label-md">Mã giao dịch chuyển khoản ngân hàng *</span>
                  <input
                    className={`input mt-1 w-full font-mono ${fieldErrors.reference ? 'border-error focus:border-error' : ''}`}
                    maxLength={150}
                    placeholder="VD: FT261207123456"
                    value={refundModal.reference}
                    onChange={(e) => {
                      clearFieldError('reference');
                      setRefundModal((prev) => ({ ...prev, reference: e.target.value }));
                    }}
                  />
                  <FieldError message={fieldErrors.reference} />
                </label>

                <div>
                  <label className="flex items-start gap-2 text-body-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={refundModal.checked}
                      onChange={(e) => {
                        clearFieldError('refundChecked');
                        setRefundModal((prev) => ({ ...prev, checked: e.target.checked }));
                      }}
                    />
                    <span>
                      {refundModal.verify
                        ? `Tôi xác nhận đã chuyển ${formatVnd(refundModal.refund.amount)} tới đúng tài khoản trên.`
                        : `Tôi đã chuyển khoản ${formatVnd(refundModal.refund.amount)} tới đúng tài khoản trên và nhập đúng mã giao dịch.`}
                    </span>
                  </label>
                  <FieldError message={fieldErrors.refundChecked} />
                </div>

                <div className="flex justify-end gap-2">
                  <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setRefundModal(null)}>
                    Hủy
                  </button>
                  <button type="submit" className="btn" disabled={busy}>
                    {busy ? 'Đang lưu...' : refundModal.verify ? 'Hoàn tất khoản hoàn' : 'Xác nhận đã chuyển'}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex justify-end">
                <button type="button" className="btn btn-outline" onClick={() => setRefundModal(null)}>
                  Đóng
                </button>
              </div>
            )}
          </form>
        </OrderDialog>
      )}
    </section>
  );
}
