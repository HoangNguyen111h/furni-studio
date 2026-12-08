import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../app/AuthContext.jsx';
import { apiRequest } from '../../../services/api.js';
import { getRoleLabel } from '../../../services/labels.js';
import { adminHome, canAccess } from '../adminAccess.js';

const NAV_GROUPS = [
  {
    heading: 'Tổng quan',
    items: [
      { to: '/admin/dashboard', label: 'Dashboard thống kê', icon: 'bar_chart', permission: 'reports.view' },
    ],
  },
  {
    heading: 'Bán hàng & Đơn hàng',
    items: [
      { to: '/admin/orders', label: 'Quản lý đơn hàng', icon: 'receipt_long', permission: 'orders.manage' },
      { to: '/admin/returns', label: 'Trả hàng & Hoàn tiền', icon: 'assignment_return', permission: ['returns.manage', 'returns.view', 'returns.review', 'returns.pickup', 'returns.receive'] },
      { to: '/admin/payments', label: 'Giao dịch thanh toán', icon: 'payments', permission: 'payments.manage' },
    ],
  },
  {
    heading: 'Sản phẩm & Kho',
    items: [
      { to: '/admin/products', label: 'Sản phẩm nội thất', icon: 'chair', end: true, permission: 'catalog.manage' },
      { to: '/admin/categories', label: 'Danh mục & Thuộc tính', icon: 'category', permission: 'catalog.manage' },
      { to: '/admin/inventory', label: 'Kho hàng & Nhập xuất', icon: 'inventory_2', permission: 'inventory.manage' },
    ],
  },
  {
    heading: 'Khách hàng & Tiếp thị',
    items: [
      { to: '/admin/support', label: 'Yêu cầu hỗ trợ', icon: 'support_agent', permission: 'support.manage' },
      { to: '/admin/reviews', label: 'Quản lý đánh giá', icon: 'reviews', permission: 'support.manage' },
      { to: '/admin/vouchers', label: 'Voucher', icon: 'sell', permission: 'marketing.manage' },
      { to: '/admin/marketing', label: 'Banner & Bộ sưu tập', icon: 'campaign', permission: 'marketing.manage' },
    ],
  },
  {
    heading: 'Hệ thống & Nhân sự',
    items: [
      { to: '/admin/users', label: 'Quản trị người dùng', icon: 'group', permission: 'users.manage' },
      { to: '/admin/roles', label: 'Phân quyền nội bộ', icon: 'admin_panel_settings', permission: 'users.manage' },
      { to: '/admin/settings', label: 'Cấu hình & Nhật ký', icon: 'settings', permission: 'settings.manage', adminOnly: true },
    ],
  },
];

const ROUTE_TITLES = [
  { prefix: '/admin/dashboard', title: 'Dashboard thống kê' },
  { prefix: '/admin/orders/', title: 'Chi tiết đơn hàng' },
  { prefix: '/admin/orders', title: 'Quản lý đơn hàng' },
  { prefix: '/admin/returns', title: 'Trả hàng & Hoàn tiền' },
  { prefix: '/admin/payments', title: 'Giao dịch thanh toán' },
  { prefix: '/admin/vouchers', title: 'Voucher' },
  { prefix: '/admin/support', title: 'Yêu cầu hỗ trợ' },
  { prefix: '/admin/reviews', title: 'Quản lý đánh giá' },
  { prefix: '/admin/users', title: 'Quản trị người dùng' },
  { prefix: '/admin/roles', title: 'Phân quyền nội bộ' },
  { prefix: '/admin/marketing', title: 'Banner & Bộ sưu tập' },
  { prefix: '/admin/settings', title: 'Cấu hình & Nhật ký' },
  { prefix: '/admin/categories', title: 'Danh mục & Thuộc tính' },
  { prefix: '/admin/products/new', title: 'Tạo sản phẩm mới' },
  { prefix: '/admin/products/', title: 'Chi tiết & Biến thể sản phẩm' },
  { prefix: '/admin/products', title: 'Sản phẩm nội thất' },
  { prefix: '/admin/inventory', title: 'Kho hàng & Nhập xuất' },
];

const TAB_BY_ROUTE = {
  '/admin/products': 'products',
  '/admin/inventory': 'inventory',
  '/admin/orders': 'orders',
  '/admin/returns': 'returns',
  '/admin/payments': 'payments',
  '/admin/support': 'operations',
};

/**
 * Khung bố cục chính cho toàn bộ khu vực quản trị, gồm thanh điều hướng bên trái,
 * thanh tiêu đề và đồng bộ bộ đếm việc mới chưa xem theo từng phân hệ.
 */
