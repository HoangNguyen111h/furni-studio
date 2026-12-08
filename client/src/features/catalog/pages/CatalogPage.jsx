import { useSearchParams } from 'react-router-dom';
import { useDocumentMeta } from '../../../services/seo.js';
import { CatalogSidebar } from '../components/CatalogSidebar.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ProductCard } from '../components/ProductCard.jsx';
import { SpaceBar } from '../components/SpaceBar.jsx';
import { useCatalog } from '../hooks/useCatalog.js';

/** Trang danh mục sản phẩm: đồng bộ bộ lọc với URL query string và hiển thị lưới sản phẩm. */
export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = {
    page: Math.max(1, Number.parseInt(searchParams.get('page'), 10) || 1),
    roomType: searchParams.get('roomType') || '',
    category: searchParams.get('category') || '',
    categoryId: searchParams.get('categoryId') || '',
    colorId: searchParams.get('colorId') || '',
    minPrice: searchParams.get('minPrice') || '',
    maxPrice: searchParams.get('maxPrice') || '',
    q: searchParams.get('q') || '',
    sort: searchParams.get('sort') || 'newest',
  };

  const { meta, products, pagination, loading, error } = useCatalog(filters);
  const currentCategory = meta.categories.find(
    (c) => (filters.category && c.slug === filters.category) || (filters.categoryId && String(c.id) === String(filters.categoryId))
  );

  useDocumentMeta({
    title: currentCategory ? `${currentCategory.name} — Danh mục sản phẩm` : 'Danh mục sản phẩm nội thất',
    description: currentCategory
      ? `Khám phá các mẫu ${currentCategory.name} phong cách Japandi & Bắc Âu tại FURNI STUDIO.`
      : 'Bộ sưu tập nội thất gỗ tự nhiên phong cách Japandi & Bắc Âu tại FURNI STUDIO.',
    canonicalPath: currentCategory?.slug ? `/catalog?category=${currentCategory.slug}` : '/catalog',
  });

  function patchFilters(patch) {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, String(v));
      else next.delete(k);
    }
    // Reset về trang 1 khi thay đổi điều kiện lọc khác ngoài tham số page.
    if (!('page' in patch)) next.delete('page');
    setSearchParams(next);
  }

  function resetFilters() {
    setSearchParams(filters.roomType ? { roomType: filters.roomType } : {});
  }

  return (
    <div className="py-gutter-lg">
      {/* Top Space Selector */}
      <SpaceBar
        value={filters.roomType}
        onChange={(roomType) => patchFilters({ roomType })}
      />

      {/* Left Sidebar Filters + Right 4x4 Product Grid */}
      <div className="flex flex-col lg:flex-row gap-gutter-xl items-start">
        <CatalogSidebar
          categories={meta.categories}
          colors={meta.colors}
          filters={filters}
          onChange={patchFilters}
          onReset={resetFilters}
        />

        <div className="flex-1 min-w-0 w-full flex flex-col gap-gutter-md">
          {/* Search + Sort Bar */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="relative flex-1 min-w-52">
              <span
                className="material-symbols-outlined text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 text-[18px] pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                className="input w-full pl-9"
                placeholder="Tìm kiếm sản phẩm nội thất..."
                value={filters.q}
                onChange={(e) => patchFilters({ q: e.target.value })}
              />
            </div>

            <div className="flex items-center gap-gutter-sm">
              <span className="muted tabular-nums">{pagination.total} sản phẩm</span>
              <select
                className="select"
                value={filters.sort}
                onChange={(e) => patchFilters({ sort: e.target.value })}
              >
                <option value="newest">Mới nhất</option>
                <option value="price_asc">Giá tăng dần</option>
                <option value="price_desc">Giá giảm dần</option>
              </select>
            </div>
          </div>

          {error && <p className="error-text">{error}</p>}

          {loading ? (
            <div className="card text-on-surface-variant">Đang tải sản phẩm...</div>
          ) : products.length === 0 ? (
            <div className="card text-center py-gutter-xl">
              <p className="font-title text-title-md m-0">Không tìm thấy sản phẩm phù hợp</p>
              <p className="muted mt-1 mb-gutter-md">Thử điều chỉnh khoảng giá, màu sắc hoặc danh mục khác.</p>
              <button type="button" className="btn btn-outline" onClick={resetFilters}>
                Xóa bộ lọc
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={(page) => patchFilters({ page })}
          />
        </div>
      </div>
    </div>
  );
}
