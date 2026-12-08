import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext.jsx';
import { useCart } from '../app/CartContext.jsx';
import { apiRequest, formatVnd } from '../services/api.js';
import { getRoleLabel, getRoomLabel } from '../services/labels.js';
import { resolveMediaUrl } from '../services/media.js';
import { openChat } from '../features/ai/openChat.js';

const CartPlaceholder = null;

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Thanh điều hướng đầu trang gồm menu danh mục, tìm kiếm tức thì, thông báo đơn hàng và menu tài khoản.
 */
export function Header() {
  const { user, logout } = useAuth();
  const { cartCount, cartBump } = useCart();
  const navigate = useNavigate();
  const location = useLocation();

  const [categories, setCategories] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const searchInputRef = useRef(null);
  const headerRef = useRef(null);

  const isStaffOrAdmin = user && (user.role === 'ADMIN' || user.role === 'STAFF');
  const displayName = user ? user.fullName || user.full_name || user.email || 'Khách hàng' : '';
  const unreadNotifCount = notifications.filter((n) => !n.read_at).length;

  useEffect(() => {
    apiRequest('/categories')
      .then((res) => setCategories(res.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }
    apiRequest('/notifications?limit=10')
      .then((res) => setNotifications(res.data || []))
      .catch(() => {});
  }, [user, location.pathname, location.search]);

  // Tự động đóng các popover và menu di động khi người dùng chuyển trang.
  useEffect(() => {
    setSearchOpen(false);
    setNotifOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  // Chỉ gắn listener bàn phím và click ngoài header khi có ít nhất một popover đang mở.
  useEffect(() => {
    if (!searchOpen && !notifOpen && !mobileMenuOpen) return;
    if (searchOpen) searchInputRef.current?.focus();

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setMobileMenuOpen(false);
      }
    }
    function handleClickOutside(e) {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setSearchOpen(false);
        setNotifOpen(false);
        setMobileMenuOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [searchOpen, notifOpen, mobileMenuOpen]);

  // Debounce 250ms khi tìm kiếm nhanh và bỏ qua kết quả cũ nếu người dùng tiếp tục gõ.
  useEffect(() => {
    const q = searchQuery.trim();
    if (!searchOpen || q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      apiRequest(`/products?q=${encodeURIComponent(q)}&limit=5`)
        .then((res) => {
          if (active) setSearchResults(res.data || []);
        })
        .catch(() => {
          if (active) setSearchResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery, searchOpen]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    navigate(q ? `/catalog?q=${encodeURIComponent(q)}` : '/catalog');
  }

  function handleNotificationClick(n) {
    if (!n.read_at) {
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, read_at: new Date().toISOString() } : item))
      );
      apiRequest(`/notifications/${n.id}/read`, { method: 'PATCH' }).catch(() => {});
    }
    setNotifOpen(false);
    navigate(n.order_id ? `/orders/${n.order_id}` : '/account?tab=notifications');
  }

  const rootCategories = categories.filter((c) => !c.parent_id);

  const navClass = ({ isActive }) =>
    `whitespace-nowrap shrink-0 font-label text-label-lg transition-colors duration-state-change ${
      isActive
        ? 'text-primary border-b-2 border-primary py-1'
        : 'text-on-surface-variant hover:text-on-surface'
    }`;

  return (
    <header ref={headerRef} className="bg-surface-container-lowest border-b border-outline-variant sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-xl h-20 flex items-center justify-between gap-gutter-sm sm:gap-gutter-md">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setNotifOpen(false);
              setMobileMenuOpen((prev) => !prev);
            }}
            aria-label={mobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              {mobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>

          <Link to="/" className="flex items-center gap-gutter-sm shrink-0 whitespace-nowrap">
            <span className="font-headline text-title-lg sm:text-headline-md text-on-surface tracking-tight">FURNI STUDIO</span>
          </Link>
        </div>

        <nav aria-label="Điều hướng chính" className="hidden lg:flex items-center gap-gutter-md xl:gap-gutter-xl">
          <NavLink to="/" end className={navClass}>
            Trang chủ
          </NavLink>

          {/* Sản phẩm + Hover Category Tree Mega-Menu */}
          <div className="relative group py-3">
            <NavLink to="/catalog" className={navClass}>
              <span className="inline-flex items-center gap-1">
                <span>Sản phẩm</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">expand_more</span>
              </span>
            </NavLink>

            {rootCategories.length > 0 && (
              <div className="invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-all duration-state-change absolute left-1/2 -translate-x-1/2 top-full w-[680px] bg-surface-container-lowest border border-outline-variant rounded-md shadow-lg p-gutter-lg z-40">
                <div className="grid grid-cols-3 gap-gutter-lg">
                  {rootCategories.map((root) => {
                    const children = categories.filter((c) => String(c.parent_id) === String(root.id));
                    return (
                      <div key={root.id} className="flex flex-col gap-1.5">
                        <Link
                          to={`/catalog?category=${root.slug || root.id}`}
                          className="font-title text-label-lg font-semibold text-on-surface hover:text-primary border-b border-outline-variant pb-1"
                        >
                          {root.name}
                        </Link>
                        {children.map((child) => (
                          <Link
                            key={child.id}
                            to={`/catalog?category=${child.slug || child.id}`}
                            className="font-body text-body-sm text-on-surface-variant hover:text-primary"
                          >
                            {child.name}
                          </Link>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <NavLink to="/about" className={navClass}>
            Giới thiệu
          </NavLink>
          <NavLink to="/contact" className={navClass}>
            Liên hệ tư vấn
          </NavLink>
        </nav>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              setNotifOpen(false);
              setMobileMenuOpen(false);
              setSearchOpen((prev) => !prev);
            }}
            aria-label="Tìm kiếm sản phẩm"
            aria-expanded={searchOpen}
            className={`inline-flex items-center justify-center w-10 h-10 rounded border transition-colors duration-state-change cursor-pointer ${
              searchOpen
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              {searchOpen ? 'close' : 'search'}
            </span>
          </button>

          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setMobileMenuOpen(false);
                  setNotifOpen((prev) => !prev);
                }}
                aria-label="Thông báo đơn hàng"
                aria-expanded={notifOpen}
                className={`relative inline-flex items-center justify-center w-10 h-10 rounded border transition-colors duration-state-change cursor-pointer ${
                  notifOpen
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low'
                }`}
              >
                <span className="material-symbols-outlined" aria-hidden="true">notifications</span>
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-on-error font-label text-[11px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 bg-surface-container-lowest border border-outline-variant rounded-md shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
                    <span className="font-title text-title-md text-on-surface">Thông báo đơn hàng</span>
                    {unreadNotifCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-label text-label-sm">
                        {unreadNotifCount} mới
                      </span>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center font-body text-body-sm text-on-surface-variant m-0">
                        Chưa có thông báo nào.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-surface-container-low transition-colors cursor-pointer flex items-start gap-2.5 ${
                            n.read_at ? '' : 'bg-primary/5'
                          }`}
                        >
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                              n.read_at ? 'bg-transparent' : 'bg-primary'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-title text-label-lg text-on-surface m-0 line-clamp-1">{n.title}</p>
                            <p className="font-body text-body-sm text-on-surface-variant m-0 mt-0.5 line-clamp-2">
                              {n.body}
                            </p>
                            {n.created_at && (
                              <span className="font-label text-label-sm text-on-surface-variant mt-1 block">
                                {new Date(n.created_at).toLocaleString('vi-VN')}
                              </span>
                            )}
                          </div>
                        </button>
                      ))
                    )}
                  </div>

                  <Link
                    to="/account?tab=notifications"
                    onClick={() => setNotifOpen(false)}
                    className="block px-4 py-2.5 text-center border-t border-outline-variant font-label text-label-md text-primary hover:bg-surface-container-low transition-colors"
                  >
                    Xem tất cả thông báo →
                  </Link>
                </div>
              )}
            </div>
          )}

          {user ? (
            <div className="relative group py-2">
              <Link
                to="/account"
                aria-label="Menu tài khoản"
                aria-haspopup="menu"
                className="inline-flex items-center gap-2 pl-1 pr-2 h-10 rounded-full border border-outline-variant bg-surface-container-lowest hover:border-primary transition-colors duration-state-change"
              >
                <span className="w-8 h-8 rounded-full bg-primary text-on-primary font-label text-label-md font-semibold flex items-center justify-center shrink-0">
                  {getInitials(displayName)}
                </span>
                <span className="hidden xl:inline font-label text-label-md text-on-surface max-w-[120px] truncate">
                  {displayName}
                </span>
                <span
                  className="material-symbols-outlined text-[16px] text-on-surface-variant transition-transform duration-state-change group-hover:rotate-180"
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </Link>

              <div
                role="menu"
                className="invisible opacity-0 translate-y-1 group-hover:visible group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:visible group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-state-change absolute right-0 top-full w-64 bg-surface-container-lowest border border-outline-variant rounded-md shadow-lg py-2 z-50"
              >
                <div className="px-4 py-2.5 border-b border-outline-variant">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-title text-label-lg font-semibold text-on-surface truncate m-0">
                      {displayName}
                    </p>
                    {isStaffOrAdmin && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-primary/10 text-primary font-label text-label-sm">
                        {getRoleLabel(user.role)}
                      </span>
                    )}
                  </div>
                  {user.email && (
                    <p className="font-body text-body-sm text-on-surface-variant truncate m-0 mt-0.5">
                      {user.email}
                    </p>
                  )}
                </div>

                <div className="py-1">
                  <Link
                    to="/orders"
                    role="menuitem"
                    className="flex items-center gap-3 px-4 py-2 font-body text-body-md text-on-surface hover:bg-surface-container-low hover:text-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">
                      receipt_long
                    </span>
                    <span>Đơn hàng của bạn</span>
                  </Link>
                  <Link
                    to="/account"
                    role="menuitem"
                    className="flex items-center gap-3 px-4 py-2 font-body text-body-md text-on-surface hover:bg-surface-container-low hover:text-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">
                      person
                    </span>
                    <span>Tài khoản của tôi</span>
                  </Link>
                  <Link
                    to="/returns"
                    role="menuitem"
                    className="flex items-center gap-3 px-4 py-2 font-body text-body-md text-on-surface hover:bg-surface-container-low hover:text-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">assignment_return</span>
                    <span>Trả hàng & hoàn tiền</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => openChat()}
                    role="menuitem"
                    className="flex items-center gap-3 px-4 py-2 font-body text-body-md text-on-surface hover:bg-surface-container-low hover:text-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">
                      architecture
                    </span>
                    <span>Tư vấn không gian AI</span>
                  </button>
                  {isStaffOrAdmin && (
                    <Link
                      to="/admin"
                      role="menuitem"
                      className="flex items-center gap-3 px-4 py-2 font-body text-body-md text-on-surface hover:bg-surface-container-low hover:text-primary transition-colors"
                    >
                      <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">
                        admin_panel_settings
                      </span>
                      <span>Trang quản trị</span>
                    </Link>
                  )}
                </div>

                <div className="border-t border-outline-variant pt-1 mt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={logout}
                    className="w-full flex items-center gap-3 px-4 py-2 font-body text-body-md text-error hover:bg-error/10 transition-colors cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      logout
                    </span>
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <Link
              to="/login"
              aria-label="Đăng nhập"
              className="inline-flex items-center gap-1.5 px-gutter-sm h-10 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined" aria-hidden="true">person</span>
              <span className="hidden sm:inline font-label text-label-md">Đăng nhập</span>
            </Link>
          )}

          <Link
            to="/cart"
            data-cart-target="true"
            className={`whitespace-nowrap shrink-0 inline-flex items-center gap-gutter-sm px-gutter-md h-10 rounded border bg-surface-container-lowest text-on-surface hover:bg-surface-container-low transition-all duration-state-change ${
              cartBump ? 'scale-105 border-primary ring-2 ring-primary/30' : 'border-outline-variant'
            }`}
          >
            <span className="material-symbols-outlined" aria-hidden="true">shopping_bag</span>
            <span className="font-label text-label-lg hidden sm:inline">Giỏ hàng</span>
            {cartCount > 0 && (
              <span
                className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-on-primary font-label text-label-sm tabular-nums transition-transform duration-200 ${
                  cartBump ? 'scale-125' : ''
                }`}
              >
                {cartCount}
              </span>
            )}
          </Link>
        </div>
      </div>

      {searchOpen && (
        <div className="border-t border-outline-variant bg-surface-container-lowest shadow-md">
          <div className="max-w-3xl mx-auto px-gutter-md py-gutter-md">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-gutter-sm">
              <div className="relative flex-1">
                <span
                  className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm sofa, bàn ăn, đèn trang trí, SKU..."
                  className="w-full h-11 pl-10 pr-4 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:outline-none focus:border-primary"
                />
              </div>
              <button
                type="submit"
                className="h-11 px-3.5 sm:px-5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-95 transition-opacity cursor-pointer shrink-0"
              >
                Tìm kiếm
              </button>
            </form>

            {searchQuery.trim().length >= 2 && (
              <div className="mt-3 border border-outline-variant rounded-md bg-surface divide-y divide-outline-variant overflow-hidden">
                {searching ? (
                  <p className="px-4 py-3 font-body text-body-sm text-on-surface-variant m-0">
                    Đang tìm sản phẩm...
                  </p>
                ) : searchResults.length > 0 ? (
                  <>
                    {searchResults.map((product) => {
                      const imgUrl = resolveMediaUrl(product.primary_image_public_id, product.primary_image_version, {
                        fallback: '/images/cat-sofa.jpg',
                      });
                      return (
                        <Link
                          key={product.id}
                          to={`/products/${product.slug || product.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface-container-low transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={imgUrl}
                              alt={product.name}
                              className="w-11 h-11 rounded object-cover bg-surface-container-low shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-title text-body-md text-on-surface truncate m-0">
                                {product.name}
                              </p>
                              <p className="font-label text-label-sm text-on-surface-variant m-0">
                                {getRoomLabel(product.room_type)}
                              </p>
                            </div>
                          </div>
                          <span className="font-title text-label-lg text-primary tabular-nums shrink-0">
                            {product.min_price ? formatVnd(product.min_price) : 'Liên hệ'}
                          </span>
                        </Link>
                      );
                    })}
                    <button
                      type="button"
                      onClick={handleSearchSubmit}
                      className="w-full px-4 py-2.5 text-center font-label text-label-md text-primary hover:bg-surface-container-low transition-colors cursor-pointer"
                    >
                      Xem tất cả kết quả cho &ldquo;{searchQuery.trim()}&rdquo; →
                    </button>
                  </>
                ) : (
                  <p className="px-4 py-3 font-body text-body-sm text-on-surface-variant m-0">
                    Không tìm thấy sản phẩm phù hợp.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {mobileMenuOpen && (
        <nav
          aria-label="Điều hướng di động"
          className="lg:hidden border-t border-outline-variant bg-surface-container-lowest shadow-lg max-h-[calc(100dvh-5rem)] overflow-y-auto"
        >
          <div className="px-gutter-md py-gutter-md flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-1">
              <NavLink
                to="/"
                end
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-2.5 rounded-md font-label text-label-lg ${
                    isActive ? 'bg-primary-container text-on-primary-container font-semibold' : 'text-on-surface hover:bg-surface-container-low'
                  }`
                }
              >
                Trang chủ
              </NavLink>
              <NavLink
                to="/catalog"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-2.5 rounded-md font-label text-label-lg ${
                    isActive ? 'bg-primary-container text-on-primary-container font-semibold' : 'text-on-surface hover:bg-surface-container-low'
                  }`
                }
              >
                Tất cả sản phẩm
              </NavLink>
              <NavLink
                to="/about"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-2.5 rounded-md font-label text-label-lg ${
                    isActive ? 'bg-primary-container text-on-primary-container font-semibold' : 'text-on-surface hover:bg-surface-container-low'
                  }`
                }
              >
                Giới thiệu
              </NavLink>
              <NavLink
                to="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-2.5 rounded-md font-label text-label-lg ${
                    isActive ? 'bg-primary-container text-on-primary-container font-semibold' : 'text-on-surface hover:bg-surface-container-low'
                  }`
                }
              >
                Liên hệ tư vấn
              </NavLink>
            </div>

            {rootCategories.length > 0 && (
              <div className="border-t border-outline-variant pt-3">
                <p className="px-3 mb-2 font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                  Danh mục sản phẩm
                </p>
                <div className="flex flex-wrap gap-1.5 px-2">
                  {rootCategories.map((root) => (
                    <Link
                      key={root.id}
                      to={`/catalog?categoryId=${root.id}`}
                      onClick={() => setMobileMenuOpen(false)}
                      className="px-3 py-1.5 rounded-full border border-outline-variant bg-surface text-on-surface font-body text-body-sm hover:border-primary"
                    >
                      {root.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-outline-variant pt-3 flex flex-col gap-1">
              {user ? (
                <>
                  <Link
                    to="/orders"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3 py-2 rounded-md font-body text-body-md text-on-surface hover:bg-surface-container-low"
                  >
                    <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">receipt_long</span>
                    <span>Đơn hàng của bạn</span>
                  </Link>
                  <Link
                    to="/account"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3 py-2 rounded-md font-body text-body-md text-on-surface hover:bg-surface-container-low"
                  >
                    <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">person</span>
                    <span>Tài khoản của tôi</span>
                  </Link>
                  <Link
                    to="/returns"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3 py-2 rounded-md font-body text-body-md text-on-surface hover:bg-surface-container-low"
                  >
                    <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">assignment_return</span>
                    <span>Trả hàng &amp; hoàn tiền</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openChat();
                    }}
                    className="flex items-center gap-3 px-3 py-2 rounded-md font-body text-body-md text-on-surface hover:bg-surface-container-low text-left cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">architecture</span>
                    <span>Tư vấn không gian AI</span>
                  </button>
                  {isStaffOrAdmin && (
                    <Link
                      to="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-3 px-3 py-2 rounded-md font-body text-body-md text-on-surface hover:bg-surface-container-low"
                    >
                      <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">admin_panel_settings</span>
                      <span>Trang quản trị</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logout();
                    }}
                    className="flex items-center gap-3 px-3 py-2 rounded-md font-body text-body-md text-error hover:bg-error/10 text-left cursor-pointer mt-1"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">logout</span>
                    <span>Đăng xuất</span>
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn w-full justify-center"
                >
                  Đăng nhập / Đăng ký
                </Link>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