export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [workQueue, setWorkQueue] = useState(null);
  const [seenUnavailable, setSeenUnavailable] = useState(false);
  const currentTab = Object.entries(TAB_BY_ROUTE).find(([route]) =>
    location.pathname.startsWith(route)
  )?.[1];

  useEffect(() => {
    let live = true;
    let unavailable = false;
    setSeenUnavailable(false);

    const refresh = () =>
      apiRequest('/admin/work-queue')
        .then((res) => {
          // Chỉ cập nhật state khi dữ liệu thay đổi để tránh re-render không cần thiết.
          if (live && !unavailable) {
            setWorkQueue((previous) =>
              JSON.stringify(previous) === JSON.stringify(res.data) ? previous : res.data
            );
          }
        })
        .catch(() => {});

    const acknowledge = async () => {
      if (currentTab && !unavailable) {
        try {
          await apiRequest(`/admin/work-queue/${currentTab}/seen`, { method: 'POST' });
        } catch (err) {
          // Nếu backend chưa có endpoint đánh dấu đã xem thì ẩn cảnh báo đồng bộ.
          if (err.status === 404) {
            unavailable = true;
            if (live) {
              setSeenUnavailable(true);
              setWorkQueue(null);
            }
          }
        }
      }
      if (live) refresh();
    };

    acknowledge();
    const timer = setInterval(refresh, 45000);
    window.addEventListener('admin:work-queue-updated', refresh);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener('admin:work-queue-updated', refresh);
    };
  }, [currentTab, user?.id]);

  const combine = (first, second) =>
    first == null && second == null ? null : (first || 0) + (second || 0);
  const queueByRoute = {
    '/admin/products': workQueue?.products,
    '/admin/inventory': combine(workQueue?.low_stock, workQueue?.stock_documents),
    '/admin/orders': workQueue?.orders,
    '/admin/returns': workQueue?.returns,
    '/admin/payments': workQueue?.payments,
    '/admin/support': workQueue?.support,
  };

  const currentTitle =
    ROUTE_TITLES.find((r) => location.pathname.startsWith(r.prefix))?.title || 'Bảng điều khiển';
  const initial = (user?.fullName || user?.email || 'A').charAt(0).toUpperCase();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const linkClass = ({ isActive }) =>
    `flex items-center gap-gutter-sm px-3 py-2.5 rounded font-label text-label-md transition-colors duration-state-change ${
      isActive
        ? 'bg-primary text-on-primary shadow-xs'
        : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
    }`;

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-on-surface/30 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-68 shrink-0 bg-surface-container-lowest border-r border-outline-variant flex flex-col justify-between transition-transform duration-surface-enter ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col overflow-y-auto">
          <div className="h-16 px-gutter-lg border-b border-outline-variant flex items-center justify-between">
            <Link to={adminHome(user) || '/admin'} className="flex items-center gap-2">
              <span className="w-7 h-7 rounded bg-primary text-on-primary inline-flex items-center justify-center font-headline text-label-lg">
                F
              </span>
              <span className="font-headline text-title-md text-on-surface tracking-tight">
                FURNI STUDIO
              </span>
            </Link>
            <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
              {user?.role === 'ADMIN' ? 'QUẢN TRỊ' : 'NHÂN VIÊN'}
            </span>
          </div>

          <nav aria-label="Menu quản trị" className="p-gutter-md flex flex-col gap-gutter-lg">
            {NAV_GROUPS.map((group) => ({
              ...group,
              items: group.items.filter(
                (item) =>
                  (!item.adminOnly || user?.role === 'ADMIN') &&
                  canAccess(user, item.permission)
              ),
            }))
              .filter((group) => group.items.length)
              .map((group) => (
                <div key={group.heading} className="flex flex-col gap-1">
                  <span className="px-3 pb-1 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                    {group.heading}
                  </span>
                  {group.items.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileOpen(false)}
                      className={linkClass}
                    >
                      <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                        {item.icon}
                      </span>
                      <span className="flex-1">{item.label}</span>
                      {queueByRoute[item.to] > 0 && currentTab !== TAB_BY_ROUTE[item.to] && (
                        <span
                          title="Việc mới chưa xem"
                          aria-label={`${queueByRoute[item.to]} việc mới chưa xem`}
                          className="text-label-sm tabular-nums rounded-full px-2 py-0.5 bg-primary-container text-on-primary-container"
                        >
                          {queueByRoute[item.to]}
                        </span>
                      )}
                    </NavLink>
                  ))}
                </div>
              ))}
          </nav>
        </div>

        <div className="p-gutter-md border-t border-outline-variant bg-surface-container-low/50 flex flex-col gap-1">
          <Link
            to="/"
            className="flex items-center gap-gutter-sm px-3 py-2 rounded font-label text-label-md text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              storefront
            </span>
            <span>Xem cửa hàng</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-gutter-sm px-3 py-2 rounded font-label text-label-md text-error hover:bg-error-container/60 transition-colors duration-state-change cursor-pointer text-left"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              logout
            </span>
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-surface-container-lowest border-b border-outline-variant px-gutter-md lg:px-gutter-xl flex items-center justify-between gap-gutter-md sticky top-0 z-20">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Mở menu quản trị"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-outline-variant text-on-surface hover:bg-surface-container-low"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">menu</span>
            </button>
            <div className="flex items-center gap-2 text-body-sm text-on-surface-variant truncate">
              <span className="hidden sm:inline">Quản trị</span>
              <span className="hidden sm:inline">/</span>
              <span className="font-medium text-on-surface truncate">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <div className="hidden sm:flex flex-col items-end">
              <span className="font-label text-label-md text-on-surface leading-tight">
                {user?.fullName || user?.email}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant leading-tight">
                {getRoleLabel(user?.role)}
              </span>
            </div>
            <div className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-title text-label-lg">
              {initial}
            </div>
          </div>
        </header>

        <main className="flex-1 p-gutter-md lg:p-gutter-lg w-full">
          {seenUnavailable && (
            <p
              className="mb-4 rounded-lg bg-warning-container px-4 py-3 text-body-sm text-on-warning-container"
              role="status"
            >
              Backend đang chạy phiên bản cũ: hãy chạy migration và khởi động lại backend để bật số việc mới chưa xem.
            </p>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
