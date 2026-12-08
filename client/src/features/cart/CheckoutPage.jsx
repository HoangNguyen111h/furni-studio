import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { resolveCartItemImage, useCart } from '../../app/CartContext.jsx';
import { useNotification } from '../../app/NotificationContext.jsx';
import { apiRequest, formatVnd } from '../../services/api.js';
import { PAYMENT_METHOD_LABELS, SHIPPING_METHOD_LABELS } from '../orders/orderLabels.js';
import { AddressMiniMap, reverseGeocodeCoords } from './AddressMiniMap.jsx';

const emptyAddress = { recipientName: '', phone: '', province: '', district: '', ward: '', streetAddress: '' };

// Tạo danh sách truy vấn địa chỉ từ chi tiết đến tổng quát để fallback khi geocode bản đồ.
function buildAddressQueries({ streetAddress, ward, district, province }) {
  const full = [streetAddress, ward, district, province, 'Việt Nam'].filter(Boolean).join(', ');
  const area = [ward, district, province, 'Việt Nam'].filter(Boolean).join(', ');
  const districtLevel = [district, province, 'Việt Nam'].filter(Boolean).join(', ');
  const cityOnly = [province, 'Việt Nam'].filter(Boolean).join(', ');
  return [full, area, districtLevel, cityOnly].filter((q, idx, arr) => q && arr.indexOf(q) === idx);
}

