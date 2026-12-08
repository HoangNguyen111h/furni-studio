import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

const CATEGORY_IMAGES = {
  ban: '/images/cat-dining.jpg',
  ghe: '/images/cat-sofa.jpg',
  giuong: '/images/cat-bed.jpg',
  tu: '/images/cat-cabinet.jpg',
  ke: '/images/cat-shelf.jpg',
  guong: '/images/cat-mirror.jpg',
  'den-trang-tri': '/images/cat-lighting.jpg',
};

const DEFAULT_IMAGES = [
  '/images/cat-sofa.jpg',
  '/images/cat-dining.jpg',
  '/images/cat-lounge.jpg',
  '/images/cat-lighting.jpg',
  '/images/hero-living-room.jpg',
  '/images/room-after.jpg',
];

/**
 * Slider ngang hiển thị các danh mục thiết kế gốc trên trang chủ, tự động trượt và tạm dừng khi hover/focus.
 * @param {object} props
 * @param {Array<object>} [props.categories]
 */
export function CategoriesSection({ categories = [] }) {
  const trackRef = useRef(null);
  const [paused, setPaused] = useState(false);

  const items = useMemo(() => {
    // Ưu tiên danh mục gốc để tránh trùng lặp với danh mục con; fallback toàn bộ nếu cây phẳng.
    const roots = categories.filter((c) => !c.parent_id);
    const list = roots.length > 0 ? roots : categories;
    return list.map((c, idx) => {
      const childCount = categories.filter((sub) => String(sub.parent_id) === String(c.id)).length;
      return {
        id: c.id,
        name: c.name,
        subtitle: childCount > 0 ? `${childCount} dòng sản phẩm` : 'Khám phá thiết kế sẵn hàng',
        image: CATEGORY_IMAGES[c.slug] || DEFAULT_IMAGES[idx % DEFAULT_IMAGES.length],
        to: `/catalog?category=${c.slug || c.id}`,
      };
    });
  }, [categories]);

  function slideBy(direction) {
    const el = trackRef.current;
    if (!el) return;
    const step = 280;
    // Cuộn vòng lặp về đầu hoặc cuối khi chạm mép băng chuyền.
    if (direction > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 8) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    } else if (direction < 0 && el.scrollLeft <= 8) {
      el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
    } else {
      el.scrollBy({ left: direction * step, behavior: 'smooth' });
    }
  }

  useEffect(() => {
    if (paused || items.length <= 1) return undefined;
    const timer = setInterval(() => {
      const el = trackRef.current;
      if (!el) return;
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 8) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: 280, behavior: 'smooth' });
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [paused, items.length]);

  return (
    <section className="bg-surface-container-lowest border-y border-outline-variant py-section-sm lg:py-section-lg">
      <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md mb-gutter-xl">
          <div>
            <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
              Danh mục thiết kế
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-gutter-xs">
              Từng món đồ được tính toán tỷ lệ phù hợp với diện tích căn hộ Việt Nam.
            </p>
          </div>
          <Link to="/catalog" className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary hover:underline">
            <span>Xem toàn bộ danh mục</span>
            <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </Link>
        </div>

        {items.length === 0 ? (
          <p className="text-body-md text-on-surface-variant m-0">Đang tải danh mục thiết kế...</p>
        ) : (
          <div
            className="relative group/slider"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocusCapture={() => setPaused(true)}
            onBlurCapture={() => setPaused(false)}
          >
            {items.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Danh mục trước"
                  onClick={() => slideBy(-1)}
                  className="hidden sm:flex items-center justify-center absolute left-1 top-1/2 -translate-y-1/2 z-10 w-8 h-16 rounded-full text-on-surface/15 group-hover/slider:text-on-surface/45 hover:!text-on-surface/80 hover:bg-surface/50 transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[24px] font-light" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Danh mục tiếp theo"
                  onClick={() => slideBy(1)}
                  className="hidden sm:flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 z-10 w-8 h-16 rounded-full text-on-surface/15 group-hover/slider:text-on-surface/45 hover:!text-on-surface/80 hover:bg-surface/50 transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[24px] font-light" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </>
            )}

            <div
              ref={trackRef}
              className="flex gap-gutter-lg overflow-x-auto scroll-smooth pb-2"
              style={{ scrollbarWidth: 'none' }}
            >
              {items.map((item) => (
                <Link
                  key={item.id}
                  to={item.to}
                  className="group w-[240px] sm:w-[260px] shrink-0 bg-surface border border-outline-variant rounded-md overflow-hidden flex flex-col hover:border-primary transition-colors duration-state-change"
                >
                  <div className="bg-surface-container-low aspect-[4/3] overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-surface-enter"
                    />
                  </div>
                  <div className="p-gutter-md flex flex-col gap-gutter-xs">
                    <h3 className="font-title text-title-md text-on-surface group-hover:text-primary transition-colors duration-state-change truncate">
                      {item.name}
                    </h3>
                    <p className="font-body text-body-sm text-on-surface-variant m-0">{item.subtitle}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
