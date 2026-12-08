import { useEffect, useState } from 'react';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest } from '../../../services/api.js';
import { geocodeAddressText } from '../../cart/AddressMiniMap.jsx';
import { AdminPageHeader } from '../components/AdminUi.jsx';
import { AdminPagination } from '../components/AdminPagination.jsx';

const DEFAULT_STORES = [
  {
    id: 'hcm-q3',
    name: 'Cơ sở TP.HCM (Quận 3)',
    address: '128 Nguyễn Thị Minh Khai, Quận 3, TP.HCM',
    lat: 10.776889,
    lng: 106.690497,
    isActive: true,
  },
  {
    id: 'hn-hk',
    name: 'Cơ sở Hà Nội (Hoàn Kiếm)',
    address: '45 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội',
    lat: 21.0245,
    lng: 105.8491,
    isActive: true,
  },
];

/**
 * Giải mã giá trị cấu hình dạng JSON chuỗi hoặc trả về giá trị gốc/fallback.
 * @param {*} raw Giá trị thô từ API cấu hình.
 * @param {*} fallback Giá trị mặc định khi thiếu dữ liệu.
 * @returns {*}
 */
function parseSettingVal(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * Trang cấu hình hệ thống cho quản trị viên: quản lý cơ sở cửa hàng,
 * phí vận chuyển theo khoảng cách, phí trả hàng và nhật ký thay đổi.
 */
export function SettingsPage() {
  const notify = useNotification();
  const [fees, setFees] = useState({
    return_customer_fee_percent: 5,
    shipping_free_km: 4,
    shipping_per_km_standard: 15000,
    shipping_per_km_express: 25000,
    shipping_fee_standard: 50000,
    shipping_fee_express: 150000,
  });
  const [stores, setStores] = useState(DEFAULT_STORES);
  const [newStore, setNewStore] = useState({ name: '', address: '', lat: '', lng: '' });
  const [logs, setLogs] = useState([]);
  const [returnFeeHistory, setReturnFeeHistory] = useState([]);
  const [auditPage, setAuditPage] = useState(1);
  const [feePage, setFeePage] = useState(1);
  const [auditTotal, setAuditTotal] = useState(0);
  const [feeTotal, setFeeTotal] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadAll() {
    const [settings, audit, feeHistory] = await Promise.all([
      apiRequest('/admin/settings'),
      apiRequest(`/admin/audit-logs?page=${auditPage}`),
      apiRequest(`/admin/settings/return-fee/history?page=${feePage}`),
    ]);
    const rows = settings.data || [];

    setFees((current) =>
      Object.fromEntries(
        Object.entries(current).map(([key, fallback]) => {
          const found = rows.find((s) => s.setting_key === key);
          const val = found ? Number(parseSettingVal(found.value_json, fallback)) : fallback;
          return [key, Number.isFinite(val) ? val : fallback];
        })
      )
    );

    const storesRow = rows.find((s) => s.setting_key === 'store_locations');
    const parsedStores = storesRow ? parseSettingVal(storesRow.value_json, DEFAULT_STORES) : DEFAULT_STORES;
    if (Array.isArray(parsedStores) && parsedStores.length > 0) {
      setStores(parsedStores);
    }

    setLogs(audit.data || []);
    setReturnFeeHistory(feeHistory.data || []);
    setAuditTotal(audit.meta?.total ?? 0);
    setFeeTotal(feeHistory.meta?.total ?? 0);
  }

  useEffect(() => {
    loadAll().catch((err) => setError(err.message));
  }, []);

  async function changeHistoryPage(type, page) {
    try {
      const endpoint = type === 'audit' ? 'audit-logs' : 'settings/return-fee/history';
      const res = await apiRequest(`/admin/${endpoint}?page=${page}`);
      if (type === 'audit') {
        setAuditPage(page);
        setLogs(res.data || []);
        setAuditTotal(res.meta?.total ?? 0);
      } else {
        setFeePage(page);
        setReturnFeeHistory(res.data || []);
        setFeeTotal(res.meta?.total ?? 0);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveSetting(key, value, successText) {
    setBusy(true);
    setError('');
    try {
      await apiRequest('/admin/settings', { method: 'PATCH', body: { key, value } });
      notify?.success(successText);
      await loadAll().catch((loadError) => setError(loadError.message));
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  const returnFeeValue = Number(fees.return_customer_fee_percent);
  // Chỉ cho phép tối đa 2 chữ số thập phân và nằm trong khoảng 0-100%.
  const returnFeeValid =
    String(fees.return_customer_fee_percent).trim() !== '' &&
    Number.isFinite(returnFeeValue) &&
    returnFeeValue >= 0 &&
    returnFeeValue <= 100 &&
    Math.abs(returnFeeValue * 100 - Math.round(returnFeeValue * 100)) < 1e-6;

  async function handleGeocodeNewStore() {
    if (!newStore.address.trim()) {
      notify?.warning('Nhập địa chỉ cơ sở trước khi tìm tọa độ.');
      return;
    }
    setBusy(true);
    try {
      const hit = await geocodeAddressText(`${newStore.address.trim()}, Việt Nam`);
      if (!hit) {
        notify?.warning('Không tìm thấy tọa độ chính xác, bạn có thể nhập tay Vĩ độ / Kinh độ.');
        return;
      }
      setNewStore((prev) => ({ ...prev, lat: hit.lat.toFixed(6), lng: hit.lng.toFixed(6) }));
      notify?.success('Đã tìm thấy tọa độ từ địa chỉ.');
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddStore(e) {
    e.preventDefault();
    const lat = Number(newStore.lat);
    const lng = Number(newStore.lng);
    if (!newStore.name.trim() || !newStore.address.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      notify?.warning('Vui lòng nhập đầy đủ tên, địa chỉ và tọa độ (Vĩ độ / Kinh độ) hợp lệ.');
      return;
    }
    const nextStores = [
      ...stores,
      {
        id: `store-${Date.now()}`,
        name: newStore.name.trim(),
        address: newStore.address.trim(),
        lat,
        lng,
        isActive: true,
      },
    ];
    setStores(nextStores);
    setNewStore({ name: '', address: '', lat: '', lng: '' });
    await saveSetting('store_locations', nextStores, 'Đã thêm và lưu cơ sở cửa hàng mới.');
  }

  async function handleToggleStore(id) {
    const nextStores = stores.map((s) => (s.id === id ? { ...s, isActive: s.isActive === false } : s));
    setStores(nextStores);
    await saveSetting('store_locations', nextStores, 'Đã cập nhật trạng thái cơ sở.');
  }

  async function handleRemoveStore(id) {
    if (stores.length <= 1) {
      notify?.warning('Phải giữ ít nhất 1 cơ sở cửa hàng để tính phí giao hàng.');
      return;
    }
    const nextStores = stores.filter((s) => s.id !== id);
    setStores(nextStores);
    await saveSetting('store_locations', nextStores, 'Đã xóa cơ sở cửa hàng.');
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Hệ thống"
        title="Cấu hình cửa hàng, phí vận chuyển & hoàn tiền"
        subtitle="Quản lý cơ sở cửa hàng, phí giao hàng và phí trả hàng do phía khách."
      />

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {/* 1. Store Locations */}
      <div className="card p-gutter-lg flex flex-col gap-gutter-md">
        <div className="border-b border-outline-variant pb-3 flex items-center gap-2">
          <span className="material-symbols-outlined text-primary" aria-hidden="true">storefront</span>
          <h2 className="font-headline text-headline-sm m-0">Vị trí các cơ sở cửa hàng ({stores.length})</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {stores.map((s) => {
            const active = s.isActive !== false;
            return (
              <div
                key={s.id}
                className={`p-gutter-md rounded-md border flex flex-col justify-between gap-3 ${
                  active ? 'border-outline-variant bg-surface-container-lowest' : 'border-outline-variant bg-surface-container-low opacity-70'
                }`}
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-title-md text-on-surface">{s.name}</span>
                    <span
                      className={`badge ${
                        active ? 'bg-success-container text-on-success-container' : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {active ? 'Đang hoạt động' : 'Tạm ngưng'}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant m-0">{s.address}</p>
                  <p className="font-mono text-[12px] text-on-surface-variant m-0">
                    Tọa độ: {Number(s.lat).toFixed(6)}, {Number(s.lng).toFixed(6)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-outline-variant">
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={busy}
                    onClick={() => handleToggleStore(s.id)}
                  >
                    {active ? 'Tạm ngưng' : 'Kích hoạt'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline text-error"
                    disabled={busy || stores.length <= 1}
                    onClick={() => handleRemoveStore(s.id)}
                  >
                    Xóa
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleAddStore} className="p-gutter-md rounded-md bg-surface-container-low border border-outline-variant flex flex-col gap-gutter-sm">
          <h3 className="font-title text-title-md m-0">Thêm cơ sở cửa hàng mới</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
            <input
              className="input w-full"
              required
              placeholder="Tên cơ sở (VD: Cơ sở Đà Nẵng)"
              value={newStore.name}
              onChange={(e) => setNewStore({ ...newStore, name: e.target.value })}
            />
            <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
              <input
                className="input flex-1"
                required
                placeholder="Địa chỉ đầy đủ (VD: 120 Bạch Đằng, Hải Châu, Đà Nẵng)"
                value={newStore.address}
                onChange={(e) => setNewStore({ ...newStore, address: e.target.value })}
              />
              <button
                type="button"
                className="btn btn-outline shrink-0"
                disabled={busy}
                onClick={handleGeocodeNewStore}
              >
                Tìm tọa độ
              </button>
            </div>
            <input
              className="input w-full tabular-nums"
              type="number"
              step="any"
              required
              placeholder="Vĩ độ (Lat)"
              value={newStore.lat}
              onChange={(e) => setNewStore({ ...newStore, lat: e.target.value })}
            />
            <input
              className="input w-full tabular-nums"
              type="number"
              step="any"
              required
              placeholder="Kinh độ (Lng)"
              value={newStore.lng}
              onChange={(e) => setNewStore({ ...newStore, lng: e.target.value })}
            />
            <div className="sm:col-span-2 flex justify-end">
              <button type="submit" className="btn" disabled={busy}>
                + Thêm cơ sở
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="card p-gutter-lg space-y-3">
        <h2 className="font-headline text-headline-sm">Phí trả hàng do phía khách</h2>
        <p className="text-body-sm text-on-surface-variant">Tính trên giá trị hàng được chấp nhận trả sau giảm giá. Lỗi từ phía cửa hàng không tính phí. Mức mặc định là 5%.</p>
        <div className="flex items-end gap-3">
          <label className="text-body-sm">
            Tỷ lệ (%)
            <input
              className="input block mt-1"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={fees.return_customer_fee_percent}
              onChange={(e) => setFees({ ...fees, return_customer_fee_percent: e.target.value })}
            />
          </label>
          <button
            type="button"
            className="btn"
            disabled={busy || !returnFeeValid}
            onClick={() => saveSetting('return_customer_fee_percent', returnFeeValue, 'Đã lưu phí trả hàng.')}
          >
            Lưu phí
          </button>
        </div>
        <p className="text-body-sm text-on-surface-variant m-0">Mức phí được chốt khi tiếp nhận yêu cầu trả hàng; thay đổi mới chỉ áp dụng cho các yêu cầu tạo sau đó.</p>
        <div className="border-t border-outline-variant pt-4">
          <h3 className="font-title text-title-md m-0 mb-3">Nhật ký thay đổi phí</h3>
          {returnFeeHistory.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant m-0">Chưa có lịch sử cập nhật phí được ghi nhận.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Người cập nhật</th>
                    <th>Mức trước</th>
                    <th>Mức sau</th>
                  </tr>
                </thead>
                <tbody>
                  {returnFeeHistory.map((entry) => {
                    const detail = parseSettingVal(entry.metadata_redacted, {});
                    return (
                      <tr key={entry.id}>
                        <td className="tabular-nums">{new Date(entry.created_at).toLocaleString('vi-VN')}</td>
                        <td>{entry.actor_name || `#${entry.actor_id}`}</td>
                        <td className="tabular-nums">{detail?.previousValue == null ? 'Chưa ghi nhận' : `${detail.previousValue}%`}</td>
                        <td className="tabular-nums">{detail?.value == null ? '—' : `${detail.value}%`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <AdminPagination page={feePage} total={feeTotal} onPageChange={(next) => changeHistoryPage('fee', next)} />
      {/* 2. Distance & Fallback Shipping Rates */}
      <div className="card p-gutter-lg flex flex-col gap-gutter-md">
        <div className="border-b border-outline-variant pb-3 flex items-center gap-2">
          <span className="material-symbols-outlined text-primary" aria-hidden="true">local_shipping</span>
          <h2 className="font-headline text-headline-sm m-0">Cấu hình phí giao hàng theo khoảng cách</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {[
            ['shipping_free_km', 'Ngưỡng miễn phí vận chuyển (km)', 'Dưới hoặc bằng số km này sẽ miễn phí (mặc định 4 km)'],
            ['shipping_per_km_standard', 'Đơn giá Tiêu chuẩn từ km thứ 5 (VNĐ/km)', 'Nhân với số km vượt quá ngưỡng miễn phí'],
            ['shipping_per_km_express', 'Đơn giá Giao nhanh từ km thứ 5 (VNĐ/km)', 'Nhân với số km vượt quá ngưỡng miễn phí'],
            ['shipping_fee_standard', 'Phí Tiêu chuẩn mặc định (VNĐ)', 'Áp dụng khi chưa xác định được tọa độ giao hàng'],
            ['shipping_fee_express', 'Phí Giao nhanh mặc định (VNĐ)', 'Áp dụng khi chưa xác định được tọa độ giao hàng'],
          ].map(([key, label, hint]) => (
            <div key={key} className="p-3 rounded-md border border-outline-variant flex items-end justify-between gap-3">
              <label className="flex-1 flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">{label}</span>
                <span className="font-body text-body-sm text-on-surface-variant">{hint}</span>
                <input
                  className="input w-full tabular-nums mt-1"
                  type="number"
                  min="0"
                  value={fees[key]}
                  onChange={(e) => setFees({ ...fees, [key]: e.target.value })}
                />
              </label>
              <button
                type="button"
                className="btn shrink-0"
                disabled={busy}
                onClick={() => saveSetting(key, Number(fees[key]), `Đã lưu ${label.toLowerCase()}.`)}
              >
                Lưu
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Audit Logs */}
      <div className="card p-gutter-lg flex flex-col gap-gutter-md">
        <h2 className="font-headline text-headline-sm m-0">Nhật ký quản trị gần đây</h2>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Người thực hiện</th>
                <th>Hành động</th>
                <th>Đối tượng</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="tabular-nums">{new Date(log.created_at).toLocaleString('vi-VN')}</td>
                  <td>#{log.actor_id}</td>
                  <td>{log.action}</td>
                  <td>{log.entity_type} #{log.entity_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <AdminPagination page={auditPage} total={auditTotal} onPageChange={(next) => changeHistoryPage('audit', next)} />
    </section>
  );
}
