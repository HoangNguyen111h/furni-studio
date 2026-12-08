/**
 * Thẻ hiển thị chỉ số thống kê nhanh ở đầu các trang quản trị.
 */
export function StatCard({ icon, label, value, tone = 'default' }) {
  const toneStyles = {
    default: 'bg-surface-container-low text-on-surface',
    primary: 'bg-primary-container text-on-primary-container',
    success: 'bg-success-container text-on-success-container',
    warning: 'bg-warning-container text-on-warning-container',
  };

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex items-center gap-gutter-md">
      <div className={`w-11 h-11 rounded-md flex items-center justify-center shrink-0 ${toneStyles[tone] || toneStyles.default}`}>
        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
          {icon}
        </span>
      </div>
      <div className="min-w-0">
        <p className="font-label text-label-md text-on-surface-variant m-0 truncate">{label}</p>
        <p className="font-title text-title-lg text-on-surface tabular-nums m-0 mt-0.5">{value}</p>
      </div>
    </div>
  );
}

/**
 * Phần đầu trang quản trị gồm nhãn phân loại, tiêu đề, mô tả và cụm nút thao tác.
 */
export function AdminPageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
      <div>
        {eyebrow && (
          <span className="font-label text-label-sm text-secondary uppercase tracking-wider">
            {eyebrow}
          </span>
        )}
        <h2 className="font-headline text-headline-md text-on-surface m-0 mt-0.5">{title}</h2>
        {subtitle && <p className="font-body text-body-md text-on-surface-variant m-0 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-gutter-sm">{actions}</div>}
    </div>
  );
}

/**
 * Khối hiển thị trạng thái trống khi danh sách quản trị chưa có dữ liệu.
 */
export function EmptyState({ icon = 'inbox', title, subtitle, action }) {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
      <div className="w-12 h-12 rounded-full bg-surface-container-low text-on-surface-variant flex items-center justify-center">
        <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
          {icon}
        </span>
      </div>
      <p className="font-title text-title-md text-on-surface m-0">{title}</p>
      {subtitle && <p className="font-body text-body-sm text-on-surface-variant m-0 max-w-md">{subtitle}</p>}
      {action && <div className="mt-gutter-sm">{action}</div>}
    </div>
  );
}

const BADGE_TONES = {
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-error-container text-on-error-container',
  primary: 'bg-primary-container text-on-primary-container',
  neutral: 'bg-surface-container-low text-on-surface-variant',
};

/**
 * Nhãn trạng thái màu sắc theo ngữ nghĩa (success, warning, error, primary, neutral).
 */
export function StatusBadge({ tone = 'neutral', children }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-label text-label-sm ${
        BADGE_TONES[tone] || BADGE_TONES.neutral
      }`}
    >
      {children}
    </span>
  );
}

/**
 * Thanh lọc dữ liệu dùng chung hỗ trợ ô tìm kiếm, bộ lọc mở rộng và nút xóa lọc.
 */
export function AdminFilterBar({
  search,
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm...',
  children,
  onReset,
  hasActiveFilters = false,
}) {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-wrap items-center gap-gutter-sm">
      {onSearchChange && (
        <div className="relative flex-1 min-w-[220px]">
          <span
            className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            className="input w-full pl-9"
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      )}
      {children}
      {hasActiveFilters && onReset && (
        <button type="button" className="btn btn-outline" onClick={onReset}>
          Xóa lọc
        </button>
      )}
    </div>
  );
}
