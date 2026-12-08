import { Link } from 'react-router-dom';

const AUTH_SHOWROOM_IMAGE = '/images/hero-living-room.jpg';

/**
 * Khung bố cục 2 cột dùng chung cho các trang xác thực (ảnh showroom bên trái, biểu mẫu bên phải).
 * @param {object} props
 * @param {string} [props.eyebrow]
 * @param {string} props.title
 * @param {string} [props.subtitle]
 * @param {import('react').ReactNode} props.children
 * @param {import('react').ReactNode} [props.footer]
 */
export function AuthShell({ eyebrow, title, subtitle, children, footer }) {
  return (
    <section className="max-w-5xl mx-auto my-gutter-lg bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden grid grid-cols-1 lg:grid-cols-12">
      {/* Left Editorial Showroom Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-surface-container-low border-r border-outline-variant">
        <div className="flex-1 overflow-hidden">
          <img
            src={AUTH_SHOWROOM_IMAGE}
            alt="Không gian nội thất Japandi FURNI STUDIO"
            className="w-full h-full object-cover min-h-[420px]"
          />
        </div>
        <div className="p-gutter-lg border-t border-outline-variant flex flex-col gap-gutter-xs">
          <Link to="/" className="font-headline text-title-lg text-on-surface">
            FURNI STUDIO
          </Link>
          <p className="font-body text-body-sm text-on-surface-variant">
            Nhận tư vấn nội thất cùng FURNI AI, lưu sản phẩm yêu thích và theo dõi đơn hàng minh bạch.
          </p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 p-gutter-lg sm:p-gutter-xl flex flex-col justify-center">
        <div className="max-w-md w-full mx-auto flex flex-col gap-gutter-lg">
          <header className="flex flex-col gap-gutter-xs">
            {eyebrow && (
              <span className="font-label text-label-md text-secondary uppercase tracking-wider">
                {eyebrow}
              </span>
            )}
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-md text-on-surface m-0">
              {title}
            </h1>
            {subtitle && (
              <p className="font-body text-body-md text-on-surface-variant m-0">{subtitle}</p>
            )}
          </header>

          {children}

          {footer && (
            <footer className="pt-gutter-md border-t border-outline-variant text-body-sm text-on-surface-variant">
              {footer}
            </footer>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Ô nhập liệu chuẩn hóa cho các biểu mẫu xác thực, hỗ trợ icon trái, nút thao tác phải và hiển thị lỗi.
 * @param {object} props
 * @param {string} [props.icon]
 * @param {string} props.label
 * @param {string} [props.error]
 * @param {import('react').ReactNode} [props.rightAction]
 */
export function AuthInput({ icon, label, error, rightAction, ...props }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-label text-label-md text-on-surface">{label}</span>
      <div className="relative flex items-center">
        {icon && (
          <span
            className="material-symbols-outlined text-on-surface-variant absolute left-3 pointer-events-none text-[18px]"
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
        <input
          {...props}
          aria-invalid={Boolean(error)}
          className={`w-full h-11 rounded border bg-surface-container-lowest text-on-surface font-body text-body-md placeholder:text-on-surface-variant/70 focus:outline-none transition-colors duration-state-change ${
            error
              ? 'border-error focus:border-error'
              : 'border-outline-variant hover:border-outline focus:border-primary'
          } ${icon ? 'pl-10' : 'px-3'} ${rightAction ? 'pr-11' : 'pr-3'}`}
        />
        {rightAction && <div className="absolute right-2 flex items-center">{rightAction}</div>}
      </div>
      {error && <span className="font-body text-body-sm text-error">{error}</span>}
    </label>
  );
}
