import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../app/AuthContext.jsx';
import { resolveCartItemImage, useCart } from '../../../app/CartContext.jsx';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest, formatVnd } from '../../../services/api.js';
import { useDocumentMeta } from '../../../services/seo.js';
import { ProductCard } from '../components/ProductCard.jsx';
import { ProductCompareModal } from '../components/ProductCompareModal.jsx';
import { ProductGallery } from '../components/ProductGallery.jsx';
import { ProductReviewsTab } from '../components/ProductReviewsTab.jsx';
import { VariantSelector } from '../components/VariantSelector.jsx';
import { useProductDetail } from '../hooks/useProductDetail.js';
import { openChat } from '../../ai/openChat.js';
import { getProductImageUrl } from '../../orders/orderLabels.js';

const ROOM_LABELS = {
  LIVING_ROOM: 'Phòng khách',
  DINING_ROOM: 'Phòng ăn',
  BEDROOM: 'Phòng ngủ',
  HOME_OFFICE: 'Phòng làm việc',
  BALCONY: 'Ban công',
  ENTRYWAY: 'Sảnh',
};

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedVariantId = searchParams.get('variant');
  const { user } = useAuth();
  const { refreshCart, flyToCart } = useCart();
  const notify = useNotification();
  const { product, related, loading, error } = useProductDetail(id);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);
  const [bottomTab, setBottomTab] = useState('desc');
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    setCompareOpen(false);
  }, [id]); // 'desc' | 'warranty' | 'reviews'

  useDocumentMeta({
    title: product?.name || 'Chi tiết sản phẩm',
    description: product?.description || undefined,
    canonicalPath: product ? `/products/${product.slug || product.id}` : undefined,
  });

  useEffect(() => {
    if (product?.variants?.length) {
      const inStock = product.variants.find((v) => Number(v.available_qty) > 0);
      const requested = product.variants.find((v) => String(v.id) === requestedVariantId);
      setSelectedVariantId(String((requested || inStock || product.variants[0]).id));
      setQuantity(1);
    }
  }, [product, requestedVariantId]);

  if (loading) {
    return <div className="card text-on-surface-variant">Đang tải chi tiết sản phẩm...</div>;
  }
  if (error) {
    return (
      <div className="card text-center py-gutter-xl">
        <p className="error-text mb-gutter-md">{error}</p>
        <Link to="/catalog" className="btn btn-outline">
          ← Quay lại danh mục sản phẩm
        </Link>
      </div>
    );
  }
  if (!product) return null;

  const variant = product.variants?.find((v) => String(v.id) === selectedVariantId);
  const availableQty = Number(variant?.available_qty || 0);
  const roomLabel = ROOM_LABELS[product.room_type] || product.room_type;
  const reviews = product.reviews || [];
  const averageRating = reviews.length
    ? (reviews.reduce((sum, review) => sum + Number(review.rating), 0) / reviews.length).toFixed(1)
    : null;

  function consultProduct() {
    if (!variant) return;
    const image = product.images?.find((item) => String(item.variant_id) === String(variant.id))
      || product.images?.find((item) => !item.variant_id);
    openChat({ ...variant, variant_id: String(variant.id), product_id: String(product.id), name: product.name,
      image_public_id: image?.public_id, image_version: image?.version });
  }

  async function addSelectedToCart(e, { buyNow = false } = {}) {
    if (!variant || availableQty <= 0) return;

    const btnEl = e?.currentTarget;
    const heroEl = document.querySelector('[data-product-hero-img="true"]');
    const sourceRect = btnEl?.getBoundingClientRect() || heroEl?.getBoundingClientRect();
    const matchedImage =
      product.images?.find((img) => String(img.variant_id) === String(variant.id)) ||
      product.images?.[0];
    const imageUrl =
      heroEl?.getAttribute('src') ||
      resolveCartItemImage(
        matchedImage ? { image_public_id: matchedImage.public_id, image_version: matchedImage.version } : null
      );

    if (buyNow) {
      const buyNowItem = {
        id: `buy-now-${variant.id}`,
        variant_id: String(variant.id),
        product_id: String(product.id),
        sku: variant.sku,
        product_name: product.name,
        color_name: variant.color_name,
        material_name: variant.material_name,
        selling_price: variant.selling_price,
        image_public_id: matchedImage?.public_id || null,
        image_version: matchedImage?.version || null,
        quantity,
      };
      sessionStorage.setItem('buy_now_item', JSON.stringify(buyNowItem));
      if (!user) {
        notify.info('Vui lòng đăng nhập để tiếp tục thanh toán.');
        navigate('/login', { state: { returnTo: '/checkout?mode=buy_now', buyNowItem } });
        return;
      }
      navigate('/checkout?mode=buy_now', { state: { buyNowItem } });
      return;
    }

    if (!user) {
      const localCart = JSON.parse(localStorage.getItem('guest_cart') || '[]');
      const existing = localCart.find((i) => i.variantId === String(variant.id));
      if (Number(existing?.quantity || 0) + quantity > Math.min(100, availableQty)) {
        notify.error(`Sản phẩm hiện chỉ còn ${availableQty} chiếc. Vui lòng kiểm tra lại số lượng trong giỏ.`);
        return;
      }
      if (existing) {
        existing.quantity += quantity;
        existing.imageUrl = existing.imageUrl || imageUrl;
        existing.product_name = existing.product_name || product.name;
        existing.selling_price = existing.selling_price || variant.selling_price;
      } else {
        localCart.push({
          variantId: String(variant.id),
          productId: String(product.id),
          sku: variant.sku,
          product_name: product.name,
          color_name: variant.color_name,
          material_name: variant.material_name,
          selling_price: variant.selling_price,
          imageUrl,
          quantity,
        });
      }
      localStorage.setItem('guest_cart', JSON.stringify(localCart));
      refreshCart();
      flyToCart({ sourceRect, imageUrl });
      notify.success(`Đã thêm ${quantity} × ${variant.sku} vào giỏ hàng.`);
      return;
    }

    setAdding(true);
    try {
      await apiRequest('/cart/items', {
        method: 'POST',
        body: { variantId: String(variant.id), quantity },
      });
      await refreshCart();
      flyToCart({ sourceRect, imageUrl });
      notify.success(`Đã thêm ${quantity} × ${variant.sku} vào giỏ hàng.`);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-body-sm text-on-surface-variant">
        <Link to="/" className="hover:text-primary">Trang chủ</Link>
        <span>/</span>
        <Link to="/catalog" className="hover:text-primary">Sản phẩm</Link>
        <span>/</span>
        <span className="text-on-surface font-medium truncate">{product.name}</span>
      </nav>

      {/* Main 2-column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <div className="lg:col-span-7">
          <ProductGallery
            images={product.images}
            selectedVariantId={selectedVariantId}
            productName={product.name}
          />
        </div>

        {/* Compact Buy Box & Key Specs */}
        <div className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 text-body-sm">
              <div className="flex items-center gap-2">
                <span className="badge badge-accent">{roomLabel}</span>
                {variant && (
                  <span className="text-on-surface-variant tabular-nums">SKU: {variant.sku}</span>
                )}
              </div>
              {variant && (
                <span className={`font-medium ${availableQty > 0 ? 'text-success' : 'text-error'}`}>
                  {availableQty > 0 ? `Còn ${availableQty}` : 'Hết hàng'}
                </span>
              )}
            </div>

            <h1 className="font-headline text-headline-md text-on-surface m-0 mt-1">
              {product.name}
            </h1>

            {averageRating && <button type="button" className="self-start text-body-sm text-primary hover:underline"
              onClick={() => { setBottomTab('reviews'); document.getElementById('product-reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
              <span className="text-warning" aria-hidden="true">★</span> {averageRating}/5 · Xem {reviews.length} đánh giá của khách hàng
            </button>}

            {variant && (
              <div className="font-title text-headline-md text-primary tabular-nums font-semibold">
                {formatVnd(variant.selling_price)}
              </div>
            )}
          </div>

          <hr className="border-0 border-t border-outline-variant m-0" />

          <VariantSelector
            variants={product.variants}
            selectedId={selectedVariantId}
            onSelect={(vId) => {
              setSelectedVariantId(vId);
              setQuantity(1);
            }}
          />

          {/* Quantity + CTA */}
          <div className="flex flex-col gap-3 pt-2">
            <div className="flex items-center gap-3">
              <span className="font-label text-label-md text-on-surface-variant">Số lượng</span>
              <div className="inline-flex items-center border border-outline-variant rounded-lg h-10 bg-surface-container-lowest overflow-hidden">
                <button
                  type="button"
                  aria-label="Giảm số lượng"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-10 h-full flex items-center justify-center hover:bg-surface-container-low disabled:opacity-40 cursor-pointer transition-colors"
                >
                  −
                </button>
                <span className="w-10 text-center font-label text-label-md tabular-nums border-x border-outline-variant/60 leading-10">{quantity}</span>
                <button
                  type="button"
                  aria-label="Tăng số lượng"
                  disabled={quantity >= availableQty}
                  onClick={() => setQuantity((q) => Math.min(availableQty, q + 1))}
                  className="w-10 h-full flex items-center justify-center hover:bg-surface-container-low disabled:opacity-40 cursor-pointer transition-colors"
                >
                  +
                </button>
              </div>
              {variant && (
                <span className="text-body-sm text-on-surface-variant tabular-nums">
                  {availableQty > 0 ? `(${availableQty} có sẵn)` : '(Tạm hết hàng)'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!variant || availableQty <= 0 || adding || buyingNow}
                onClick={(e) => addSelectedToCart(e)}
                className="h-11 px-4 rounded-lg border border-primary/35 bg-primary-container/50 text-primary hover:bg-primary-container transition-colors duration-state-change font-label text-label-md font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">add_shopping_cart</span>
                <span>{adding ? 'Đang thêm...' : availableQty > 0 ? 'Thêm vào giỏ' : 'Hết hàng'}</span>
              </button>

              <button
                type="button"
                disabled={!variant || availableQty <= 0 || adding || buyingNow}
                onClick={(e) => addSelectedToCart(e, { buyNow: true })}
                className="h-11 px-4 rounded-lg bg-primary text-on-primary hover:bg-on-primary-container transition-colors duration-state-change font-label text-label-md font-semibold inline-flex items-center justify-center cursor-pointer disabled:opacity-45 shadow-sm"
              >
                <span>{buyingNow ? 'Đang chuyển...' : availableQty > 0 ? 'Mua ngay' : 'Tạm hết hàng'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={consultProduct}
                disabled={!variant}
                className="h-9 px-3 rounded-lg bg-surface-container-low/80 text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors duration-state-change font-label text-label-md inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">forum</span>
                <span>Tư vấn sản phẩm</span>
              </button>

              <button
                type="button"
                onClick={() => setCompareOpen(true)}
                className="h-9 px-3 rounded-lg bg-surface-container-low/80 text-on-surface-variant hover:bg-surface-container hover:text-on-surface font-label text-label-md inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">compare_arrows</span>
                <span>So sánh</span>
              </button>
            </div>
          </div>

          {/* Compact Technical Specs */}
          {variant && (
            <dl className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-md grid grid-cols-2 gap-y-2 gap-x-3 text-body-sm m-0">
              <dt className="text-on-surface-variant">Kích thước (D×R×C)</dt>
              <dd className="m-0 tabular-nums font-medium text-right">
                {variant.length_cm} × {variant.width_cm} × {variant.height_cm} cm
              </dd>
              {variant.weight_kg && (
                <>
                  <dt className="text-on-surface-variant">Trọng lượng</dt>
                  <dd className="m-0 tabular-nums font-medium text-right">{variant.weight_kg} kg</dd>
                </>
              )}
              <dt className="text-on-surface-variant">Chất liệu</dt>
              <dd className="m-0 font-medium text-right">{variant.material_name}</dd>
              <dt className="text-on-surface-variant">Màu sắc</dt>
              <dd className="m-0 font-medium text-right">{variant.color_name}</dd>
              <dt className="text-on-surface-variant">Lắp đặt</dt>
              <dd className="m-0 font-medium text-right">
                {product.assembly_required ? 'Lắp đặt tại nhà' : 'Nguyên khối'}
              </dd>
            </dl>
          )}
        </div>
      </div>

      {/* Bottom Tabbed Section: Mô tả | Thông tin bảo hành | Đánh giá */}
      <section id="product-reviews" className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden scroll-mt-24">
        <div className="flex flex-wrap border-b border-outline-variant bg-surface-container-low/50 px-gutter-lg gap-gutter-lg">
          {[
            { key: 'desc', label: 'Mô tả sản phẩm' },
            { key: 'warranty', label: 'Thông tin bảo hành' },
            { key: 'reviews', label: `Đánh giá (${reviews.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setBottomTab(t.key)}
              className={`py-3.5 font-label text-label-lg border-b-2 cursor-pointer transition-colors ${
                bottomTab === t.key
                  ? 'border-primary text-primary font-semibold'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-gutter-lg">
          {bottomTab === 'desc' && (
            <p className="font-body text-body-lg text-on-surface-variant whitespace-pre-line m-0 max-w-prose leading-relaxed">
              {product.description}
            </p>
          )}

          {bottomTab === 'warranty' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg text-body-md">
              <div className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-md flex flex-col gap-2">
                <h3 className="font-title text-title-md m-0">Chính sách bảo hành chính hãng</h3>
                <p className="m-0 text-on-surface-variant">
                  Sản phẩm được bảo hành kết cấu khung và lỗi kỹ thuật trong{' '}
                  <strong className="text-on-surface">{product.warranty_months} tháng</strong> kể từ ngày giao nhận hoàn tất.
                </p>
                <p className="m-0 text-on-surface-variant">
                  Dịch vụ lắp đặt:{' '}
                  <strong className="text-on-surface">
                    {product.assembly_required ? 'Kỹ thuật viên lắp đặt tận nơi miễn phí nội thành' : 'Giao nguyên khối sẵn dùng'}
                  </strong>.
                </p>
              </div>
              <div className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-md flex flex-col gap-2">
                <h3 className="font-title text-title-md m-0">Hướng dẫn bảo quản &amp; Đổi trả</h3>
                <ul className="m-0 pl-5 text-on-surface-variant flex flex-col gap-1">
                  <li>Tránh đặt sản phẩm gỗ tự nhiên dưới ánh nắng gắt hoặc nơi ẩm ướt kéo dài.</li>
                  <li>Lau sạch bề mặt bằng khăn mềm ẩm, không dùng hóa chất tẩy rửa mạnh.</li>
                  <li>Hỗ trợ yêu cầu đổi/trả trong trường hợp lỗi sản xuất hoặc hư hỏng khi vận chuyển.</li>
                </ul>
              </div>
            </div>
          )}

          {bottomTab === 'reviews' && (
            <ProductReviewsTab reviews={reviews} averageRating={averageRating} />
          )}
        </div>
      </section>

      {related.length > 0 && (
        <section className="flex flex-col gap-gutter-md pt-gutter-md border-t border-outline-variant">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="font-label text-label-sm uppercase tracking-wider text-secondary">
                Gợi ý dành cho bạn
              </span>
              <h2 className="font-headline text-headline-sm m-0 mt-1">Sản phẩm tương tự</h2>
            </div>
            <Link
              to={`/catalog?categoryId=${product.category_id}`}
              className="font-label text-label-md text-primary hover:underline"
            >
              Xem thêm →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      <ProductCompareModal
        open={compareOpen}
        currentProduct={product}
        onClose={() => setCompareOpen(false)}
      />
    </div>
  );
}
