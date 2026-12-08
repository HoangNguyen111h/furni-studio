import { useMemo, useState } from 'react';
import { getProductImageUrl } from '../../orders/orderLabels.js';

function Stars({ rating, size = 'text-[16px]' }) {
  const filled = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  return (
    <span className={`inline-flex items-center gap-0.5 ${size}`} aria-label={`${rating} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span
          key={star}
          aria-hidden="true"
          className={star <= filled ? 'text-warning' : 'text-outline-variant'}
        >
          ★
        </span>
      ))}
    </span>
  );
}

/** Tab hiển thị tổng quan điểm sao, bộ lọc và danh sách đánh giá kèm ảnh thực tế. */
export function ProductReviewsTab({ reviews = [], averageRating = null }) {
  const [filter, setFilter] = useState('ALL');
  const [lightboxUrl, setLightboxUrl] = useState(null);

  // Gom thống kê số lượng từng mức sao (1-5) và số đánh giá có đính kèm ảnh.
  const stats = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let withImages = 0;
    for (const r of reviews) {
      const star = Math.max(1, Math.min(5, Math.round(Number(r.rating) || 0)));
      counts[star] += 1;
      if (r.images?.length) withImages += 1;
    }
    return { counts, withImages };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (filter === 'WITH_IMAGES') return reviews.filter((r) => r.images?.length > 0);
    if (['5', '4', '3', '2', '1'].includes(filter)) {
      return reviews.filter((r) => Math.round(Number(r.rating)) === Number(filter));
    }
    return reviews;
  }, [reviews, filter]);

  if (reviews.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-gutter-xl px-gutter-md rounded-xl border border-dashed border-outline-variant bg-surface-container-low/40">
        <div className="w-14 h-14 rounded-full bg-warning-container/60 text-warning flex items-center justify-center mb-3">
          <span className="material-symbols-outlined text-[28px]" aria-hidden="true">rate_review</span>
        </div>
        <p className="font-title text-title-md text-on-surface m-0">Chưa có đánh giá nào</p>
        <p className="text-body-sm text-on-surface-variant m-0 mt-1.5 max-w-md">
          Chỉ khách hàng đã mua và hoàn thành đơn hàng mới có thể gửi đánh giá kèm ảnh thực tế cho sản phẩm này.
        </p>
      </div>
    );
  }

  const filterOptions = [
    { key: 'ALL', label: `Tất cả (${reviews.length})` },
    { key: 'WITH_IMAGES', label: `Có hình ảnh (${stats.withImages})` },
    ...[5, 4, 3, 2, 1].map((n) => ({ key: String(n), label: `${n} sao (${stats.counts[n]})` })),
  ];

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Rating Summary Card */}
      <div className="rounded-xl border border-outline-variant bg-surface-container-low/50 p-gutter-lg grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-center">
        <div className="md:col-span-4 flex flex-col items-center md:items-start text-center md:text-left md:border-r md:border-outline-variant md:pr-gutter-lg">
          <div className="flex items-baseline gap-1.5">
            <span className="font-headline text-display-sm text-primary tabular-nums leading-none">
              {averageRating || '5.0'}
            </span>
            <span className="text-body-md text-on-surface-variant font-medium">/ 5</span>
          </div>
          <div className="mt-2">
            <Stars rating={Number(averageRating)} size="text-[20px]" />
          </div>
          <p className="m-0 mt-2 text-body-sm text-on-surface-variant">
            Dựa trên <strong className="text-on-surface">{reviews.length}</strong> đánh giá từ khách đã mua
          </p>
        </div>

        <div className="md:col-span-8 flex flex-col gap-2">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = stats.counts[star];
            const pct = reviews.length ? Math.round((count / reviews.length) * 100) : 0;
            const active = filter === String(star);
            return (
              <button
                key={star}
                type="button"
                onClick={() => setFilter((prev) => (prev === String(star) ? 'ALL' : String(star)))}
                className={`flex items-center gap-3 w-full text-left rounded-md px-2 py-1 transition-colors cursor-pointer ${
                  active ? 'bg-primary-container/50' : 'hover:bg-surface-container-low'
                }`}
              >
                <span className="w-12 shrink-0 font-label text-label-md text-on-surface tabular-nums flex items-center gap-1">
                  <span>{star}</span>
                  <span className="text-warning" aria-hidden="true">★</span>
                </span>
                <div className="flex-1 h-2.5 rounded-full bg-surface-container-high overflow-hidden">
                  <div
                    className="h-full rounded-full bg-warning transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right font-label text-label-sm text-on-surface-variant tabular-nums">
                  {count} ({pct}%)
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc đánh giá">
        {filterOptions.map((opt) => {
          const active = filter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFilter(opt.key)}
              className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors cursor-pointer ${
                active
                  ? 'bg-primary text-on-primary border-primary shadow-xs'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-primary/50 hover:text-on-surface'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Review Cards */}
      {filteredReviews.length === 0 ? (
        <div className="rounded-xl border border-outline-variant bg-surface-container-low/30 p-gutter-lg text-center text-body-sm text-on-surface-variant">
          Không có đánh giá nào thuộc bộ lọc này.
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {filteredReviews.map((r) => {
            const initial = (r.author_name || 'K').trim().charAt(0).toUpperCase();
            const dateText = r.created_at ? new Date(r.created_at).toLocaleDateString('vi-VN') : '';
            return (
              <article
                key={r.id}
                className="rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md sm:p-gutter-lg flex flex-col gap-3 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-title text-label-lg shrink-0">
                      {initial}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-title text-label-lg text-on-surface truncate">
                          {r.author_name || 'Khách hàng'}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-success-container text-on-success-container px-2 py-0.5 font-label text-label-sm">
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">verified</span>
                          <span>Đã mua hàng</span>
                        </span>
                      </div>
                      {dateText && (
                        <span className="block text-body-sm text-on-surface-variant tabular-nums mt-0.5">
                          {dateText}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Stars rating={r.rating} />
                    <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                      {r.rating}/5
                    </span>
                  </div>
                </div>

                {r.content ? (
                  <p className="m-0 text-body-md text-on-surface whitespace-pre-wrap leading-relaxed">
                    {r.content}
                  </p>
                ) : (
                  <p className="m-0 text-body-sm text-on-surface-variant italic">
                    Khách hàng không để lại nhận xét bằng chữ.
                  </p>
                )}

                {!!r.images?.length && (
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {r.images.map((image) => {
                      const url = getProductImageUrl(image.public_id, image.version);
                      return (
                        <button
                          key={image.id}
                          type="button"
                          onClick={() => setLightboxUrl(url)}
                          className="group relative h-22 w-22 rounded-lg overflow-hidden border border-outline-variant bg-surface-container-low cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
                          aria-label="Phóng to ảnh đánh giá"
                        >
                          <img
                            src={url}
                            alt="Ảnh khách hàng đánh giá sản phẩm"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            loading="lazy"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                {r.staff_reply && (
                  <div className="mt-1 rounded-r-lg border-l-4 border-primary bg-surface-container-low/70 px-4 py-3 text-body-sm text-on-surface-variant">
                    <div className="font-label text-label-md text-on-surface mb-0.5">
                      Phản hồi từ FURNI STUDIO
                    </div>
                    <p className="m-0 whitespace-pre-wrap">{r.staff_reply}</p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/80 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh đánh giá"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Đóng ảnh"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-surface-container-lowest text-on-surface flex items-center justify-center shadow-md cursor-pointer hover:bg-surface-container"
          >
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
          <img
            src={lightboxUrl}
            alt="Ảnh đánh giá phóng to"
            className="max-h-[85vh] max-w-[92vw] rounded-xl object-contain shadow-xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
