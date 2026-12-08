import { useState } from 'react';

const PRICE_PRESETS = [
  { label: 'Tất cả mức giá', min: '', max: '' },
  { label: 'Dưới 5 triệu', min: '', max: '5000000' },
  { label: '5 – 15 triệu', min: '5000000', max: '15000000' },
  { label: '15 – 30 triệu', min: '15000000', max: '30000000' },
  { label: 'Trên 30 triệu', min: '30000000', max: '' },
];

/** Thanh bên lọc sản phẩm theo danh mục, khoảng giá và màu sắc (hỗ trợ thu gọn trên mobile). */
export function CatalogSidebar({ categories, colors, filters, onChange, onReset }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  // Chỉ lấy danh mục gốc (không có parent_id) để hiển thị ở cấp đầu bộ lọc.
  const roots = categories.filter((c) => !c.parent_id);
  const activeCategory = filters.category || filters.categoryId;
  const activeFilterCount = [
    activeCategory,
    filters.colorId,
    filters.minPrice || filters.maxPrice,
  ].filter(Boolean).length;

  return (
    <aside className="w-full lg:w-64 shrink-0 flex flex-col gap-gutter-md lg:gap-gutter-lg">
      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        aria-expanded={mobileOpen}
        className="lg:hidden w-full bg-surface-container-lowest border border-outline-variant rounded-md px-gutter-md py-3 flex items-center justify-between font-title text-title-md text-on-surface cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">tune</span>
          <span>Bộ lọc sản phẩm</span>
          {activeFilterCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </span>
        <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">
          {mobileOpen ? 'expand_less' : 'expand_more'}
        </span>
      </button>

      <div className={`${mobileOpen ? 'flex' : 'hidden'} lg:flex bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex-col gap-gutter-lg`}>
        <div className="flex items-center justify-between border-b border-outline-variant pb-2">
          <span className="font-title text-title-md">Bộ lọc sản phẩm</span>
          <button
            type="button"
            onClick={onReset}
            className="text-body-sm text-primary hover:underline cursor-pointer"
          >
            Xóa lọc
          </button>
        </div>

        {/* 1. Danh mục */}
        <div className="flex flex-col gap-1.5">
          <span className="font-label text-label-md text-on-surface mb-1">Danh mục</span>
          <button
            type="button"
            onClick={() => onChange({ category: '', categoryId: '' })}
            className={`text-left px-2.5 py-1.5 rounded text-body-sm cursor-pointer ${
              !activeCategory
                ? 'bg-primary-container text-on-primary-container font-medium'
                : 'text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            Tất cả danh mục
          </button>
          {roots.map((root) => {
            const isSelected = activeCategory === root.slug || String(activeCategory) === String(root.id);
            return (
              <button
                key={root.id}
                type="button"
                onClick={() => onChange({ category: root.slug || String(root.id), categoryId: '' })}
                className={`text-left px-2.5 py-1.5 rounded text-body-sm font-medium cursor-pointer ${
                  isSelected
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface hover:bg-surface-container-low'
                }`}
              >
                {root.name}
              </button>
            );
          })}
        </div>

        {/* 2. Khoảng giá */}
        <div className="flex flex-col gap-2 pt-gutter-sm border-t border-outline-variant">
          <span className="font-label text-label-md text-on-surface">Khoảng giá</span>
          <div className="flex flex-col gap-1">
            {PRICE_PRESETS.map((p) => {
              const active = (filters.minPrice || '') === p.min && (filters.maxPrice || '') === p.max;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onChange({ minPrice: p.min, maxPrice: p.max })}
                  className={`text-left px-2.5 py-1.5 rounded text-body-sm cursor-pointer ${
                    active
                      ? 'bg-primary-container text-on-primary-container font-medium'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <input
              className="input h-8 text-body-sm tabular-nums"
              type="number"
              min="0"
              placeholder="Từ (₫)"
              value={filters.minPrice}
              onChange={(e) => onChange({ minPrice: e.target.value })}
            />
            <input
              className="input h-8 text-body-sm tabular-nums"
              type="number"
              min="0"
              placeholder="Đến (₫)"
              value={filters.maxPrice}
              onChange={(e) => onChange({ maxPrice: e.target.value })}
            />
          </div>
        </div>

        {/* 3. Màu sắc */}
        <div className="flex flex-col gap-2 pt-gutter-sm border-t border-outline-variant">
          <span className="font-label text-label-md text-on-surface">Màu sắc</span>
          <div className="flex flex-wrap gap-1.5">
            {colors.map((c) => {
              const active = String(filters.colorId) === String(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onChange({ colorId: active ? '' : String(c.id) })}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-body-sm cursor-pointer ${
                    active
                      ? 'border-primary bg-primary-container text-on-primary-container font-medium'
                      : 'border-outline-variant bg-surface-container-lowest hover:border-outline'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-outline-variant shrink-0"
                    style={{ backgroundColor: c.hex_code || '#ccc' }}
                  />
                  <span>{c.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
