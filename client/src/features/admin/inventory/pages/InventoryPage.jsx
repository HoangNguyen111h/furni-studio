import { useState } from 'react';
import { useNotification } from '../../../../app/NotificationContext.jsx';
import { formatVnd } from '../../../../services/api.js';
import { getStatusLabel, getStockActionLabel } from '../../../../services/labels.js';
import { AdminPageHeader, EmptyState, StatCard } from '../../components/AdminUi.jsx';
import { AdminPagination } from '../../components/AdminPagination.jsx';
import * as api from '../admin-inventory.api.js';
import { InventoryTable } from '../components/InventoryTable.jsx';
import { StockDocumentForm } from '../components/StockDocumentForm.jsx';
import { SupplierManager } from '../components/SupplierManager.jsx';
import { useAdminInventory } from '../hooks/useAdminInventory.js';

const TABS = [
  { key: 'stock', label: 'Tồn kho', icon: 'inventory_2' },
  { key: 'docs', label: 'Phiếu kho', icon: 'receipt_long' },
  { key: 'movements', label: 'Lịch sử', icon: 'history' },
  { key: 'suppliers', label: 'Nhà cung cấp', icon: 'local_shipping' },
];

/**
 * Trang quản lý kho hàng tổng hợp theo 4 tab: tồn kho, phiếu kho, lịch sử biến động và nhà cung cấp.
 */
export function InventoryPage() {
  const notify = useNotification();
  const [tab, setTab] = useState('stock');
  // Lưu trang hiện tại riêng cho từng tab để không bị mất vị trí khi chuyển qua lại.
  const [pageByTab, setPageByTab] = useState({ stock: 1, docs: 1, movements: 1, suppliers: 1 });
  const page = pageByTab[tab];
  const [lowStock, setLowStock] = useState(false);
  const [busy, setBusy] = useState(false);
  const { inventories, documents, movements, suppliers, totals, loading, error, reload } = useAdminInventory(lowStock, tab, page);

  const totalOnHand = inventories.reduce((s, i) => s + Number(i.on_hand || 0), 0);
  const lowCount = inventories.filter((i) => Number(i.available_qty) <= Number(i.low_stock_threshold)).length;
  const totalValue = inventories.reduce((s, i) => s + Number(i.total_value || 0), 0);

  async function runAction(fn, successMsg = 'Thao tác kho thành công') {
    setBusy(true);
    try {
      await fn();
      window.dispatchEvent(new Event('admin:work-queue-updated'));
      await reload();
      notify.success(successMsg);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Kho vận"
        title="Quản lý kho hàng & Nhập xuất"
        subtitle="Theo dõi tồn thực, giữ chỗ đơn hàng, ghi sổ phiếu nhập/điều chỉnh và giá vốn bình quân."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <StatCard icon="qr_code_2" label="Tổng SKU theo dõi" value={totals.stock ?? 0} tone="primary" />
        <StatCard icon="inventory" label="Tồn thực (trang này)" value={totalOnHand} tone="success" />
        <StatCard icon="warning" label="Sắp hết (trang này)" value={lowCount} tone="warning" />
        <StatCard icon="payments" label="Giá trị (trang này)" value={formatVnd(totalValue)} />
      </div>

      {/* Segmented Tabs */}
      <div className="bg-surface-container-low p-1 rounded-md inline-flex flex-wrap gap-1 self-start border border-outline-variant">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded font-label text-label-md cursor-pointer transition-colors duration-state-change ${
                active
                  ? 'bg-surface-container-lowest text-on-surface shadow-xs border border-outline-variant'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">{t.icon}</span>
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {error && <p className="error-text">{error}</p>}

      {loading ? (
        <div className="card text-on-surface-variant">Đang tải dữ liệu kho...</div>
      ) : tab === 'stock' ? (
        <>
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md px-gutter-md py-3 flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={lowStock}
                onChange={(e) => {
                  setPageByTab((previous) => ({ ...previous, stock: 1 }));
                  setLowStock(e.target.checked);
                }}
              />
              <span className="font-label text-label-md">
                Chỉ hiển thị SKU sắp hết hàng (khả dụng ≤ ngưỡng cảnh báo)
              </span>
            </label>
          </div>
          <InventoryTable inventories={inventories} />
        </>
      ) : tab === 'docs' ? (
        <>
          <StockDocumentForm
            inventories={inventories}
            suppliers={suppliers}
            busy={busy}
            onCreate={(body) => runAction(() => api.createStockDocument(body), 'Đã tạo phiếu kho nháp')}
          />
          {documents.length === 0 ? (
            <EmptyState icon="receipt_long" title="Chưa có phiếu kho nào" subtitle="Tạo phiếu nhập hoặc điều chỉnh ở biểu mẫu phía trên." />
          ) : (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
              <table className="table">
                <thead className="bg-surface-container-low/60">
                  <tr>
                    <th>Mã phiếu</th>
                    <th>Loại</th>
                    <th>Trạng thái</th>
                    <th>Ghi chú</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((d) => (
                    <tr key={d.id} className="hover:bg-surface-container-low/40">
                      <td className="tabular-nums font-medium">{d.code}</td>
                      <td><span className="badge badge-accent">{getStockActionLabel(d.type)}</span></td>
                      <td>
                        <span className={`badge ${d.status === 'POSTED' ? 'bg-success-container text-on-success-container' : 'bg-warning-container text-on-warning-container'}`}>
                          {getStatusLabel(d.status)}
                        </span>
                      </td>
                      <td className="text-on-surface-variant">{d.note || '—'}</td>
                      <td className="text-right">
                        {d.status === 'DRAFT' && (
                          <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={() => runAction(() => api.postStockDocument(d.id), 'Đã ghi sổ phiếu kho')}
                          >
                            Ghi sổ
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : tab === 'movements' ? (
        movements.length === 0 ? (
          <EmptyState icon="history" title="Chưa có biến động kho" subtitle="Lịch sử nhập, xuất, giữ chỗ và điều chỉnh sẽ hiện tại đây." />
        ) : (
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
            <table className="table">
              <thead className="bg-surface-container-low/60">
                <tr>
                  <th>ID</th>
                  <th>Mã biến thể</th>
                  <th>Hành động</th>
                  <th>Tồn (+/-)</th>
                  <th>Tồn sau</th>
                  <th>Giữ chỗ sau</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-surface-container-low/40">
                    <td className="tabular-nums text-on-surface-variant">#{m.id}</td>
                    <td className="tabular-nums">#{m.variant_id}</td>
                    <td><span className="badge">{getStockActionLabel(m.action)}</span></td>
                    <td className={`tabular-nums font-medium ${Number(m.on_hand_delta) >= 0 ? 'text-success' : 'text-error'}`}>
                      {Number(m.on_hand_delta) > 0 ? `+${m.on_hand_delta}` : m.on_hand_delta}
                    </td>
                    <td className="tabular-nums">{m.on_hand_after}</td>
                    <td className="tabular-nums">{m.reserved_after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <SupplierManager
          suppliers={suppliers}
          busy={busy}
          onCreate={(body) => runAction(() => api.createSupplier(body), 'Đã thêm nhà cung cấp')}
          onUpdate={(id, body) => runAction(() => api.updateSupplier(id, body), 'Đã cập nhật nhà cung cấp')}
        />
      )}
      <AdminPagination
        page={page}
        total={totals[tab] ?? 0}
        loading={loading}
        onPageChange={(next) => setPageByTab((previous) => ({ ...previous, [tab]: next }))}
      />
    </section>
  );
}
