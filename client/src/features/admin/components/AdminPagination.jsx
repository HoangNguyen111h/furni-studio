export function AdminPagination({ page, total, limit = 20, onPageChange, loading = false }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-between gap-3 py-3 font-label text-label-md text-on-surface-variant">
      <span>Hiển thị {total ? (page - 1) * limit + 1 : 0}–{Math.min(page * limit, total)} / {total} bản ghi</span>
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-outline" disabled={loading || page <= 1} onClick={() => onPageChange(page - 1)}>Trang trước</button>
        <span aria-live="polite">Trang {page} / {pages}</span>
        <button type="button" className="btn btn-outline" disabled={loading || page >= pages} onClick={() => onPageChange(page + 1)}>Trang sau</button>
      </div>
    </nav>
  );
}
