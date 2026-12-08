import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, formatVnd } from '../../services/api.js';
import { markOrderTabSeen } from './orderTabs.api.js';
import { AuthenticatedImages } from './components/AttachedImages.jsx';
import { RefundComplaint } from './components/RefundComplaint.jsx';
import { getStatusMeta, REFUND_STATUS_LABELS, RETURN_STATUS_META } from './orderLabels.js';

const REASONS = {
  DAMAGED: 'Hàng hư hại khi nhận',
  DEFECTIVE: 'Sản phẩm lỗi hoặc hỏng',
  NOT_AS_DESCRIBED: 'Không đúng mô tả',
  CHANGED_MIND: 'Đổi ý không mua',
  OTHER: 'Lý do khác',
};

const STEPS = [
  { status: 'REQUESTED', label: 'Đã gửi yêu cầu' },
  { status: 'APPROVED', label: 'Được duyệt' },
  { status: 'PICKUP_REQUESTED', label: 'Đến lấy hàng' },
  { status: 'PICKED_UP', label: 'Đã lấy hàng' },
  { status: 'RECEIVED', label: 'Cửa hàng đã nhận hàng' },
  { status: 'RESOLVED', label: 'Hoàn tất' },
];

const FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'open', label: 'Đang xử lý' },
  { key: 'closed', label: 'Đã kết thúc' },
];

const isClosed = (status) => ['RESOLVED', 'REJECTED', 'COMPLETED'].includes(status);

/**
 * Hiển thị hướng dẫn bước tiếp theo cho khách hàng dựa trên trạng thái
 * kết hợp giữa yêu cầu trả hàng và giao dịch hoàn tiền (nếu có).
 */
function NextStep({ request, refund }) {
  let message;
  if (request.status === 'REJECTED') {
    message = request.decision_note || 'Yêu cầu trả hàng đã bị từ chối.';
  } else if (refund?.status === 'PENDING') {
    message = refund.bank_account_last4
      ? 'Khoản hoàn đang chờ cập nhật tài khoản nhận tiền.'
      : 'Bạn cần cung cấp tài khoản ngân hàng để nhận tiền hoàn.';
  } else if (refund?.status === 'READY_TO_TRANSFER') {
    message = 'Cửa hàng đã nhận hàng và đang chuyển khoản theo tài khoản bạn đã cung cấp.';
  } else if (refund?.status === 'TRANSFER_RECORDED') {
    message = 'Khoản chuyển đã được ghi nhận; cửa hàng đang cập nhật trạng thái hoàn tiền.';
  } else if (refund?.status === 'COMPLETED' && request.status !== 'RESOLVED') {
    message = 'Khoản hoàn đã được ghi nhận chuyển khoản. Hồ sơ đang cập nhật.';
  } else if (request.status === 'RESOLVED') {
    message = 'Hồ sơ trả hàng và hoàn tiền đã hoàn tất.';
  } else if (request.status === 'RECEIVED') {
    message = 'Cửa hàng đã nhận và kiểm tra hàng. Đang xác định khoản hoàn.';
  } else if (request.status === 'PICKED_UP') {
    message = 'Đơn vị vận chuyển đã lấy hàng. Cửa hàng sẽ kiểm nhận và tính khoản hoàn khi hàng tới nơi.';
  } else if (request.status === 'PICKUP_FAILED') {
    message = `Đơn vị vận chuyển chưa lấy được hàng: ${request.pickup_failure_reason || 'Chưa rõ lý do'}. Cửa hàng sẽ sắp xếp lấy lại.`;
  } else if (request.status === 'PICKUP_REQUESTED') {
    message = `Đơn vị ${request.pickup_carrier} được phân công đến lấy hàng. Mã vận đơn: ${request.pickup_tracking_code}.`;
  } else if (request.status === 'APPROVED') {
    message = 'Yêu cầu đã được duyệt. Cửa hàng đang sắp xếp đơn vị vận chuyển đến lấy hàng.';
  } else {
    message = 'Cửa hàng đang xem xét lý do và ảnh minh chứng của bạn.';
  }

  return (
    <p
      className="m-0 rounded-lg bg-primary-container/60 px-3 py-2.5 text-body-sm text-on-primary-container"
      role="status"
    >
      {message}
    </p>
  );
}

/**
 * Thẻ tóm tắt khoản hoàn tiền (số tiền gốc, phí trả hàng, thực nhận, tài khoản nhận).
 */
