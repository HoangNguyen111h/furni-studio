const VARIANT_STYLES = {
  success: {
    box: 'bg-success-container text-on-success-container border-success',
    icon: 'check_circle',
  },
  error: {
    box: 'bg-error-container text-on-error-container border-error',
    icon: 'error',
  },
  warning: {
    box: 'bg-warning-container text-on-warning-container border-warning',
    icon: 'warning',
  },
  info: {
    box: 'bg-primary-container text-on-primary-container border-primary',
    icon: 'info',
  },
};

/**
 * Hiển thị danh sách thông báo toast nổi ở góc trên bên phải màn hình.
 * @param {object} props
 * @param {Array<{id: string, type?: string, title?: string, message: string}>} props.items
 * @param {(id: string) => void} props.onDismiss
 */
export function NotificationPopup({ items, onDismiss }) {
  if (!items || items.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-24 right-4 z-[120] flex flex-col gap-gutter-sm w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {items.map((item) => {
        const style = VARIANT_STYLES[item.type] || VARIANT_STYLES.info;
        return (
          <div
            key={item.id}
            role={item.type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-gutter-sm p-gutter-md rounded-md border shadow-sm transition-all duration-surface-enter ${style.box}`}
          >
            <span className="material-symbols-outlined shrink-0 mt-0.5 text-[20px]" aria-hidden="true">
              {style.icon}
            </span>
            <div className="flex-1 min-w-0">
              {item.title && <p className="font-title text-label-lg font-semibold m-0">{item.title}</p>}
              <p className="font-body text-body-sm m-0 mt-0.5 break-words">{item.message}</p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              aria-label="Đóng thông báo"
              className="shrink-0 p-1 rounded hover:opacity-70 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
