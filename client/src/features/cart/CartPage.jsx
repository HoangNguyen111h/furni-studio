import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext.jsx';
import { resolveCartItemImage, useCart } from '../../app/CartContext.jsx';
import { useNotification } from '../../app/NotificationContext.jsx';
import { apiRequest, formatVnd } from '../../services/api.js';

/** Trang giỏ hàng: hỗ trợ cập nhật số lượng cho cả khách vãng lai (localStorage) và tài khoản đã đăng nhập. */
export function CartPage() {
  const { user } = useAuth();
  const { refreshCart } = useCart();
  const notify = useNotification();
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function refresh() {
    if (user) {
      setItems((await apiRequest('/cart')).data.items || []);
    } else {
      try {
        setItems(JSON.parse(localStorage.getItem('guest_cart') || '[]'));
      } catch {
        setItems([]);
      }
    }
  }

  useEffect(() => {
    refresh().catch((err) => setError(err.message));
  }, [user]);

  async function change(item, quantity) {
    setError('');
    setBusy(true);
    try {
      if (user) {
        await apiRequest(`/cart/items/${item.id}`, {
          method: quantity ? 'PATCH' : 'DELETE',
          body: quantity ? { quantity } : undefined,
        });
      } else {
        const next = items.filter((i) => i.variantId !== item.variantId);
        if (quantity) next.push({ ...item, quantity });
        localStorage.setItem('guest_cart', JSON.stringify(next));
      }
      await refresh();
      await refreshCart();
      if (!quantity) notify?.info('Đã xóa sản phẩm khỏi giỏ hàng.');
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
      // Khi có xung đột tồn kho (409), tải lại giỏ để đồng bộ số lượng khả dụng mới nhất từ server.
      if (user && err.status === 409) await refresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  const subtotal = items.reduce((sum, item) => sum + Number(item.selling_price || 0) * Number(item.quantity || 0), 0);
  const totalCount = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const hasUnavailableItems = user && items.some((item) => Number(item.available_qty) < Number(item.quantity));

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline-variant pb-gutter-md">
        <div>
          <span className="font-label text-label-sm uppercase tracking-wider text-secondary">
            FURNI STUDIO
          </span>
          <h1 className="font-headline text-headline-lg m-0 mt-1">Giỏ hàng của bạn</h1>
        </div>
        <Link to="/catalog" className="font-label text-label-md text-primary hover:underline">
          ← Tiếp tục chọn sản phẩm
        </Link>
      </div>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {!items.length ? (
        <div className="card text-center py-gutter-xl flex flex-col items-center gap-gutter-md">
          <p className="font-title text-title-lg m-0">Giỏ hàng đang trống</p>
          <p className="muted m-0">Khám phá bộ sưu tập nội thất Japandi để chọn món đồ phù hợp với không gian của bạn.</p>
          <Link to="/catalog" className="btn">Xem sản phẩm</Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-gutter-lg items-start">
          <div className="card p-0 overflow-hidden">
            <div className="divide-y divide-outline-variant">
              {items.map((item) => {
                const maxQty = user && item.available_qty !== undefined ? Math.max(0, Math.min(100, Number(item.available_qty))) : 100;
                const price = Number(item.selling_price || 0);
                const lineTotal = price * Number(item.quantity || 0);
                const imgUrl = resolveCartItemImage(item);
                const productId = item.product_id || item.productId;
                return (
                  <div
                    key={item.id || item.variantId}
                    className="p-gutter-md sm:p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                  >
                    <div className="flex items-center gap-gutter-md min-w-0">
                      {productId ? (
                        <Link
                          to={`/products/${productId}`}
                          className="w-20 h-20 sm:w-24 sm:h-24 rounded-md overflow-hidden border border-outline-variant bg-surface-container-low shrink-0 block"
                        >
                          <img
                            src={imgUrl}
                            alt={item.product_name || item.sku || 'Sản phẩm'}
                            className="w-full h-full object-cover hover:scale-105 transition-transform duration-surface-enter"
                          />
                        </Link>
                      ) : (
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-md overflow-hidden border border-outline-variant bg-surface-container-low shrink-0">
                          <img
                            src={imgUrl}
                            alt={item.product_name || item.sku || 'Sản phẩm'}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}

                      <div className="flex flex-col gap-1 min-w-0">
                        <span className="font-label text-label-sm text-secondary uppercase tracking-wider">
                          SKU: {item.sku || item.variantId}
                        </span>
                        {user && maxQty < Number(item.quantity) && <span className="text-body-sm text-error" role="status">
                          {maxQty === 0 ? 'Sản phẩm hiện đã hết hàng. Vui lòng xóa khỏi giỏ.' : `Hiện chỉ còn ${maxQty} sản phẩm. Vui lòng giảm số lượng.`}
                        </span>}
                        {productId ? (
                          <Link
                            to={`/products/${productId}`}
                            className="font-title text-title-md text-on-surface hover:text-primary transition-colors truncate"
                          >
                            {item.product_name || 'Sản phẩm đã chọn'}
                          </Link>
                        ) : (
                          <h2 className="font-title text-title-md text-on-surface m-0">
                            {item.product_name || 'Sản phẩm đã chọn'}
                          </h2>
                        )}
                        {(item.color_name || item.material_name) && (
                          <span className="text-body-sm text-on-surface-variant">
                            {[item.color_name, item.material_name].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        <div className="flex flex-wrap items-center gap-3 text-body-sm text-on-surface-variant">
                          <span className="tabular-nums">
                            {price ? formatVnd(price) : 'Giá cập nhật khi đăng nhập'}
                          </span>
                          {user && item.available_qty !== undefined && (
                            <span>· Còn {item.available_qty} sản phẩm</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-gutter-md shrink-0">
                      <div className="inline-flex items-center border border-outline-variant rounded-sm bg-surface-container-lowest">
                        <button
                          type="button"
                          className="w-8 h-9 flex items-center justify-center text-on-surface hover:bg-surface-container-low disabled:opacity-40 cursor-pointer"
                          disabled={busy || item.quantity <= 1 || maxQty === 0}
                          onClick={() => change(item, item.quantity - 1)}
                          aria-label="Giảm số lượng"
                        >
                          −
                        </button>
                        <input
                          className="w-12 h-9 text-center font-label text-label-lg tabular-nums bg-transparent border-x border-outline-variant focus:outline-none"
                          type="number"
                          min="1"
                          max={maxQty}
                          aria-label={`Số lượng ${item.sku || item.variantId}`}
                          value={item.quantity}
                          disabled={busy || maxQty === 0}
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            if (Number.isInteger(n) && n >= 1 && n <= maxQty) change(item, n);
                          }}
                        />
                        <button
                          type="button"
                          className="w-8 h-9 flex items-center justify-center text-on-surface hover:bg-surface-container-low disabled:opacity-40 cursor-pointer"
                          disabled={busy || item.quantity >= maxQty}
                          onClick={() => change(item, item.quantity + 1)}
                          aria-label="Tăng số lượng"
                        >
                          +
                        </button>
                      </div>

                      {price > 0 && (
                        <span className="font-title text-title-md text-primary tabular-nums min-w-[110px] text-right">
                          {formatVnd(lineTotal)}
                        </span>
                      )}

                      <button
                        className="btn btn-outline btn-sm text-error border-outline-variant hover:border-error"
                        type="button"
                        disabled={busy}
                        onClick={() => change(item, 0)}
                      >
                        Xóa
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <aside className="card flex flex-col gap-gutter-md lg:sticky lg:top-24">
            <h2 className="font-headline text-headline-sm m-0">Tóm tắt đơn hàng</h2>
            <div className="flex flex-col gap-2 text-body-md border-y border-outline-variant py-gutter-md">
              <div className="flex justify-between gap-2">
                <span className="text-on-surface-variant">Số lượng</span>
                <span className="tabular-nums font-medium">{totalCount} sản phẩm</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-on-surface-variant">Tạm tính</span>
                <span className="font-title text-title-lg text-primary tabular-nums">
                  {user ? formatVnd(subtotal) : '—'}
                </span>
              </div>
            </div>
            {user ? (
              hasUnavailableItems ? (
                <p className="m-0 rounded-md bg-error-container p-3 text-body-sm text-error" role="alert">
                  Một số sản phẩm không còn đủ hàng. Hãy điều chỉnh số lượng hoặc xóa sản phẩm trước khi thanh toán.
                </p>
              ) : (
                <Link className="btn w-full justify-center" to="/checkout">
                  Tiến hành thanh toán
                </Link>
              )
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-body-sm text-on-surface-variant m-0">
                  Đăng nhập để đồng bộ giỏ hàng, kiểm tra tồn kho thực tế và áp dụng mã giảm giá.
                </p>
                <Link className="btn w-full justify-center" to="/login">
                  Đăng nhập để đặt hàng
                </Link>
              </div>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}
