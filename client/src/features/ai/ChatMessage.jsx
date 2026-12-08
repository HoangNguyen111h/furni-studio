import { Link } from 'react-router-dom';
import { formatVnd } from '../../services/api.js';
import { resolveMediaUrl } from '../../services/media.js';

const STORE_ACTIONS = {
  CART: { to: '/cart', label: 'Mở giỏ hàng' },
  ORDERS: { to: '/orders', label: 'Xem đơn hàng' },
  CONTACT: { to: '/contact', label: 'Liên hệ cửa hàng' },
};

/** Thẻ sản phẩm gợi ý hiển thị bên trong bong bóng chat AI. */
export function ChatProductCard({ product, onNavigate }) {
  const imgSrc = resolveMediaUrl(product.image_public_id, product.image_version, {
    transform: 'c_fill,w_160,h_160',
  });
  return (
    <Link
      to={`/products/${product.product_id}?variant=${product.variant_id}`}
      onClick={onNavigate}
      className="group flex items-center gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 text-on-surface transition-colors hover:border-primary"
    >
      <span
        className="relative flex size-[76px] shrink-0 items-center justify-center overflow-hidden rounded-md bg-secondary-container text-secondary"
        aria-hidden="true"
      >
        <span className="material-symbols-outlined">chair</span>
        {imgSrc && (
          <img
            src={imgSrc}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
            onError={(event) => {
              event.currentTarget.style.display = 'none';
            }}
          />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block font-label text-label-md text-on-surface group-hover:text-primary">
          {product.name}
        </strong>
        <span className="mt-1 block font-title text-title-md text-primary">
          {formatVnd(product.selling_price)}
        </span>
        {(product.color_name || product.material_name) && (
          <span className="block text-body-sm text-on-surface-variant">
            {[product.color_name, product.material_name].filter(Boolean).join(' · ')}
          </span>
        )}
        {product.length_cm && product.width_cm && (
          <span className="block text-body-sm text-on-surface-variant">
            {Number(product.length_cm)} × {Number(product.width_cm)}
            {product.height_cm ? ` × ${Number(product.height_cm)}` : ''} cm
          </span>
        )}
        <span className="mt-1 block text-body-sm text-primary">Xem mẫu →</span>
      </span>
    </Link>
  );
}

/** Hiển thị một tin nhắn trong hội thoại tư vấn AI (người dùng hoặc trợ lý kèm sản phẩm/nút điều hướng). */
export function ChatMessage({ message, onNavigate }) {
  const isUser = message.role === 'USER';
  const action = !isUser && STORE_ACTIONS[message.action];
  return (
    <div className={`flex gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
      {!isUser && (
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-container text-primary"
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-[16px]">chair</span>
        </span>
      )}
      <div className="min-w-0 max-w-[88%]">
        {!isUser && (
          <span className="mb-1 block font-label text-[11px] font-semibold text-primary">FURNI AI</span>
        )}
        <div
          className={`space-y-3 rounded-xl px-3.5 py-2.5 font-body text-body-md leading-6 ${
            isUser
              ? 'rounded-br-sm bg-primary text-on-primary'
              : 'rounded-bl-sm border border-outline-variant bg-surface-container-lowest'
          }`}
        >
          <p className="whitespace-pre-wrap">{message.content}</p>
          {(message.products || []).map((product) => (
            <div key={product.variant_id} className="space-y-2">
              {product.reason && <p className="whitespace-pre-wrap">{product.reason}</p>}
              <ChatProductCard product={product} onNavigate={onNavigate} />
            </div>
          ))}
          {!isUser && message.closing && <p className="whitespace-pre-wrap">{message.closing}</p>}
          {action && (
            <Link to={action.to} onClick={onNavigate} className="btn btn-outline btn-sm w-full justify-center">
              {action.label} →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
