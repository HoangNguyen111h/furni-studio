/** Thanh điều hướng phân trang danh sách sản phẩm. */
export function Pagination({ page, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <nav aria-label="Phân trang sản phẩm" className="flex items-center justify-center gap-2 pt-gutter-lg">
      <button
        type="button"
        className="btn btn-outline h-9 px-3"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        ← Trước
      </button>
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onPageChange(p)}
          className={`h-9 min-w-9 px-3 rounded font-label text-label-md border cursor-pointer ${
            p === page
              ? 'bg-primary text-on-primary border-primary'
              : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:bg-surface-container-low'
          }`}
        >
          {p}
        </button>
      ))}
      <button
        type="button"
        className="btn btn-outline h-9 px-3"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Sau →
      </button>
    </nav>
  );
}