function RefundSummary({ refund, orderId }) {
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-title text-label-lg">Khoản hoàn #{refund.id}</span>
        <span
          className={`rounded-full px-2.5 py-1 font-label text-label-sm ${
            refund.status === 'COMPLETED'
              ? 'bg-success-container text-on-success-container'
              : 'bg-warning-container text-on-warning-container'
          }`}
        >
          {REFUND_STATUS_LABELS[refund.status] || refund.status}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-body-sm text-on-surface-variant">
        <span>Giá trị hàng: {formatVnd(refund.gross_amount ?? refund.amount)}</span>
        <span>Phí trả hàng: {formatVnd(refund.fee_amount || 0)}</span>
      </div>

      <p className="mb-0 mt-2 font-title text-title-md text-primary">
        Thực nhận: {formatVnd(refund.amount)}
      </p>

      <p className="mb-0 mt-1 text-body-sm text-on-surface-variant">
        {refund.bank_account_last4
          ? `Tài khoản: ${refund.bank_name} ····${refund.bank_account_last4} · ${refund.beneficiary_name}`
          : 'Chưa có tài khoản nhận tiền.'}
      </p>

      {refund.status === 'PENDING' && (
        <Link className="btn btn-outline mt-3" to={`/orders/${orderId}#refunds`}>
          Cung cấp tài khoản nhận tiền
        </Link>
      )}

      {refund.status === 'COMPLETED' && (
        <div className="mt-3">
          <RefundComplaint refund={refund} />
        </div>
      )}
    </div>
  );
}

/**
 * Trang theo dõi toàn bộ yêu cầu trả hàng và các khoản hoàn tiền của khách hàng.
 */
