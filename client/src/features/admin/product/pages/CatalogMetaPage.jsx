import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNotification } from '../../../../app/NotificationContext.jsx';
import { AdminPageHeader, EmptyState } from '../../components/AdminUi.jsx';
import { AdminPagination } from '../../components/AdminPagination.jsx';
import * as api from '../admin-product.api.js';
import { toSlug } from '../product.schema.js';

const TABS = [
  { key: 'categories', label: 'Danh mục', icon: 'category', singular: 'danh mục' },
  { key: 'brands', label: 'Thương hiệu', icon: 'verified', singular: 'thương hiệu' },
  { key: 'styles', label: 'Phong cách', icon: 'style', singular: 'phong cách' },
  { key: 'materials', label: 'Chất liệu', icon: 'texture', singular: 'chất liệu' },
  { key: 'colors', label: 'Màu sắc', icon: 'palette', singular: 'màu sắc' },
];

export function CatalogMetaPage() {
  const notify = useNotification();
  const [tab, setTab] = useState('categories');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ categories: [], brands: [], styles: [], colors: [], materials: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const loadedOnce = useRef(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [parentId, setParentId] = useState('');
  const [hexCode, setHexCode] = useState('#53634F');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  const load = useCallback(async (force = false) => {
    if (!loadedOnce.current) setLoading(true);
    try {
      setMeta(await api.fetchProductMeta({ force }));
    } catch (err) {
      notify.error(err.message);
    } finally {
      loadedOnce.current = true;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const currentTab = TABS.find((t) => t.key === tab) || TABS[0];
  const rootCategories = useMemo(() => meta.categories.filter((c) => !c.parent_id), [meta.categories]);
  const categoryNameMap = useMemo(
    () => new Map(meta.categories.map((c) => [String(c.id), c.name])),
    [meta.categories]
  );

  // Order categories hierarchically: parent -> children
  const orderedCategories = useMemo(() => {
    const result = [];
    for (const parent of rootCategories) {
      result.push({ ...parent, isChild: false });
      const children = meta.categories.filter((c) => String(c.parent_id) === String(parent.id));
      for (const child of children) {
        result.push({ ...child, isChild: true });
      }
    }
    const orphan = meta.categories.filter(
      (c) => c.parent_id && !rootCategories.some((p) => String(p.id) === String(c.parent_id))
    );
    return [...result, ...orphan.map((c) => ({ ...c, isChild: true }))];
  }, [meta.categories, rootCategories]);

  function handleNameChange(val) {
    setName(val);
    if (tab === 'categories') setSlug(toSlug(val));
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) {
      notify.warning(`Vui lòng nhập tên ${currentTab.singular}`);
      return;
    }
    setBusy(true);
    try {
      if (tab === 'categories') {
        await api.createCategory({
          name: name.trim(),
          slug: (slug || toSlug(name)).trim(),
          ...(parentId ? { parentId } : {}),
        });
      } else if (tab === 'colors') {
        await api.createAttribute('colors', { name: name.trim(), hexCode });
      } else {
        await api.createAttribute(tab, { name: name.trim() });
      }
      setName('');
      setSlug('');
      setParentId('');
      notify.success(`Đã thêm ${currentTab.singular} mới`);
      await load(true);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveRename(item) {
    if (!editingName.trim()) return;
    setBusy(true);
    try {
      if (tab === 'categories') await api.updateCategory(item.id, { name: editingName.trim() });
      else await api.updateAttribute(tab, item.id, { name: editingName.trim() });
      setEditingId(null);
      notify.success('Đã cập nhật tên');
      await load(true);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(item) {
    const nextStatus = item.status === 'ACTIVE' ? 'HIDDEN' : 'ACTIVE';
    setBusy(true);
    try {
      if (tab === 'categories') await api.updateCategory(item.id, { status: nextStatus });
      else await api.updateAttribute(tab, item.id, { status: nextStatus });
      notify.success(`Đã chuyển trạng thái sang ${nextStatus}`);
      await load(true);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  const rows = tab === 'categories' ? orderedCategories : meta[tab] || [];
  const visibleRows = rows.slice((page - 1) * 20, page * 20);

  async function handleBulkToggle(nextStatus) {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      await api.bulkUpdateAttributeStatus(tab, selectedIds, nextStatus);
      window.dispatchEvent(new Event('admin:work-queue-updated'));
      notify.success(`Đã cập nhật ${selectedIds.length} mục sang ${nextStatus}`);
      setSelectedIds([]);
      await load(true);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Cấu hình Catalog"
        title="Danh mục & Thuộc tính nội thất"
        subtitle="Phân loại theo nhóm đồ nội thất (Bàn, Ghế, Giường, Tủ, Kệ, Gương...) và các thuộc tính biến thể."
      />

      {/* Segmented Tabs */}
      <div className="bg-surface-container-low p-1 rounded-md inline-flex flex-wrap gap-1 self-start border border-outline-variant">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setPage(1);
                setName('');
                setSlug('');
                setParentId('');
                setEditingId(null);
                setSelectedIds([]);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded font-label text-label-md cursor-pointer transition-colors duration-state-change ${
                active
                  ? 'bg-surface-container-lowest text-on-surface shadow-xs border border-outline-variant'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">{t.icon}</span>
              <span>{t.label}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-surface-container text-label-sm tabular-nums">
                {(meta[t.key] || []).length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Structured Create Form */}
      <form
        noValidate
        onSubmit={handleCreate}
        className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden"
      >
        <div className="px-gutter-lg py-3 border-b border-outline-variant bg-surface-container-low/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[19px]" aria-hidden="true">
              {currentTab.icon}
            </span>
            <h3 className="font-title text-title-md m-0">Thêm {currentTab.singular} mới</h3>
          </div>
          {tab === 'categories' && (
            <span className="text-body-sm text-on-surface-variant">
              Để trống danh mục cha nếu tạo danh mục gốc (VD: Bàn, Ghế, Giường)
            </span>
          )}
        </div>

        <div className="p-gutter-lg grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-end">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md">Tên {currentTab.singular} *</span>
            <input
              className="input"
              placeholder={tab === 'categories' ? 'VD: Ghế sofa góc chữ L' : `Nhập tên ${currentTab.singular}...`}
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
            />
          </label>

          {tab === 'categories' && (
            <>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Đường dẫn (Slug) *</span>
                <input
                  className="input"
                  placeholder="ghe-sofa-goc-chu-l"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Thuộc danh mục cha</span>
                <select className="select" value={parentId} onChange={(e) => setParentId(e.target.value)}>
                  <option value="">-- Danh mục gốc --</option>
                  {rootCategories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
            </>
          )}

          {tab === 'colors' && (
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md">Mã màu Hex</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={hexCode}
                  onChange={(e) => setHexCode(e.target.value)}
                  className="h-10 w-12 rounded border border-outline-variant cursor-pointer bg-surface-container-lowest"
                />
                <input
                  className="input flex-1 tabular-nums"
                  value={hexCode}
                  onChange={(e) => setHexCode(e.target.value)}
                />
              </div>
            </label>
          )}

          <div className={tab === 'categories' ? 'md:col-span-3 flex justify-end pt-1' : 'flex justify-start'}>
            <button type="submit" className="btn" disabled={busy}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
              <span>{busy ? 'Đang lưu...' : `Tạo ${currentTab.singular}`}</span>
            </button>
          </div>
        </div>
      </form>

      {selectedIds.length > 0 && (
        <div className="bg-primary-container/60 border border-primary/30 rounded-md px-gutter-md py-2.5 flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-label text-label-md text-on-primary-container">
            Đã chọn <strong>{selectedIds.length}</strong> mục
          </span>
          <div className="flex items-center gap-2">
            <button type="button" className="btn h-8 px-3" disabled={busy} onClick={() => handleBulkToggle('ACTIVE')}>
              Hiện hàng loạt
            </button>
            <button type="button" className="btn btn-outline h-8 px-3" disabled={busy} onClick={() => handleBulkToggle('HIDDEN')}>
              Ẩn hàng loạt
            </button>
            <button type="button" className="btn btn-outline h-8 px-3" onClick={() => setSelectedIds([])}>
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="card text-on-surface-variant">Đang tải dữ liệu...</div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={currentTab.icon}
          title="Chưa có dữ liệu"
          subtitle="Sử dụng biểu mẫu phía trên để tạo mục đầu tiên."
        />
      ) : (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
          <table className="table">
            <thead className="bg-surface-container-low/60">
              <tr>
                <th className="w-10">
                  <input
                    type="checkbox"
                    checked={visibleRows.length > 0 && visibleRows.every((r) => selectedIds.includes(r.id))}
                    onChange={() => {
                      const all = visibleRows.map((r) => r.id);
                      setSelectedIds(all.every((id) => selectedIds.includes(id)) ? [] : all);
                    }}
                  />
                </th>
                <th>ID</th>
                <th>Tên</th>
                {tab === 'categories' && <th>Slug</th>}
                {tab === 'categories' && <th>Cấp danh mục</th>}
                {tab === 'colors' && <th>Màu sắc</th>}
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((item) => (
                <tr key={item.id} className="hover:bg-surface-container-low/40 transition-colors duration-state-change">
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(item.id)}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                        )
                      }
                    />
                  </td>
                  <td className="tabular-nums text-on-surface-variant">#{item.id}</td>
                  <td className={item.isChild ? 'pl-6 text-on-surface' : 'font-semibold text-on-surface'}>
                    {editingId === item.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          className="input h-8 text-body-sm"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                        />
                        <button type="button" className="btn h-8 px-3" disabled={busy} onClick={() => handleSaveRename(item)}>
                          Lưu
                        </button>
                        <button type="button" className="btn btn-outline h-8 px-3" onClick={() => setEditingId(null)}>
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        {item.isChild && <span className="text-on-surface-variant">↳</span>}
                        <span>{item.name}</span>
                      </span>
                    )}
                  </td>
                  {tab === 'categories' && <td className="text-on-surface-variant">{item.slug}</td>}
                  {tab === 'categories' && (
                    <td>
                      {item.parent_id ? (
                        <span className="badge">
                          Con của: {categoryNameMap.get(String(item.parent_id)) || `#${item.parent_id}`}
                        </span>
                      ) : (
                        <span className="badge badge-accent">Danh mục gốc</span>
                      )}
                    </td>
                  )}
                  {tab === 'colors' && (
                    <td>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="inline-block w-4 h-4 rounded-full border border-outline-variant"
                          style={{ backgroundColor: item.hex_code || '#ccc' }}
                        />
                        <span className="tabular-nums text-body-sm">{item.hex_code || '—'}</span>
                      </span>
                    </td>
                  )}
                  <td>
                    <span className={`badge ${item.status === 'ACTIVE' ? 'bg-success-container text-on-success-container' : ''}`}>
                      {item.status}
                    </span>
                  </td>
                  <td>
                    <div className="flex justify-end gap-gutter-sm">
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => {
                          setEditingId(item.id);
                          setEditingName(item.name);
                        }}
                      >
                        Sửa tên
                      </button>
                      <button type="button" className="btn btn-outline" disabled={busy} onClick={() => toggleStatus(item)}>
                        {item.status === 'ACTIVE' ? 'Ẩn' : 'Hiện'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AdminPagination page={page} total={rows.length} onPageChange={(next) => { setSelectedIds([]); setPage(next); }} />
    </section>
  );
}
