import { Link } from 'react-router-dom';
import { formatVnd } from '../../../services/api.js';
import { getRoomLabel } from '../../../services/labels.js';
import { resolveMediaUrl } from '../../../services/media.js';

/** Thẻ hiển thị tóm tắt sản phẩm trong lưới danh mục. */
export function ProductCard({ product }) {
  const imgUrl = resolveMediaUrl(product.primary_image_public_id, product.primary_image_version, {
    fallback: '/images/cat-sofa.jpg',
  });

  return (
    <Link
      to={`/products/${product.slug || product.id}`}
      className="group bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden flex flex-col justify-between hover:border-primary transition-colors duration-state-change"
    >
      <div>
        <div className="bg-surface-container-low aspect-[4/3] overflow-hidden">
          <img
            src={imgUrl}
            alt={product.name}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-surface-enter"
          />
        </div>
        <div className="p-gutter-md flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-secondary uppercase tracking-wider">
              {getRoomLabel(product.room_type)}
            </span>
          </div>
          <h3 className="font-title text-title-md text-on-surface m-0 line-clamp-2 group-hover:text-primary transition-colors">
            {product.name}
          </h3>
        </div>
      </div>
      <div className="px-gutter-md pb-gutter-md pt-1 flex items-center justify-between gap-2">
        <span className="font-title text-title-md text-primary tabular-nums">
          {product.min_price ? formatVnd(product.min_price) : 'Liên hệ'}
        </span>
        <span className="font-label text-label-sm text-on-surface-variant group-hover:text-primary">
          Chi tiết →
        </span>
      </div>
    </Link>
  );
}
