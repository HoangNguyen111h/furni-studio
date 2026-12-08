/** Biểu tượng xoay kèm nhãn trạng thái đang xử lý trong các nút thao tác đơn hàng. */
export function ActionSpinner({ children }) {
  return (
    <span className="inline-flex items-center gap-2" role="status">
      <span className="material-symbols-outlined animate-spin text-[18px]" aria-hidden="true">
        progress_activity
      </span>
      {children}
    </span>
  );
}
