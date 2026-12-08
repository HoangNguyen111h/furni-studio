import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useNotification } from '../../app/NotificationContext.jsx';
import { apiRequest, formatVnd } from '../../services/api.js';
import { getRoleLabel } from '../../services/labels.js';

const TABS = [
  { key: 'profile', label: 'Thông tin & Bảo mật', icon: 'person' },
  { key: 'addresses', label: 'Sổ địa chỉ', icon: 'location_on' },
  { key: 'wishlist', label: 'Sản phẩm yêu thích', icon: 'favorite' },
  { key: 'vouchers', label: 'Mã voucher của tôi', icon: 'sell' },
  { key: 'notifications', label: 'Thông báo', icon: 'notifications' },
  { key: 'support', label: 'Hỗ trợ khách hàng', icon: 'support_agent' },
];

const SUPPORT_TYPES = {
  ORDER_ISSUE: 'Vấn đề đơn hàng',
  SIZE_ADVICE: 'Tư vấn kích thước',
  TECH_SUPPORT: 'Hỗ trợ kỹ thuật',
  OTHER: 'Yêu cầu khác',
};

const SUPPORT_STATUS_META = {
  OPEN: { label: 'Đang mở', cls: 'bg-warning-container text-on-warning-container' },
  IN_PROGRESS: { label: 'Đang xử lý', cls: 'bg-primary-container text-on-primary-container' },
  RESOLVED: { label: 'Đã giải quyết', cls: 'bg-success-container text-on-success-container' },
  CLOSED: { label: 'Đã đóng', cls: 'bg-surface-container-high text-on-surface-variant' },
};

const EMPTY_ADDRESS = {
  recipientName: '',
  phone: '',
  province: '',
  district: '',
  ward: '',
  streetAddress: '',
  isDefault: false,
};

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Trang quản lý tài khoản khách hàng gồm 6 tab: hồ sơ/bảo mật, sổ địa chỉ, yêu thích, voucher, thông báo và hỗ trợ.
 */
