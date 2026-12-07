import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveMediaUrl } from '../../../services/media.js';

function toImageUrl(img) {
  return resolveMediaUrl(img?.public_id, img?.version);
}

export function ProductGallery({ images = [], selectedVariantId, productName }) {
  const gallery = useMemo(() => {
    const sorted = [...images].sort((a, b) => {
      const primaryDiff = Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary));
      if (primaryDiff !== 0) return primaryDiff; // Ảnh chính luôn lên đầu tiên
      const aIsSku = a.variant_id ? 1 : 0;
      const bIsSku = b.variant_id ? 1 : 0;
      if (aIsSku !== bIsSku) return aIsSku - bIsSku; // Sau ảnh chính: ảnh chung trước, ảnh từng SKU sau
      if (aIsSku && String(a.variant_id) !== String(b.variant_id)) {
        return Number(a.variant_id) - Number(b.variant_id);
      }
      const sortDiff = Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0);
      if (sortDiff !== 0) return sortDiff;
      return Number(a.id ?? 0) - Number(b.id ?? 0);
    });

    const mapped = sorted
      .map((img) => ({
        id: img.id,
        variantId: img.variant_id ? String(img.variant_id) : null,
        url: toImageUrl(img),
      }))
      .filter((item) => item.url);
    return mapped.length > 0 ? mapped : [{ id: 'fallback', variantId: null, url: '/images/cat-sofa.jpg' }];
  }, [images]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [zooming, setZooming] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const prevVariantRef = useRef('');

  // Keep primary image (index 0) on initial load; jump to variant image when user switches variant
  useEffect(() => {
    const nextId = String(selectedVariantId || '');
    if (!prevVariantRef.current) {
      prevVariantRef.current = nextId;
      setActiveIdx(0);
      return;
    }
    if (prevVariantRef.current !== nextId) {
      prevVariantRef.current = nextId;
      const matchIdx = gallery.findIndex((item) => item.variantId === nextId);
      setActiveIdx(matchIdx >= 0 ? matchIdx : 0);
    }
  }, [selectedVariantId, gallery]);

  function handleMouseMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setOrigin({ x, y });
  }

  const activeItem = gallery[activeIdx] || gallery[0];

  return (
    <div className="flex flex-col gap-gutter-md">
      <div
        onMouseEnter={() => setZooming(true)}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => {
          setZooming(false);
          setOrigin({ x: 50, y: 50 });
        }}
        className={`relative rounded-md overflow-hidden border border-outline-variant bg-surface-container-low aspect-[4/3] ${
          zooming ? 'cursor-zoom-out' : 'cursor-zoom-in'
        }`}
      >
        <img
          data-product-hero-img="true"
          src={activeItem.url}
          alt={productName}
          style={{ transformOrigin: `${origin.x}% ${origin.y}%` }}
          className={`w-full h-full object-cover transition-transform duration-150 ease-out select-none ${
            zooming ? 'scale-[2]' : 'scale-100'
          }`}
        />
        {!zooming && (
          <span className="pointer-events-none hidden sm:inline-flex items-center gap-1 absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-on-surface/70 text-surface-container-lowest font-label text-label-sm backdrop-blur-xs">
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">zoom_in</span>
            <span>Di chuột để soi chi tiết</span>
          </span>
        )}
      </div>

      {gallery.length > 1 && (
        <div className="grid grid-cols-5 gap-gutter-sm">
          {gallery.map((item, idx) => (
            <button
              key={item.id || idx}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`rounded overflow-hidden border aspect-[4/3] bg-surface-container-low cursor-pointer transition-all ${
                idx === activeIdx
                  ? 'border-primary ring-2 ring-primary/30'
                  : 'border-outline-variant hover:border-outline'
              }`}
            >
              <img src={item.url} alt={`${productName} - ${idx + 1}`} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
