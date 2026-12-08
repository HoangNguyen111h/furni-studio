import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useCart } from '../../app/CartContext.jsx';
import { apiRequest } from '../../services/api.js';
import { getStatusMeta, ORDER_STATUS_META, PAYMENT_STATUS_LABELS } from './orderLabels.js';

/** Trang tiếp nhận kết quả trả về từ cổng thanh toán VNPay và polling trạng thái giao dịch. */
export function PaymentReturnPage() {
  const [params] = useSearchParams();
  const { refreshCart } = useCart();
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const ref = params.get('vnp_TxnRef');

  useEffect(() => {
    if (!ref) {
      setError('Thiếu mã tham chiếu thanh toán VNPay.');
      return;
    }
    let attempts = 0;
    const check = () =>
      apiRequest(`/payments/vnpay/result?ref=${encodeURIComponent(ref)}`)
        .then((res) => {
          setResult(res.data);
          // Dừng polling ngay khi IPN từ VNPay đã cập nhật kết quả cuối cùng (PAID hoặc FAILED).
          if (res.data.payment_status !== 'PENDING') {
            clearInterval(timer);
            if (res.data.payment_status === 'PAID') refreshCart();
          }
        })
        .catch((err) => {
          setError(err.message);
          clearInterval(timer);
        });
    // Giới hạn tối đa 20 lần kiểm tra (khoảng 60 giây) để tránh polling vô hạn nếu IPN chậm.
    const timer = setInterval(() => {
      if (++attempts >= 20) clearInterval(timer);
      else check();
    }, 3000);
    check();
    return () => clearInterval(timer);
  }, [ref, refreshCart]);

  const orderMeta = result ? getStatusMeta(result.order_status, ORDER_STATUS_META) : null;

  return (
    <section className="card max-w-xl mx-auto flex flex-col gap-gutter-md text-center py-gutter-xl">
      <span className="font-label text-label-sm uppercase tracking-wider text-secondary">VNPay Sandbox</span>
      <h1 className="font-headline text-headline-lg m-0">
        {result?.payment_status === 'PAID'
          ? 'Thanh toán thành công'
          : result?.payment_status === 'FAILED'
            ? 'Thanh toán chưa hoàn tất'
            : 'Kết quả thanh toán'}
      </h1>
      <p className="muted m-0">
        {result?.payment_status === 'PAID'
          ? 'Giao dịch VNPay đã được xác thực. Đơn hàng của bạn đã được ghi nhận và đang chờ xác nhận.'
          : result?.payment_status === 'FAILED'
            ? 'Giao dịch đã bị hủy hoặc không thành công. Sản phẩm trong giỏ hàng của bạn vẫn được giữ nguyên.'
            : 'Hệ thống đang xác thực kết quả giao dịch VNPay...'}
      </p>

      {error && <p className="error-text m-0">{error}</p>}

      {result && (
        <div className="p-gutter-md rounded bg-surface-container-low flex flex-col items-center gap-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="font-title text-title-md">
              Giao dịch: {PAYMENT_STATUS_LABELS[result.payment_status] || result.payment_status}
            </span>
            {orderMeta && (
              <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${orderMeta.badgeClass}`}>
                {orderMeta.label}
              </span>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-3 mt-2">
            {result.payment_status === 'FAILED' ? (
              <Link to="/checkout" className="btn">
                Thử thanh toán lại
              </Link>
            ) : (
              <Link to={`/orders/${result.order_id}`} className="btn">
                Xem chi tiết đơn hàng
              </Link>
            )}
            <Link to="/orders" className="btn btn-outline">
              Danh sách đơn hàng
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