export function AccountPage() {
  const notify = useNotification();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const initialTab = TABS.some((t) => t.key === requestedTab) ? requestedTab : 'profile';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [profile, setProfile] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [support, setSupport] = useState([]);

  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [addressForm, setAddressForm] = useState(EMPTY_ADDRESS);
  const [ticket, setTicket] = useState({ type: 'ORDER_ISSUE', subject: '', description: '' });

  async function refresh() {
    const [me, a, w, c, n, s] = await Promise.all([
      apiRequest('/me'),
      apiRequest('/me/addresses'),
      apiRequest('/me/wishlist'),
      // Không để lỗi API voucher làm gián đoạn việc tải các mục tài khoản chính.
      apiRequest('/coupons/available').catch(() => ({ data: [] })),
      apiRequest('/notifications'),
      apiRequest('/support'),
    ]);
    setProfile(me.data);
    setAddresses(a.data || []);
    setWishlist(w.data || []);
    setVouchers(c?.data || []);
    setNotifications(n.data || []);
    setSupport(s.data || []);
  }

  // Đồng bộ tab đang chọn khi URL thay đổi (ví dụ điều hướng từ dropdown thông báo trên Header).
  useEffect(() => {
    if (requestedTab && TABS.some((t) => t.key === requestedTab)) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);

  useEffect(() => {
    refresh()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function runAction(task, successMessage) {
    setBusy(true);
    setError('');
    try {
      const result = await task();
      await refresh();
      if (successMessage) {
        notify?.success(typeof successMessage === 'function' ? successMessage(result) : successMessage);
      }
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    await runAction(
      () =>
        apiRequest('/me', {
          method: 'PATCH',
          body: { fullName: profile.full_name, phone: profile.phone || '' },
        }),
      'Đã cập nhật thông tin cá nhân.'
    );
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      const msg = 'Mật khẩu xác nhận không khớp.';
      setError(msg);
      notify?.error(msg);
      return;
    }
    await runAction(async () => {
      await apiRequest('/me/password', {
        method: 'PUT',
        body: { currentPassword: pwdForm.currentPassword, newPassword: pwdForm.newPassword },
      });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    }, 'Đã đổi mật khẩu thành công.');
  }

  async function handleAddAddress(e) {
    e.preventDefault();
    await runAction(async () => {
      const result = await apiRequest('/me/addresses', { method: 'POST', body: addressForm });
      setAddressForm(EMPTY_ADDRESS);
      setShowAddAddress(false);
      return result;
    }, (result) => result.data.reused ? 'Địa chỉ đã có trong sổ địa chỉ.' : 'Đã thêm địa chỉ giao hàng mới.');
  }

  async function handleCreateTicket(e) {
    e.preventDefault();
    await runAction(async () => {
      await apiRequest('/support', { method: 'POST', body: ticket });
      setTicket({ type: 'ORDER_ISSUE', subject: '', description: '' });
    }, 'Đã gửi yêu cầu hỗ trợ.');
  }

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  if (loading) {
    return (
      <section className="py-gutter-lg">
        <div className="card text-on-surface-variant">Đang tải thông tin tài khoản...</div>
      </section>
    );
  }

  return (
    <section className="py-gutter-lg flex flex-col gap-gutter-lg">
      {/* Top Account Summary Banner */}
      <div className="card p-gutter-lg bg-surface-container-lowest flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md min-w-0">
          <div className="w-16 h-16 rounded-full bg-primary text-on-primary font-headline text-headline-sm flex items-center justify-center shrink-0 shadow-sm">
            {getInitials(profile?.full_name || profile?.email)}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-headline text-headline-md m-0 truncate">
                {profile?.full_name || 'Khách hàng FURNI STUDIO'}
              </h1>
              {profile?.role && profile.role !== 'CUSTOMER' && (
                <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-label text-label-sm">
                  {getRoleLabel(profile.role)}
                </span>
              )}
            </div>
            <p className="font-body text-body-md text-on-surface-variant m-0 mt-0.5 truncate">
              {profile?.email} {profile?.phone ? `· ${profile.phone}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to="/orders" className="btn btn-outline inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">receipt_long</span>
            <span>Đơn hàng của tôi</span>
          </Link>
          <Link to="/returns" className="btn btn-outline inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">assignment_return</span>
            <span>Trả hàng & hoàn tiền</span>
          </Link>
          <Link to="/catalog" className="btn inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">storefront</span>
            <span>Mua sắm</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="card border-error/40 bg-error-container/30 text-on-error-container font-body text-body-md" role="alert">
          {error}
        </div>
      )}

      {/* Sidebar + Tab Content */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-gutter-lg items-start">
        <aside className="card p-2 flex lg:flex-col gap-1 overflow-x-auto lg:sticky lg:top-24">
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            const badge =
              tab.key === 'notifications' && unreadCount > 0
                ? unreadCount
                : tab.key === 'wishlist' && wishlist.length > 0
                  ? wishlist.length
                  : tab.key === 'vouchers' && vouchers.length > 0
                    ? vouchers.length
                    : tab.key === 'addresses' && addresses.length > 0
                      ? addresses.length
                      : null;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setSearchParams(tab.key === 'profile' ? {} : { tab: tab.key });
                }}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded font-label text-label-lg whitespace-nowrap transition-colors cursor-pointer text-left ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </span>
                {badge !== null && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-label-sm tabular-nums ${
                      active ? 'bg-on-primary/20 text-on-primary' : 'bg-surface-container-high text-on-surface'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <div className="flex flex-col gap-gutter-lg min-w-0">
          {/* TAB 1: Profile & Security */}
          {activeTab === 'profile' && profile && (
            <>
              <form className="card flex flex-col gap-gutter-md" onSubmit={handleSaveProfile}>
                <div className="flex items-center gap-2 border-b border-outline-variant pb-3">
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">badge</span>
                  <h2 className="font-headline text-headline-sm m-0">Thông tin cá nhân</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface">
                    <span>Email đăng nhập</span>
                    <input className="input bg-surface-container-low text-on-surface-variant" value={profile.email} disabled />
                  </label>
                  <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface">
                    <span>Họ và tên</span>
                    <input
                      className="input"
                      required
                      minLength={2}
                      value={profile.full_name}
                      onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface md:col-span-2">
                    <span>Số điện thoại</span>
                    <input
                      className="input"
                      placeholder="VD: 0901234567"
                      value={profile.phone || ''}
                      onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button type="submit" className="btn" disabled={busy}>
                    {busy ? 'Đang lưu...' : 'Lưu thông tin'}
                  </button>
                </div>
              </form>

              <form className="card flex flex-col gap-gutter-md" onSubmit={handleChangePassword}>
                <div className="flex items-center gap-2 border-b border-outline-variant pb-3">
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">lock</span>
                  <h2 className="font-headline text-headline-sm m-0">Đổi mật khẩu</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface">
                    <span>Mật khẩu hiện tại</span>
                    <input
                      type="password"
                      className="input"
                      required
                      value={pwdForm.currentPassword}
                      onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface">
                    <span>Mật khẩu mới</span>
                    <input
                      type="password"
                      className="input"
                      required
                      minLength={8}
                      value={pwdForm.newPassword}
                      onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface">
                    <span>Xác nhận mật khẩu mới</span>
                    <input
                      type="password"
                      className="input"
                      required
                      minLength={8}
                      value={pwdForm.confirmPassword}
                      onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button type="submit" className="btn btn-outline" disabled={busy}>
                    Cập nhật mật khẩu
                  </button>
                </div>
              </form>
            </>
          )}

          {/* TAB 2: Addresses */}
          {activeTab === 'addresses' && (
            <div className="card flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">location_on</span>
                  <h2 className="font-headline text-headline-sm m-0">Sổ địa chỉ giao hàng</h2>
                </div>
                <button
                  type="button"
                  className="btn btn-outline inline-flex items-center gap-1.5"
                  onClick={() => setShowAddAddress((v) => !v)}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {showAddAddress ? 'close' : 'add'}
                  </span>
                  <span>{showAddAddress ? 'Đóng form' : 'Thêm địa chỉ'}</span>
                </button>
              </div>

              {showAddAddress && (
                <form
                  onSubmit={handleAddAddress}
                  className="p-gutter-md rounded-md border border-outline-variant bg-surface-container-low flex flex-col gap-gutter-md"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                    <label className="flex flex-col gap-1 font-label text-label-md">
                      <span>Người nhận</span>
                      <input
                        className="input"
                        required
                        minLength={2}
                        value={addressForm.recipientName}
                        onChange={(e) => setAddressForm({ ...addressForm, recipientName: e.target.value })}
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-label text-label-md">
                      <span>Số điện thoại</span>
                      <input
                        className="input"
                        required
                        minLength={8}
                        value={addressForm.phone}
                        onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-label text-label-md">
                      <span>Tỉnh / Thành phố</span>
                      <input
                        className="input"
                        required
                        value={addressForm.province}
                        onChange={(e) => setAddressForm({ ...addressForm, province: e.target.value })}
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-label text-label-md">
                      <span>Quận / Huyện</span>
                      <input
                        className="input"
                        value={addressForm.district}
                        onChange={(e) => setAddressForm({ ...addressForm, district: e.target.value })}
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-label text-label-md">
                      <span>Phường / Xã</span>
                      <input
                        className="input"
                        required
                        value={addressForm.ward}
                        onChange={(e) => setAddressForm({ ...addressForm, ward: e.target.value })}
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-label text-label-md">
                      <span>Số nhà, tên đường</span>
                      <input
                        className="input"
                        required
                        value={addressForm.streetAddress}
                        onChange={(e) => setAddressForm({ ...addressForm, streetAddress: e.target.value })}
                      />
                    </label>
                  </div>
                  <label className="inline-flex items-center gap-2 font-body text-body-md cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addressForm.isDefault}
                      onChange={(e) => setAddressForm({ ...addressForm, isDefault: e.target.checked })}
                    />
                    <span>Đặt làm địa chỉ mặc định</span>
                  </label>
                  <div className="flex justify-end">
                    <button type="submit" className="btn" disabled={busy}>
                      Lưu địa chỉ
                    </button>
                  </div>
                </form>
              )}

              {addresses.length === 0 ? (
                <p className="text-body-md text-on-surface-variant m-0 py-4 text-center">
                  Bạn chưa lưu địa chỉ giao hàng nào.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {addresses.map((a) => (
                    <div
                      key={a.id}
                      className={`p-gutter-md rounded-md border flex flex-col justify-between gap-3 ${
                        a.is_default
                          ? 'border-primary bg-primary/5'
                          : 'border-outline-variant bg-surface-container-lowest'
                      }`}
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-title text-title-md text-on-surface">{a.recipient_name}</span>
                          {Boolean(a.is_default) && (
                            <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary font-label text-label-sm">
                              Mặc định
                            </span>
                          )}
                        </div>
                        <span className="font-body text-body-sm text-on-surface-variant">{a.phone}</span>
                        <p className="font-body text-body-md text-on-surface m-0 mt-1">
                          {[a.street_address, a.ward, a.district, a.province].filter(Boolean).join(', ')}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant">
                        {!a.is_default && (
                          <button
                            type="button"
                            className="btn btn-outline text-label-md"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () => apiRequest(`/me/addresses/${a.id}`, { method: 'PATCH', body: { isDefault: true } }),
                                'Đã đặt làm địa chỉ mặc định.'
                              )
                            }
                          >
                            Đặt mặc định
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-outline text-error border-outline-variant hover:border-error text-label-md"
                          disabled={busy}
                          onClick={() =>
                            runAction(() => apiRequest(`/me/addresses/${a.id}`, { method: 'DELETE' }), 'Đã xóa địa chỉ.')
                          }
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Wishlist */}
          {activeTab === 'wishlist' && (
            <div className="card flex flex-col gap-gutter-md">
              <div className="flex items-center gap-2 border-b border-outline-variant pb-3">
                <span className="material-symbols-outlined text-primary" aria-hidden="true">favorite</span>
                <h2 className="font-headline text-headline-sm m-0">Sản phẩm yêu thích</h2>
              </div>

              {wishlist.length === 0 ? (
                <div className="py-8 text-center flex flex-col items-center gap-3">
                  <p className="font-body text-body-md text-on-surface-variant m-0">
                    Chưa có sản phẩm yêu thích nào.
                  </p>
                  <Link to="/catalog" className="btn btn-outline">
                    Khám phá sản phẩm
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {wishlist.map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          to={`/products/${p.id}`}
                          className="font-title text-title-md text-on-surface hover:text-primary transition-colors block truncate"
                        >
                          {p.name}
                        </Link>
                        {p.created_at && (
                          <span className="font-body text-body-sm text-on-surface-variant">
                            Đã lưu ngày {new Date(p.created_at).toLocaleDateString('vi-VN')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Link to={`/products/${p.id}`} className="btn btn-outline">
                          Xem
                        </Link>
                        <button
                          type="button"
                          className="btn btn-outline text-error border-outline-variant hover:border-error"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              () => apiRequest(`/me/wishlist/${p.id}`, { method: 'DELETE' }),
                              'Đã bỏ khỏi danh sách yêu thích.'
                            )
                          }
                        >
                          Bỏ thích
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Notifications */}
          {activeTab === 'notifications' && (
            <div className="card flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2 border-b border-outline-variant pb-3">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">notifications</span>
                  <h2 className="font-headline text-headline-sm m-0">Thông báo của bạn</h2>
                </div>
                {unreadCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-label text-label-sm">
                    {unreadCount} chưa đọc
                  </span>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="text-body-md text-on-surface-variant m-0 py-6 text-center">
                  Hiện chưa có thông báo nào.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-gutter-md rounded-md border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        n.read_at
                          ? 'border-outline-variant bg-surface-container-lowest'
                          : 'border-primary/40 bg-primary/5'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {!n.read_at && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                          <p className="font-title text-title-md text-on-surface m-0">{n.title}</p>
                        </div>
                        <p className="font-body text-body-md text-on-surface-variant m-0 mt-1">{n.body}</p>
                        {n.created_at && (
                          <span className="font-label text-label-sm text-on-surface-variant mt-1 block">
                            {new Date(n.created_at).toLocaleString('vi-VN')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {n.order_id && (
                          <Link
                            to={`/orders/${n.order_id}`}
                            onClick={() => {
                              if (!n.read_at) {
                                apiRequest(`/notifications/${n.id}/read`, { method: 'PATCH' }).catch(() => {});
                              }
                            }}
                            className="btn btn-outline"
                          >
                            Xem đơn hàng →
                          </Link>
                        )}
                        {!n.read_at && (
                          <button
                            type="button"
                            className="btn btn-outline"
                            disabled={busy}
                            onClick={() =>
                              runAction(() => apiRequest(`/notifications/${n.id}/read`, { method: 'PATCH' }))
                            }
                          >
                            Đánh dấu đã đọc
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: Support */}
          {activeTab === 'support' && (
            <>
              <div className="card flex flex-col gap-gutter-md">
                <div className="flex items-center gap-2 border-b border-outline-variant pb-3">
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">forum</span>
                  <h2 className="font-headline text-headline-sm m-0">Yêu cầu hỗ trợ đã gửi</h2>
                </div>

                {support.length === 0 ? (
                  <p className="text-body-md text-on-surface-variant m-0 py-4 text-center">
                    Bạn chưa gửi yêu cầu hỗ trợ nào.
                  </p>
                ) : (
                  <div className="divide-y divide-outline-variant">
                    {support.map((s) => {
                      const st = SUPPORT_STATUS_META[s.status] || {
                        label: s.status,
                        cls: 'bg-surface-container-high text-on-surface-variant',
                      };
                      return (
                        <Link
                          key={s.id}
                          to={`/support/${s.id}`}
                          className="py-3 flex items-center justify-between gap-3 hover:bg-surface-container-low px-2 rounded transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-title text-title-md text-on-surface m-0 truncate">{s.subject}</p>
                            <p className="font-body text-body-sm text-on-surface-variant m-0 mt-0.5">
                              {SUPPORT_TYPES[s.type] || s.type}
                              {s.created_at ? ` · ${new Date(s.created_at).toLocaleDateString('vi-VN')}` : ''}
                            </p>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm shrink-0 ${st.cls}`}>
                            {st.label}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              <form className="card flex flex-col gap-gutter-md" onSubmit={handleCreateTicket}>
                <div className="flex items-center gap-2 border-b border-outline-variant pb-3">
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">help</span>
                  <h2 className="font-headline text-headline-sm m-0">Gửi yêu cầu hỗ trợ mới</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-1.5 font-label text-label-md">
                    <span>Loại yêu cầu</span>
                    <select
                      className="input"
                      value={ticket.type}
                      onChange={(e) => setTicket({ ...ticket, type: e.target.value })}
                    >
                      <option value="ORDER_ISSUE">Vấn đề đơn hàng</option>
                      <option value="SIZE_ADVICE">Tư vấn kích thước</option>
                      <option value="TECH_SUPPORT">Hỗ trợ kỹ thuật</option>
                      <option value="OTHER">Yêu cầu khác</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5 font-label text-label-md">
                    <span>Tiêu đề</span>
                    <input
                      className="input"
                      required
                      minLength={3}
                      placeholder="VD: Cần tư vấn kích thước sofa"
                      value={ticket.subject}
                      onChange={(e) => setTicket({ ...ticket, subject: e.target.value })}
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5 font-label text-label-md">
                  <span>Nội dung chi tiết</span>
                  <textarea
                    className="input min-h-[110px]"
                    required
                    minLength={5}
                    placeholder="Mô tả chi tiết vấn đề hoặc yêu cầu của bạn..."
                    value={ticket.description}
                    onChange={(e) => setTicket({ ...ticket, description: e.target.value })}
                  />
                </label>

                <div className="flex justify-end">
                  <button type="submit" className="btn" disabled={busy}>
                    Gửi yêu cầu
                  </button>
                </div>
              </form>
            </>
          )}

          {activeTab === 'vouchers' && (
            <div className="card flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">sell</span>
                  <h2 className="font-headline text-headline-sm m-0">Mã voucher có thể sử dụng ({vouchers.length})</h2>
                </div>
                <Link to="/cart" className="font-label text-label-md text-primary hover:underline">
                  Đi tới giỏ hàng →
                </Link>
              </div>

              {vouchers.length === 0 ? (
                <div className="text-center py-gutter-xl text-on-surface-variant">
                  <p className="font-title text-title-md text-on-surface m-0">Hiện chưa có mã voucher khả dụng</p>
                  <p className="text-body-sm m-0 mt-1">Các mã giảm giá mới dành cho tài khoản của bạn sẽ hiển thị tại đây.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {vouchers.map((c) => {
                    const discountText =
                      c.discount_type === 'PERCENT'
                        ? `Giảm ${Number(c.discount_value)}%${c.max_discount ? ` (tối đa ${formatVnd(c.max_discount)})` : ''}`
                        : `Giảm ${formatVnd(c.discount_value)}`;
                    return (
                      <div
                        key={c.id}
                        className="rounded-xl border border-outline-variant bg-surface-container-low/50 p-gutter-md flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="inline-block rounded bg-primary-container px-2.5 py-1 font-mono font-semibold text-label-lg text-on-primary-container">
                              {c.code}
                            </span>
                            <span className="ml-2 inline-block rounded-full bg-surface-container-high px-2 py-0.5 font-label text-label-sm text-on-surface-variant">
                              {c.apply_to === 'SHIPPING' ? 'Giảm phí vận chuyển' : 'Giảm tiền hàng'}
                            </span>
                            <p className="font-title text-title-sm text-on-surface m-0 mt-2">{discountText}</p>
                          </div>
                          <button
                            type="button"
                            className="btn btn-outline h-8 px-3 shrink-0"
                            onClick={() => {
                              navigator.clipboard?.writeText(c.code);
                              notify?.success(`Đã sao chép mã ${c.code}`);
                            }}
                          >
                            Sao chép
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/70 pt-2.5 text-body-sm text-on-surface-variant">
                          <span>
                            {Number(c.min_order_value) > 0
                              ? `Đơn tối thiểu ${formatVnd(c.min_order_value)}`
                              : 'Áp dụng cho mọi đơn hàng'}
                          </span>
                          <span className="tabular-nums">
                            HSD: {c.ends_at ? new Date(c.ends_at).toLocaleDateString('vi-VN') : '—'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