/** Trang thanh toán: chọn địa chỉ/GPS, tính báo giá vận chuyển + voucher, và tạo đơn hàng COD hoặc VNPay. */
export function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isBuyNow = searchParams.get('mode') === 'buy_now';
  const { refreshCart } = useCart();
  const notify = useNotification();
  const [account, setAccount] = useState(null);
  const [items, setItems] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [addressId, setAddressId] = useState('');
  const [address, setAddress] = useState(emptyAddress);
  const [gpsCoords, setGpsCoords] = useState(null);
  const [deliveryCoords, setDeliveryCoords] = useState(null);
  const [locating, setLocating] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [shippingMethod, setShippingMethod] = useState('STANDARD');
  const [couponInput, setCouponInput] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [showMyVouchers, setShowMyVouchers] = useState(false);
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  // Giữ nguyên Idempotency-Key cho cùng một lần thử đặt hàng để tránh tạo trùng đơn khi mạng chập chờn.
  const requestKeyRef = useRef(crypto.randomUUID());

  useEffect(() => {
    let buyNowItem = null;
    if (isBuyNow) {
      buyNowItem = location.state?.buyNowItem || null;
      if (!buyNowItem) {
        try {
          buyNowItem = JSON.parse(sessionStorage.getItem('buy_now_item') || 'null');
        } catch {
          buyNowItem = null;
        }
      }
    } else {
      sessionStorage.removeItem('buy_now_item');
    }

    setLoading(true);
    Promise.all([
      isBuyNow && buyNowItem ? Promise.resolve({ data: { items: [buyNowItem] } }) : apiRequest('/cart'),
      apiRequest('/me/addresses'),
      apiRequest('/me'),
      apiRequest('/coupons/available').catch(() => ({ data: [] })),
    ])
      .then(([cart, saved, me, couponsRes]) => {
        const meData = me.data || null;
        const addrList = saved.data || [];
        const fallbackPhone = meData?.phone || addrList.find((a) => a.is_default)?.phone || addrList[0]?.phone || '';
        const fallbackName = meData?.full_name || addrList.find((a) => a.is_default)?.recipient_name || addrList[0]?.recipient_name || '';
        setItems(cart.data.items || []);
        setAddresses(addrList);
        setAccount(meData);
        setAvailableCoupons(couponsRes?.data || []);
        setAddress((prev) => ({
          ...prev,
          recipientName: prev.recipientName || fallbackName,
          phone: prev.phone || fallbackPhone,
        }));
        const defaultId = String(addrList.find((a) => a.is_default)?.id || addrList[0]?.id || '');
        setAddressId(defaultId);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [isBuyNow, location.state]);

  const orderItems = useMemo(
    () =>
      items.map((item) => ({
        variantId: String(item.variant_id),
        quantity: Number(item.quantity),
        ...(item.ai_session_id ? { aiSessionId: String(item.ai_session_id) } : {}),
        ...(item.visualization_id ? { visualizationId: String(item.visualization_id) } : {}),
      })),
    [items]
  );

  const handleCoordsChange = useCallback((nextCoords) => {
    setDeliveryCoords((prev) => {
      if (!prev && !nextCoords) return prev;
      if (prev && nextCoords && prev.lat === nextCoords.lat && prev.lng === nextCoords.lng) return prev;
      return nextCoords;
    });
  }, []);

  const fetchQuote = useCallback(
    (nextCoupon = couponCode) => {
      if (!orderItems.length) return;
      apiRequest('/checkout/quote', {
        method: 'POST',
        body: {
          items: orderItems,
          shippingMethod,
          ...(nextCoupon ? { couponCode: nextCoupon } : {}),
          ...(deliveryCoords ? { deliveryCoords } : {}),
        },
      })
        .then((res) => {
          setQuote(res.data);
          setError('');
        })
        .catch((err) => {
          setQuote(null);
          setError(err.message);
        });
    },
    [orderItems, shippingMethod, couponCode, deliveryCoords]
  );

  useEffect(() => {
    fetchQuote(couponCode);
  }, [fetchQuote, couponCode]);

  function openNewAddressForm() {
    setAddressId('');
    setGpsCoords(null);
    const fallbackPhone = account?.phone || addresses.find((a) => a.is_default)?.phone || addresses[0]?.phone || '';
    const fallbackName = account?.full_name || addresses.find((a) => a.is_default)?.recipient_name || addresses[0]?.recipient_name || '';
    setAddress((prev) => ({
      ...prev,
      recipientName: prev.recipientName || fallbackName,
      phone: prev.phone || fallbackPhone,
    }));
  }

  function updateField(field, value) {
    setGpsCoords(null);
    setAddress((prev) => ({ ...prev, [field]: value }));
  }

  async function applyCoordsToAddress(lat, lng, successText) {
    const resolved = await reverseGeocodeCoords(lat, lng);
    setAddressId('');
    const fallbackPhone = account?.phone || addresses.find((a) => a.is_default)?.phone || addresses[0]?.phone || '';
    const fallbackName = account?.full_name || addresses.find((a) => a.is_default)?.recipient_name || addresses[0]?.recipient_name || '';
    setAddress((prev) => ({
      recipientName: prev.recipientName || fallbackName,
      phone: prev.phone || fallbackPhone,
      province: resolved.province,
      district: resolved.district,
      ward: resolved.ward,
      streetAddress: resolved.streetAddress,
    }));
    setGpsCoords({ lat, lng, label: resolved.label });
    if (successText) notify?.success(successText);
  }

  async function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      notify?.error('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    setLocating(true);
    setError('');
    try {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        });
      });
      const { latitude, longitude, accuracy } = position.coords;
      await applyCoordsToAddress(
        latitude,
        longitude,
        accuracy > 500 ? '' : 'Đã lấy vị trí hiện tại và tự động điền địa chỉ.'
      );
      if (accuracy > 500) {
        notify?.warning(
          `Thiết bị đang định vị qua Wi-Fi/IP (sai số ~${Math.round(accuracy / 100) * 100}m). Vui lòng kiểm tra lại số nhà và phường/xã.`
        );
      }
    } catch (err) {
      const msg =
        err?.code === 1
          ? 'Bạn đã từ chối quyền truy cập vị trí. Vui lòng bật GPS cho trang web.'
          : err?.code === 3
            ? 'Hết thời gian chờ lấy tín hiệu GPS. Vui lòng thử lại.'
            : err?.message || 'Không thể lấy vị trí hiện tại.';
      setError(msg);
      notify?.error(msg);
    } finally {
      setLocating(false);
    }
  }

  const selectedSaved = addresses.find((a) => String(a.id) === addressId);
  const mapQueries = useMemo(() => {
    if (selectedSaved) {
      return buildAddressQueries({
        streetAddress: selectedSaved.street_address,
        ward: selectedSaved.ward,
        district: selectedSaved.district,
        province: selectedSaved.province,
      });
    }
    return buildAddressQueries(address);
  }, [selectedSaved, address]);

  function applyCoupon() {
    setCouponCode(couponInput.trim());
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      let selected = addressId;
      if (!selected) {
        const created = await apiRequest('/me/addresses', { method: 'POST', body: { ...address, isDefault: true } });
        selected = created.data.id;
        setAddressId(selected);
      }
      const result = await apiRequest('/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': requestKeyRef.current },
        body: {
          addressId: String(selected),
          items: orderItems,
          paymentMethod,
          shippingMethod,
          expectedTotal: String(quote.total),
          ...(couponCode ? { couponCode } : {}),
          ...(deliveryCoords ? { deliveryCoords } : {}),
        },
      });
      if (paymentMethod === 'ONLINE') {
        try {
          const payment = await apiRequest(`/orders/${result.data.id}/payments`, { method: 'POST' });
          sessionStorage.removeItem('buy_now_item');
          window.location.assign(payment.data.paymentUrl);
        } catch (payErr) {
          // Hủy đơn vừa tạo nếu khởi tạo cổng thanh toán thất bại và cấp Idempotency-Key mới cho lần thử lại.
          await apiRequest(`/orders/${result.data.id}/cancel`, {
            method: 'POST',
            body: { reason: 'Payment gateway init failed' },
          }).catch(() => {});
          requestKeyRef.current = crypto.randomUUID();
          throw payErr;
        }
      } else {
        sessionStorage.removeItem('buy_now_item');
        await refreshCart();
        notify?.success(`Đã đặt hàng thành công (${result.data.code})`);
        navigate(`/orders/${result.data.id}`);
      }
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
      // Làm mới báo giá nếu giá/tồn kho hoặc voucher vừa thay đổi (409).
      if (err.status === 409) fetchQuote(couponCode);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="card text-on-surface-variant">Đang chuẩn bị thông tin thanh toán...</div>;

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline-variant pb-gutter-md">
        <div>
          <span className="font-label text-label-sm uppercase tracking-wider text-secondary">Thanh toán</span>
          <h1 className="font-headline text-headline-lg m-0 mt-1">
            {isBuyNow ? 'Mua ngay sản phẩm' : 'Xác nhận đặt hàng'}
          </h1>
          {isBuyNow && (
            <p className="text-body-sm text-on-surface-variant m-0 mt-1">
              Đang đặt riêng sản phẩm vừa chọn (không gộp các sản phẩm khác trong giỏ hàng).
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          {isBuyNow && (
            <Link to="/checkout" className="font-label text-label-md text-on-surface-variant hover:text-primary hover:underline">
              Thanh toán toàn bộ giỏ hàng
            </Link>
          )}
          <Link to="/cart" className="font-label text-label-md text-primary hover:underline">
            ← Quay lại giỏ hàng
          </Link>
        </div>
      </div>

      {!items.length ? (
        <div className="card text-center py-gutter-xl flex flex-col items-center gap-gutter-md">
          <p className="font-title text-title-lg m-0">Giỏ hàng đang trống</p>
          <Link to="/catalog" className="btn">Tiếp tục mua sắm</Link>
        </div>
      ) : (
        <form className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-gutter-lg items-start" onSubmit={submit}>
          <div className="flex flex-col gap-gutter-lg">
            {/* Customer & Address */}
            <div className="card flex flex-col gap-gutter-md">
              <div className="border-b border-outline-variant pb-gutter-sm">
                <h2 className="font-headline text-headline-sm m-0">1. Thông tin người nhận &amp; Địa chỉ</h2>
                {account && (
                  <p className="text-body-sm text-on-surface-variant m-0 mt-1">
                    Tài khoản: <strong className="text-on-surface">{account.full_name}</strong>
                    {account.phone ? ` · ${account.phone}` : ''}
                    {account.email ? ` · ${account.email}` : ''}
                  </p>
                )}
              </div>

              {addresses.length > 0 && (
                <div className="flex flex-col gap-2">
                  {addresses.map((a) => (
                    <label
                      key={a.id}
                      className={`flex items-start gap-3 p-gutter-md rounded-md border cursor-pointer transition-colors ${
                        addressId === String(a.id)
                          ? 'border-primary bg-primary-container/25'
                          : 'border-outline-variant hover:border-outline'
                      }`}
                    >
                      <input
                        type="radio"
                        name="savedAddress"
                        checked={addressId === String(a.id)}
                        onChange={() => {
                          setGpsCoords(null);
                          setAddressId(String(a.id));
                        }}
                        className="mt-1 accent-primary"
                      />
                      <div className="flex flex-col gap-0.5 text-body-md">
                        <span className="font-title text-label-lg text-on-surface">
                          {a.recipient_name} · <span className="tabular-nums">{a.phone}</span>
                          {a.is_default ? (
                            <span className="ml-2 px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
                              Mặc định
                            </span>
                          ) : null}
                        </span>
                        <span className="text-on-surface-variant text-body-sm">
                          {[a.street_address, a.ward, a.district, a.province].filter(Boolean).join(', ')}
                        </span>
                      </div>
                    </label>
                  ))}

                  <label
                    className={`flex items-center gap-3 p-gutter-md rounded-md border cursor-pointer transition-colors ${
                      !addressId ? 'border-primary bg-primary-container/25' : 'border-outline-variant hover:border-outline'
                    }`}
                  >
                    <input
                      type="radio"
                      name="savedAddress"
                      checked={!addressId}
                      onChange={openNewAddressForm}
                      className="accent-primary"
                    />
                    <span className="font-label text-label-lg text-on-surface">
                      Giao đến địa chỉ mới / Chỉnh sửa vị trí
                    </span>
                  </label>
                </div>
              )}

              {!addressId && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md p-gutter-md rounded-md bg-surface-container-low/60 border border-outline-variant">
                  <label className="flex flex-col gap-1.5 text-body-sm font-medium text-on-surface">
                    <span>Họ tên người nhận <span className="text-error">*</span></span>
                    <input
                      className="input w-full focus:border-primary focus:outline-none"
                      required
                      minLength={2}
                      placeholder="VD: Nguyễn Văn An"
                      value={address.recipientName}
                      onChange={(e) => updateField('recipientName', e.target.value)}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-body-sm font-medium text-on-surface">
                    <span>Số điện thoại <span className="text-error">*</span></span>
                    <input
                      className="input w-full tabular-nums focus:border-primary focus:outline-none"
                      type="tel"
                      required
                      minLength={8}
                      maxLength={20}
                      placeholder="VD: 0912345678"
                      value={address.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-body-sm font-medium text-on-surface">
                    <span>Tỉnh / Thành phố <span className="text-error">*</span></span>
                    <input
                      className="input w-full focus:border-primary focus:outline-none"
                      required
                      placeholder="VD: Hà Nội / TP. Hồ Chí Minh"
                      value={address.province}
                      onChange={(e) => updateField('province', e.target.value)}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-body-sm font-medium text-on-surface">
                    <span>Quận / Huyện</span>
                    <input
                      className="input w-full focus:border-primary focus:outline-none"
                      placeholder="VD: Quận Hoàn Kiếm"
                      value={address.district}
                      onChange={(e) => updateField('district', e.target.value)}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-body-sm font-medium text-on-surface">
                    <span>Phường / Xã <span className="text-error">*</span></span>
                    <input
                      className="input w-full focus:border-primary focus:outline-none"
                      required
                      placeholder="VD: Phường Tràng Tiền"
                      value={address.ward}
                      onChange={(e) => updateField('ward', e.target.value)}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-body-sm font-medium text-on-surface">
                    <span>Số nhà, tên đường <span className="text-error">*</span></span>
                    <input
                      className="input w-full focus:border-primary focus:outline-none"
                      required
                      placeholder="VD: Số 24 Tràng Tiền"
                      value={address.streetAddress}
                      onChange={(e) => updateField('streetAddress', e.target.value)}
                    />
                  </label>
                </div>
              )}

              <AddressMiniMap
                queries={mapQueries}
                externalCoords={gpsCoords}
                onLocateClick={handleUseCurrentLocation}
                onCoordsChange={handleCoordsChange}
                locating={locating}
              />
            </div>

            {/* Shipping & Payment */}
            <div className="card flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm m-0">2. Vận chuyển &amp; Thanh toán</h2>

              <div className="flex flex-col gap-2">
                <span className="font-label text-label-md text-on-surface-variant">Phương thức giao hàng</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  {['STANDARD', 'EXPRESS'].map((method) => (
                    <label
                      key={method}
                      className={`flex items-center gap-3 p-gutter-md rounded-md border cursor-pointer transition-colors ${
                        shippingMethod === method
                          ? 'border-primary bg-primary-container/25'
                          : 'border-outline-variant hover:border-outline'
                      }`}
                    >
                      <input
                        type="radio"
                        name="shippingMethod"
                        checked={shippingMethod === method}
                        onChange={() => setShippingMethod(method)}
                        className="accent-primary"
                      />
                      <span className="font-label text-label-lg">{SHIPPING_METHOD_LABELS[method]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-label text-label-md text-on-surface-variant">Phương thức thanh toán</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  {['COD', 'ONLINE'].map((method) => (
                    <label
                      key={method}
                      className={`flex items-center gap-3 p-gutter-md rounded-md border cursor-pointer transition-colors ${
                        paymentMethod === method
                          ? 'border-primary bg-primary-container/25'
                          : 'border-outline-variant hover:border-outline'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === method}
                        onChange={() => setPaymentMethod(method)}
                        className="accent-primary"
                      />
                      <span className="font-label text-label-lg">{PAYMENT_METHOD_LABELS[method]}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Summary Sidebar */}
          <aside className="card flex flex-col gap-gutter-md lg:sticky lg:top-24">
            <h2 className="font-headline text-headline-sm m-0">Đơn hàng ({items.length} sản phẩm)</h2>

            <div className="flex flex-col gap-2.5 max-h-64 overflow-auto pr-1 divide-y divide-outline-variant">
              {items.map((i) => (
                <div key={i.id} className="pt-2.5 first:pt-0 flex items-center justify-between gap-3 text-body-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={resolveCartItemImage(i)}
                      alt={i.product_name}
                      className="w-12 h-12 rounded object-cover border border-outline-variant bg-surface-container-low shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-medium text-on-surface m-0 truncate">{i.product_name}</p>
                      <span className="text-on-surface-variant">
                        {i.sku} × {i.quantity}
                      </span>
                    </div>
                  </div>
                  <span className="tabular-nums font-medium shrink-0">
                    {formatVnd(Number(i.selling_price || 0) * Number(i.quantity || 0))}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  className="input flex-1 focus:border-primary focus:outline-none"
                  placeholder="Nhập mã giảm giá"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                />
                <button type="button" className="btn btn-outline shrink-0" onClick={applyCoupon}>
                  Áp dụng
                </button>
              </div>
              <button
                type="button"
                aria-expanded={showMyVouchers}
                onClick={() => setShowMyVouchers((v) => !v)}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low/60 hover:border-primary text-on-surface font-label text-label-md cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[17px] text-primary" aria-hidden="true">sell</span>
                  <span>Voucher của tôi ({availableCoupons.length})</span>
                </span>
                <span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">
                  {showMyVouchers ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {showMyVouchers && (
                availableCoupons.length === 0 ? (
                  <p className="text-body-sm text-on-surface-variant m-0 px-1">
                    Hiện không có mã voucher khả dụng cho tài khoản của bạn.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-0.5">
                    {availableCoupons.map((c) => {
                      const active = couponCode.toUpperCase() === c.code.toUpperCase();
                      const discountText =
                        c.discount_type === 'PERCENT'
                          ? `Giảm ${Number(c.discount_value)}%${c.max_discount ? ` (tối đa ${formatVnd(c.max_discount)})` : ''}`
                          : `Giảm ${formatVnd(c.discount_value)}`;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            if (active) {
                              setCouponInput('');
                              setCouponCode('');
                            } else {
                              setCouponInput(c.code);
                              setCouponCode(c.code);
                            }
                          }}
                          className={`text-left p-2.5 rounded-lg border cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-primary-container/40 border-primary'
                              : 'bg-surface-container-lowest border-outline-variant hover:border-primary/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-semibold text-label-md text-primary">{c.code}</span>
                              <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] font-label text-on-surface-variant">
                                {c.apply_to === 'SHIPPING' ? 'Phí vận chuyển' : 'Tiền hàng'}
                              </span>
                            </div>
                            <div className="text-body-sm font-medium text-on-surface mt-0.5">{discountText}</div>
                            <div className="text-[11px] text-on-surface-variant">
                              {Number(c.min_order_value) > 0 ? `Đơn tối thiểu ${formatVnd(c.min_order_value)}` : 'Mọi đơn hàng'}
                              {c.ends_at ? ` · HSD ${new Date(c.ends_at).toLocaleDateString('vi-VN')}` : ''}
                            </div>
                          </div>
                          <span className={`font-label text-label-sm shrink-0 ${active ? 'text-primary font-semibold' : 'text-primary'}`}>
                            {active ? 'Đang chọn' : 'Chọn'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </div>

            {quote && (
              <div className="flex flex-col gap-2 text-body-md border-y border-outline-variant py-gutter-md">
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Tạm tính</span>
                  <span className="tabular-nums">{formatVnd(quote.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">
                    {quote.discountApplyTo === 'SHIPPING' ? 'Giảm phí vận chuyển' : 'Giảm giá tiền hàng'}
                  </span>
                  <span className="tabular-nums text-success">−{formatVnd(quote.discountTotal)}</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">Phí vận chuyển</span>
                    <span className={`tabular-nums ${Number(quote.shippingFee) === 0 ? 'text-success font-medium' : ''}`}>
                      {Number(quote.shippingFee) === 0 ? 'Miễn phí (0 ₫)' : formatVnd(quote.shippingFee)}
                    </span>
                  </div>
                  {quote.distanceKm !== null && quote.distanceKm !== undefined && (
                    <span className="text-body-sm text-on-surface-variant text-right">
                      Từ {quote.nearestStoreName}: {quote.distanceKm} km
                      {quote.freeShippingApplied
                        ? ' (Miễn phí dưới 4 km)'
                        : ` (Tính phí ${quote.billableKm} km từ km thứ 5)`}
                    </span>
                  )}
                </div>
                <div className="flex justify-between pt-2 border-t border-outline-variant">
                  <span className="font-title text-title-md">Tổng thanh toán</span>
                  <span className="font-headline text-headline-sm text-primary tabular-nums">
                    {formatVnd(quote.total)}
                  </span>
                </div>
              </div>
            )}

            {error && <p role="alert" className="error-text m-0">{error}</p>}

            <button className="btn w-full justify-center" disabled={!quote || busy || !orderItems.length}>
              {busy ? 'Đang xử lý đơn hàng...' : paymentMethod === 'ONLINE' ? 'Đặt hàng & Thanh toán VNPay' : 'Xác nhận đặt hàng'}
            </button>
          </aside>
        </form>
      )}
    </section>
  );
}
