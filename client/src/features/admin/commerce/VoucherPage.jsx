import { useEffect, useMemo, useState } from 'react';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest, formatVnd } from '../../../services/api.js';
import { AdminFilterBar, AdminPageHeader, EmptyState, StatCard } from '../components/AdminUi.jsx';
import { AdminPagination } from '../components/AdminPagination.jsx';

/**
 * Chuyển đối tượng Date sang chuỗi phù hợp cho input `datetime-local`.
 * @param {Date} date Thời điểm cần định dạng.
 * @returns {string}
 */
function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Khởi tạo giá trị mặc định cho biểu mẫu tạo voucher (hiệu lực 30 ngày từ hiện tại).
 */
function buildInitialForm() {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  return {
    code: '',
    discountType: 'PERCENT',
    applyTo: 'ORDER',
    discountValue: '10',
    maxDiscount: '',
    minOrderValue: '0',
    usageLimit: '',
    perUserLimit: '1',
    startsAt: toLocalInputValue(now),
    endsAt: toLocalInputValue(nextMonth),
  };
}

/**
 * Trang quản lý mã giảm giá (Voucher): tìm kiếm, lọc trạng thái,
 * tạo mới và bật/tắt hiệu lực voucher.
 */
export function VoucherPage() {
  const notify = useNotification();
  const [coupons, setCoupons] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [form, setForm] = useState(buildInitialForm);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    // Trì hoãn cập nhật từ khóa tìm kiếm để giảm số lần gọi API khi đang gõ.
    const timer = setTimeout(() => {
      setPage(1);
      setQ(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  async function refresh({ silent = false } = {}) {
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (q) params.set('q', q);
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiRequest(`/admin/coupons?${params.toString()}`);
      setCoupons(res.data || []);
      setTotal(res.meta?.total ?? 0);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, [page, q, statusFilter]);

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        discountType: form.discountType,
        applyTo: form.applyTo,
        discountValue: Number(form.discountValue),
        minOrderValue: Number(form.minOrderValue) || 0,
        perUserLimit: Number(form.perUserLimit) || 1,
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: new Date(form.endsAt).toISOString(),
        ...(form.maxDiscount !== '' ? { maxDiscount: Number(form.maxDiscount) } : {}),
        ...(form.usageLimit !== '' ? { usageLimit: Number(form.usageLimit) } : {}),
      };
      await apiRequest('/admin/coupons', { method: 'POST', body: payload });
      notify?.success(`Đã tạo voucher ${payload.code}`);
      setForm(buildInitialForm());
      setShowCreate(false);
      await refresh({ silent: true });
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(c) {
    const nextStatus = c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setBusy(true);
    try {
      await apiRequest(`/admin/coupons/${c.id}`, { method: 'PATCH', body: { status: nextStatus } });
      notify?.success(
        nextStatus === 'ACTIVE' ? `Đã kích hoạt voucher ${c.code}` : `Đã tạm ngưng voucher ${c.code}`
      );
      await refresh({ silent: true });
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  const stats = useMemo(() => {
    const now = Date.now();
    const activeCount = coupons.filter(
      (c) => c.status === 'ACTIVE' && new Date(c.ends_at).getTime() > now
    ).length;
    const inactiveOrExpired = coupons.length - activeCount;
    return { total, activeCount, inactiveOrExpired };
  }, [coupons, total]);

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Khuyến mãi & Tiếp thị"
        title="Quản lý Voucher"
        subtitle="Tạo mã giảm giá theo phần trăm hoặc số tiền cố định, kiểm soát điều kiện đơn tối thiểu và thời gian hiệu lực."
        actions={
          <button
            type="button"
            className="btn"
            onClick={() => setShowCreate((v) => !v)}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showCreate ? 'close' : 'add'}
            </span>
            <span>{showCreate ? 'Đóng biểu mẫu' : 'Tạo voucher mới'}</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <StatCard icon="sell" label="Tổng số voucher" value={stats.total} />
        <StatCard icon="check_circle" label="Đang hiệu lực (trang này)" value={stats.activeCount} tone="success" />
        <StatCard icon="pause_circle" label="Tạm ngưng / Hết hạn (trang này)" value={stats.inactiveOrExpired} tone="warning" />
      </div>

      <AdminFilterBar
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Tìm theo mã voucher..."
        hasActiveFilters={Boolean(searchInput || statusFilter)}
        onReset={() => {
          setSearchInput('');
          setQ('');
          setStatusFilter('');
          setPage(1);
        }}
      >
        <select
          className="input"
          aria-label="Lọc theo trạng thái voucher"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang kích hoạt</option>
          <option value="INACTIVE">Tạm ngưng</option>
        </select>
      </AdminFilterBar>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {showCreate && (
        <form className="card p-gutter-lg flex flex-col gap-gutter-md" onSubmit={handleCreate}>
          <div className="border-b border-outline-variant pb-3 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary" aria-hidden="true">confirmation_number</span>
            <h2 className="font-headline text-headline-sm m-0">Tạo mã giảm giá mới</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Mã voucher *</span>
              <input
                className="input w-full uppercase font-mono"
                required
                minLength={2}
                maxLength={64}
                placeholder="VD: FURNI10"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              />
            </label>

            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Loại giảm giá *</span>
              <select
                className="select w-full"
                value={form.discountType}
                onChange={(e) => setForm({ ...form, discountType: e.target.value })}
              >
                <option value="PERCENT">Theo phần trăm (%)</option>
                <option value="FIXED">Số tiền cố định (VNĐ)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Áp dụng cho *</span>
              <select
                className="select w-full"
                value={form.applyTo}
                onChange={(e) => setForm({ ...form, applyTo: e.target.value })}
              >
                <option value="ORDER">Tiền hàng (Giá trị sản phẩm)</option>
                <option value="SHIPPING">Phí vận chuyển</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>{form.discountType === 'PERCENT' ? 'Mức giảm (%) *' : 'Số tiền giảm (VNĐ) *'}</span>
              <input
                className="input w-full tabular-nums"
                type="number"
                min="1"
                max={form.discountType === 'PERCENT' ? 100 : undefined}
                required
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
              />
            </label>

            {form.discountType === 'PERCENT' && (
              <label className="flex flex-col gap-1.5 font-label text-label-md">
                <span>Giảm tối đa (VNĐ, bỏ trống nếu không giới hạn)</span>
                <input
                  className="input w-full tabular-nums"
                  type="number"
                  min="0"
                  placeholder="VD: 500000"
                  value={form.maxDiscount}
                  onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Đơn tối thiểu (VNĐ) *</span>
              <input
                className="input w-full tabular-nums"
                type="number"
                min="0"
                required
                value={form.minOrderValue}
                onChange={(e) => setForm({ ...form, minOrderValue: e.target.value })}
              />
            </label>

            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Tổng lượt dùng (bỏ trống = không giới hạn)</span>
              <input
                className="input w-full tabular-nums"
                type="number"
                min="1"
                placeholder="VD: 100"
                value={form.usageLimit}
                onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
              />
            </label>

            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Lượt tối đa mỗi khách *</span>
              <input
                className="input w-full tabular-nums"
                type="number"
                min="1"
                required
                value={form.perUserLimit}
                onChange={(e) => setForm({ ...form, perUserLimit: e.target.value })}
              />
            </label>

            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Bắt đầu hiệu lực *</span>
              <input
                className="input w-full"
                type="datetime-local"
                required
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
              />
            </label>

            <label className="flex flex-col gap-1.5 font-label text-label-md">
              <span>Kết thúc hiệu lực *</span>
              <input
                className="input w-full"
                type="datetime-local"
                required
                value={form.endsAt}
                onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
            <button type="button" className="btn btn-outline" onClick={() => setShowCreate(false)}>
              Hủy
            </button>
            <button type="submit" className="btn" disabled={busy}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>
              <span>{busy ? 'Đang lưu...' : 'Lưu voucher'}</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="card text-on-surface-variant">Đang tải danh sách voucher...</div>
      ) : coupons.length === 0 ? (
        <EmptyState
          icon="sell"
          title="Chưa có mã giảm giá nào"
          subtitle="Tạo mã voucher đầu tiên để áp dụng cho khách hàng khi thanh toán."
        />
      ) : (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
          <table className="table">
            <thead className="bg-surface-container-low/60">
              <tr>
                <th>Mã voucher</th>
                <th>Áp dụng cho</th>
                <th>Mức giảm</th>
                <th>Đơn tối thiểu</th>
                <th>Giới hạn</th>
                <th>Thời gian hiệu lực</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => {
                const expired = new Date(c.ends_at).getTime() <= Date.now();
                const isActive = c.status === 'ACTIVE' && !expired;
                return (
                  <tr key={c.id} className="hover:bg-surface-container-low/40">
                    <td>
                      <span className="font-mono font-semibold text-primary px-2 py-0.5 rounded bg-primary/10">
                        {c.code}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${c.apply_to === 'SHIPPING' ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container-high text-on-surface'}`}>
                        {c.apply_to === 'SHIPPING' ? 'Phí vận chuyển' : 'Tiền hàng'}
                      </span>
                    </td>
                    <td>
                      <div className="font-medium text-on-surface tabular-nums">
                        {c.discount_type === 'PERCENT' ? `${c.discount_value}%` : formatVnd(c.discount_value)}
                      </div>
                      {c.max_discount !== null && c.discount_type === 'PERCENT' && (
                        <div className="text-body-sm text-on-surface-variant tabular-nums">
                          Tối đa {formatVnd(c.max_discount)}
                        </div>
                      )}
                    </td>
                    <td className="tabular-nums">{formatVnd(c.min_order_value)}</td>
                    <td className="text-body-sm text-on-surface-variant tabular-nums">
                      <div>Tổng: {c.usage_limit ?? 'Không giới hạn'}</div>
                      <div>Mỗi khách: {c.per_user_limit} lượt</div>
                    </td>
                    <td className="text-body-sm text-on-surface-variant tabular-nums">
                      <div>Từ: {new Date(c.starts_at).toLocaleString('vi-VN')}</div>
                      <div>Đến: {new Date(c.ends_at).toLocaleString('vi-VN')}</div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          isActive
                            ? 'bg-success-container text-on-success-container'
                            : expired
                              ? 'bg-error-container text-on-error-container'
                              : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {isActive ? 'Đang hoạt động' : expired ? 'Đã hết hạn' : 'Ngưng hoạt động'}
                      </span>
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={busy}
                        onClick={() => handleToggle(c)}
                      >
                        {c.status === 'ACTIVE' ? 'Tạm ngưng' : 'Kích hoạt'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <AdminPagination page={page} total={total} loading={loading} onPageChange={setPage} />
    </section>
  );
}
