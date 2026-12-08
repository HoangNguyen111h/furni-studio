/**
 * Thanh bộ lọc danh sách sản phẩm theo từ khóa, danh mục và trạng thái bán.
 */
export function ProductFilters({ filters, categories, onChange }) {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-wrap items-center gap-gutter-md">
      <div className="relative flex-1 min-w-56">
        <span
          className="material-symbols-outlined text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 text-[18px] pointer-events-none"
          aria-hidden="true"
        >
          search
        </span>
        <input
          className="input w-full pl-9"
          placeholder="Tìm theo tên hoặc mô tả sản phẩm..."
          value={filters.q}
          onChange={(e) => onChange({ ...filters, q: e.target.value })}
        />
      </div>
      <select
        className="select min-w-44"
        value={filters.categoryId}
        onChange={(e) => onChange({ ...filters, categoryId: e.target.value })}
      >
        <option value="">Tất cả danh mục</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <select
        className="select min-w-44"
        value={filters.status}
        onChange={(e) => onChange({ ...filters, status: e.target.value })}
      >
        <option value="">Tất cả trạng thái</option>
        <option value="DRAFT">Bản nháp</option>
        <option value="ACTIVE">Đang bán</option>
        <option value="HIDDEN">Đang ẩn</option>
        <option value="DISCONTINUED">Ngừng bán</option>
      </select>
    </div>
  );
}
