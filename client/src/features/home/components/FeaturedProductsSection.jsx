import { Link } from 'react-router-dom';
import { formatVnd } from '../../../services/api.js';
import { getRoomLabel } from '../../../services/labels.js';
import { resolveMediaUrl } from '../../../services/media.js';

function toProductImg(p) {
  return resolveMediaUrl(p.primary_image_public_id, p.primary_image_version, { fallback: '/images/cat-sofa.jpg' });
}

/**
 * Khối hiển thị tối đa 3 sản phẩm bán chạy nhất trên trang chủ.
 * @param {object} props
 * @param {Array<object>} [props.products]
 */
export function FeaturedProductsSection({ products = [] }) {
  const items = products.slice(0, 3);

  return (
    <section className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin pb-section-lg">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md mb-gutter-xl">
        <div>
          <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Sản phẩm bán chạy nhất
          </h2>
          <p className="font-body text-body-md text-on-surface-variant mt-gutter-xs">
            3 thiết kế được khách hàng lựa chọn nhiều nhất tại FURNI STUDIO.
          </p>
        </div>
        <Link to="/catalog" className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary hover:underline">
          <span>Xem tất cả sản phẩm</span>
          <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="card text-on-surface-variant">Đang tải sản phẩm bán chạy...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
          {items.map((p) => {
            const avail = Number(p.total_available || 0);
            const stockLabel = avail > 0 ? `Còn ${avail} sản phẩm` : 'Hết hàng';
            const stockClass = avail > 5 ? 'text-success' : avail > 0 ? 'text-warning' : 'text-error';

            return (
              <article
                key={p.id}
                className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden flex flex-col justify-between hover:border-primary transition-colors"
              >
                <div>
                  <div className="bg-surface-container-low aspect-[4/3] overflow-hidden">
                    <img src={toProductImg(p)} alt={p.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-gutter-lg flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-md text-secondary uppercase tracking-wider">
                        {getRoomLabel(p.room_type)}
                      </span>
                      <span className={`font-label text-label-md ${stockClass}`}>{stockLabel}</span>
                    </div>
                    <h3 className="font-title text-title-lg text-on-surface line-clamp-2">{p.name}</h3>
                    <p className="font-title text-title-md text-primary tabular-nums pt-gutter-xs">
                      {p.min_price ? formatVnd(p.min_price) : 'Liên hệ'}
                    </p>
                  </div>
                </div>
                <footer className="px-gutter-lg pb-gutter-lg flex items-center gap-gutter-sm">
                  <Link
                    to={`/products/${p.slug || p.id}`}
                    className="flex-1 text-center py-2.5 px-gutter-md rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container transition-colors duration-state-change"
                  >
                    Xem chi tiết
                  </Link>
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