export function ReturnsTrackingPage() {
  const [requests, setRequests] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [filter, setFilter] = useState('all');
  const [expandedImages, setExpandedImages] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [returnsResult, refundsResult] = await Promise.all([
        apiRequest('/returns'),
        apiRequest('/me/refunds'),
      ]);
      setRequests(returnsResult.data || []);
      setRefunds(refundsResult.data || []);
      markOrderTabSeen('RETURNS').catch(() => {});
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const matchesFilter = (status) =>
    filter === 'all' || (filter === 'closed' ? isClosed(status) : !isClosed(status));

  // Ghép khoản hoàn tiền với yêu cầu trả hàng tương ứng (một số khoản hoàn đến từ đơn hủy trực tiếp)
  const refundsByReturn = new Map(
    refunds
      .filter((refund) => refund.return_id)
      .map((refund) => [String(refund.return_id), refund]),
  );

  const visible = requests.filter((request) => {
    const refund = refundsByReturn.get(String(request.id));
    const closed =
      request.status === 'REJECTED' ||
      (request.status === 'RESOLVED' && (!refund || refund.status === 'COMPLETED'));
    return filter === 'all' || (filter === 'closed' ? closed : !closed);
  });

  const otherRefunds = refunds.filter(
    (refund) => !refund.return_id && matchesFilter(refund.status),
  );

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline-variant pb-5">
        <div>
          <Link to="/orders" className="text-body-sm text-on-surface-variant hover:text-primary">
            Đơn hàng của tôi
          </Link>
          <h1 className="mb-0 mt-2 font-headline text-headline-lg">
            Theo dõi trả hàng & hoàn tiền
          </h1>
          <p className="mb-0 mt-1 text-body-md text-on-surface-variant">
            Cập nhật từng bước xử lý và số tiền hoàn của các đơn hàng.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-outline"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            load();
          }}
        >
          Làm mới
        </button>
      </div>

      {error && (
        <p className="error-text m-0" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2" aria-label="Lọc yêu cầu trả hàng">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={filter === item.key}
            onClick={() => setFilter(item.key)}
            className={`rounded-full px-3.5 py-1.5 font-label text-label-md ${
              filter === item.key
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card text-on-surface-variant">Đang tải hồ sơ trả hàng...</div>
      ) : visible.length ? (
        <div className="flex flex-col gap-4">
          {visible.map((request) => {
            const refund = refundsByReturn.get(String(request.id));
            const state = getStatusMeta(request.status, RETURN_STATUS_META);
            // PICKUP_FAILED vẫn hiển thị tiến độ dừng ở bước lấy hàng (index 2)
            const currentStep =
              request.status === 'PICKUP_FAILED'
                ? 2
                : STEPS.findIndex((step) => step.status === request.status);

            return (
              <article
                key={request.id}
                className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-title text-title-md">Yêu cầu #{request.id}</span>
                    <span className="text-body-sm text-on-surface-variant">
                      {new Date(request.created_at).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 font-label text-label-sm ${state.badgeClass}`}>
                    {state.label}
                  </span>
                </div>

                <div className="flex flex-col gap-4 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
                    <span>
                      Đơn hàng{' '}
                      <Link className="font-medium text-primary underline" to={`/orders/${request.order_id}`}>
                        {request.order_code || `#${request.order_id}`}
                      </Link>
                    </span>
                    <span className="text-on-surface-variant">
                      {request.payment_method === 'COD' ? 'Thanh toán khi nhận hàng' : 'Thanh toán VNPay'}
                    </span>
                  </div>

                  <div
                    className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6"
                    aria-label="Tiến độ trả hàng"
                  >
                    {STEPS.map((step, index) => {
                      const active = request.status !== 'REJECTED' && index <= currentStep;
                      return (
                        <span
                          key={step.status}
                          className={`rounded-lg px-2 py-2 text-center text-label-sm ${
                            active
                              ? 'bg-primary-container text-on-primary-container'
                              : 'bg-surface-container-low text-on-surface-variant'
                          }`}
                        >
                          {step.label}
                        </span>
                      );
                    })}
                  </div>

                  <NextStep request={request} refund={refund} />

                  {request.pickup_carrier && (
                    <p className="m-0 text-body-sm text-on-surface-variant">
                      Vận chuyển trả hàng: <strong>{request.pickup_carrier}</strong> · Mã vận đơn:{' '}
                      <strong>{request.pickup_tracking_code}</strong>
                    </p>
                  )}

                  <div>
                    <p className="m-0 font-label text-label-md text-on-surface-variant">
                      {REASONS[request.reason_category] || 'Lý do trả hàng'}
                    </p>
                    <p className="mb-0 mt-1 text-body-sm">{request.reason}</p>
                  </div>

                  {!!request.items?.length && (
                    <div className="rounded-xl border border-outline-variant p-3">
                      <p className="m-0 font-medium text-body-sm">Sản phẩm trả</p>
                      <div className="mt-2 flex flex-col gap-1.5 text-body-sm text-on-surface-variant">
                        {request.items.map((item) => (
                          <div key={item.order_item_id} className="flex justify-between gap-3">
                            <span>
                              {item.name_snapshot}{' '}
                              <span className="text-label-sm">({item.sku_snapshot})</span>
                            </span>
                            <strong className="shrink-0 text-on-surface">× {item.quantity}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {request.decision_note && (
                    <p className="m-0 text-body-sm">
                      <strong>Phản hồi của cửa hàng:</strong> {request.decision_note}
                    </p>
                  )}

                  {request.inspection_note && (
                    <p className="m-0 text-body-sm">
                      <strong>Kiểm tra hàng nhận:</strong> {request.inspection_note}
                    </p>
                  )}

                  {!!request.images?.length && (
                    <div>
                      <button
                        type="button"
                        className="text-body-sm text-primary underline"
                        aria-expanded={expandedImages === request.id}
                        onClick={() =>
                          setExpandedImages((old) => (old === request.id ? null : request.id))
                        }
                      >
                        {expandedImages === request.id
                          ? 'Ẩn ảnh minh chứng'
                          : `Xem ${request.images.length} ảnh minh chứng`}
                      </button>
                      {expandedImages === request.id && <AuthenticatedImages images={request.images} />}
                    </div>
                  )}

                  {refund ? (
                    <RefundSummary refund={refund} orderId={request.order_id} />
                  ) : (
                    request.status !== 'REJECTED' && (
                      <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
                        <p className="m-0">
                          Số tiền hoàn sẽ hiển thị sau khi cửa hàng nhận và kiểm tra hàng.
                        </p>
                        {request.refund_bank_account_last4 && (
                          <p className="mb-0 mt-1">
                            Tài khoản dự kiến nhận: {request.refund_bank_name} ••••{' '}
                            {request.refund_bank_account_last4} · {request.refund_beneficiary_name}
                          </p>
                        )}
                      </div>
                    )
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        !loading &&
        !error &&
        !otherRefunds.length && (
          <div className="card flex flex-col items-center gap-3 py-12 text-center">
            <span className="material-symbols-outlined text-[36px] text-primary" aria-hidden="true">
              assignment_return
            </span>
            <p className="m-0 font-title text-title-md">
              {filter === 'all'
                ? 'Bạn chưa có yêu cầu trả hàng hoặc hoàn tiền nào'
                : 'Không có hồ sơ ở trạng thái này'}
            </p>
            <Link to="/orders" className="text-body-sm text-primary underline">
              Xem đơn hàng của tôi
            </Link>
          </div>
        )
      )}

      {!loading && otherRefunds.length > 0 && (
        <section className="flex flex-col gap-3" aria-label="Hoàn tiền của đơn hủy">
          <h2 className="font-headline text-headline-sm">Hoàn tiền của đơn hủy</h2>
          {otherRefunds.map((refund) => (
            <RefundSummary key={refund.id} refund={refund} orderId={refund.order_id} />
          ))}
        </section>
      )}
    </section>
  );
}
