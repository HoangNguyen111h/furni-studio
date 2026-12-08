import { useEffect, useState } from 'react';
import { useNotification } from '../../../../app/NotificationContext.jsx';
import { AdminPageHeader, StatCard } from '../../components/AdminUi.jsx';
import { AdminPagination } from '../../components/AdminPagination.jsx';
import { ProductCreateModal } from '../components/ProductCreateModal.jsx';
import { ProductImportModal } from '../components/ProductImportModal.jsx';
import { ProductFilters } from '../components/ProductFilters.jsx';
import { ProductTable } from '../components/ProductTable.jsx';
import { bulkUpdateProductStatus } from '../admin-product.api.js';
import { useAdminProducts } from '../hooks/useAdminProducts.js';
import { useProductMutations } from '../hooks/useProductMutations.js';

/**
 * Trang danh sách sản phẩm quản trị: lọc, tìm kiếm, cập nhật trạng thái hàng loạt,
 * tạo nhanh sản phẩm và import hàng loạt từ Excel.
 */
export function ProductListPage() {
  const notify = useNotification();
  const [filters, setFilters] = useState({ q: '', categoryId: '', status: '' });
  const [query, setQuery] = useState(filters);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const { products, meta, total, loading, error, reload, reloadMeta } = useAdminProducts(query, page);

  useEffect(() => {
    // Debounce bộ lọc để tránh gọi API liên tục khi đang gõ từ khóa và reset vùng chọn.
    const timer = setTimeout(() => {
      setPage(1);
      setSelectedIds([]);
      setQuery(filters);
    }, 350);
    return () => clearTimeout(timer);
  }, [filters]);
  const { updateProduct, busy } = useProductMutations(reload);

  const activeCount = products.filter((p) => p.status === 'ACTIVE').length;
  const draftCount = products.filter((p) => p.status === 'DRAFT').length;
  const hiddenCount = products.filter((p) => p.status === 'HIDDEN' || p.status === 'DISCONTINUED').length;

  async function handleToggleStatus(id, status) {
    try {
      await updateProduct(id, { status });
      window.dispatchEvent(new Event('admin:work-queue-updated'));
      notify.success(`Đã cập nhật trạng thái sản phẩm sang ${status}`);
    } catch (err) {
      notify.error(err.message);
    }
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectAll() {
    const allIds = products.map((p) => p.id);
    const allSelected = allIds.length > 0 && allIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : allIds);
  }

  async function handleBulkStatus(status) {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const result = await bulkUpdateProductStatus(selectedIds, status);
      setSelectedIds([]);
      window.dispatchEvent(new Event('admin:work-queue-updated'));
      notify.success(`Đã cập nhật ${result.data.updated} sản phẩm.`);
      await reload();
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Catalog"
        title="Quản lý sản phẩm nội thất"
        subtitle="Quản lý mẫu thiết kế, biến thể SKU, hình ảnh thực tế và trạng thái công bố."
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline" onClick={() => setImportOpen(true)}>
              Import Excel
            </button>
            <button type="button" className="btn" onClick={() => setCreateOpen(true)}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
              <span>Tạo sản phẩm mới</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <StatCard icon="chair" label="Sản phẩm phù hợp" value={total} tone="primary" />
        <StatCard icon="check_circle" label="Đang bán (ACTIVE) (trang này)" value={activeCount} tone="success" />
        <StatCard icon="edit_note" label="Bản nháp (DRAFT) (trang này)" value={draftCount} tone="warning" />
        <StatCard icon="visibility_off" label="Đang ẩn / Ngừng (trang này)" value={hiddenCount} />
      </div>

      <ProductFilters filters={filters} categories={meta.categories} onChange={setFilters} />

      {selectedIds.length > 0 && (
        <div className="bg-primary-container/60 border border-primary/30 rounded-md px-gutter-md py-2.5 flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-label text-label-md text-on-primary-container">
            Đã chọn <strong>{selectedIds.length}</strong> sản phẩm
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn h-8 px-3" disabled={busy || bulkBusy} onClick={() => handleBulkStatus('ACTIVE')}>
              Công bố hàng loạt
            </button>
            <button type="button" className="btn btn-outline h-8 px-3" disabled={busy || bulkBusy} onClick={() => handleBulkStatus('HIDDEN')}>
              Ẩn hàng loạt
            </button>
            <button type="button" className="btn btn-outline h-8 px-3 text-error" disabled={busy || bulkBusy} onClick={() => handleBulkStatus('DISCONTINUED')}>
              Ngừng bán hàng loạt
            </button>
            <button type="button" className="btn btn-outline h-8 px-3" onClick={() => setSelectedIds([])}>
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {error && <p className="error-text">{error}</p>}
      {loading ? (
        <div className="card text-on-surface-variant">Đang tải danh sách sản phẩm...</div>
      ) : (
        <ProductTable
          products={products}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelect}
          onToggleSelectAll={toggleSelectAll}
          onToggleStatus={handleToggleStatus}
          onCreateClick={() => setCreateOpen(true)}
        />
      )}

      <AdminPagination
        page={page}
        total={total}
        limit={20}
        loading={loading}
        onPageChange={(next) => {
          setSelectedIds([]);
          setPage(next);
        }}
      />
      <ProductCreateModal
        open={createOpen}
        meta={meta}
        onClose={() => setCreateOpen(false)}
        onCreated={reload}
        onMetaUpdated={() => reloadMeta(true)}
      />
      <ProductImportModal open={importOpen} onClose={() => setImportOpen(false)} onImported={reload} />
    </section>
  );
}
