import { useCallback, useEffect, useState } from 'react';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest } from '../../../services/api.js';
import { getProductImageUrl } from '../../orders/orderLabels.js';
import { OrderDialog } from '../../orders/components/OrderDialog.jsx';
import { AdminPageHeader, EmptyState, StatusBadge } from '../components/AdminUi.jsx';
import { AdminPagination } from '../components/AdminPagination.jsx';
import { toSlug } from '../product/product.schema.js';

export function MarketingPage() {
  const notify = useNotification();
  const [tab, setTab] = useState('banners');
  const [banners, setBanners] = useState([]);
  const [collections, setCollections] = useState([]);
  const [bannerPage, setBannerPage] = useState(1);
  const [collectionPage, setCollectionPage] = useState(1);
  const [bannerTotal, setBannerTotal] = useState(0);
  const [collectionTotal, setCollectionTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [showCreateBanner, setShowCreateBanner] = useState(false);
  const [bannerForm, setBannerForm] = useState({ title: '', targetUrl: '', sortOrder: '0' });
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState('');

  const [showCreateCollection, setShowCreateCollection] = useState(false);
  const [collectionForm, setCollectionForm] = useState({ name: '', slug: '', description: '' });

  const [activeCollection, setActiveCollection] = useState(null);
  const [collectionProducts, setCollectionProducts] = useState([]);
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState([]);
  const [modalBusy, setModalBusy] = useState(false);

  useEffect(() => {
    if (!bannerFile) {
      setBannerPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(bannerFile);
    setBannerPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [bannerFile]);

  const loadBanners = useCallback(async (page = bannerPage) => {
    const res = await apiRequest(`/admin/banners?page=${page}`);
    setBanners(res.data || []);
    setBannerTotal(res.meta?.total ?? 0);
  }, [bannerPage]);

  const loadCollections = useCallback(async (page = collectionPage) => {
    const res = await apiRequest(`/admin/collections?page=${page}`);
    setCollections(res.data || []);
    setCollectionTotal(res.meta?.total ?? 0);
  }, [collectionPage]);

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      await Promise.all([loadBanners(bannerPage), loadCollections(collectionPage)]);
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [loadBanners, loadCollections, bannerPage, collectionPage]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateBanner(e) {
    e.preventDefault();
    if (!bannerFile) {
      notify?.warning('Vui lòng chọn ảnh banner (JPG, PNG hoặc WebP).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('image', bannerFile);
      formData.append('title', bannerForm.title.trim());
      if (bannerForm.targetUrl.trim()) formData.append('targetUrl', bannerForm.targetUrl.trim());
      formData.append('sortOrder', String(Number(bannerForm.sortOrder) || 0));

      await apiRequest('/admin/banners', { method: 'POST', body: formData });
      notify?.success('Đã tạo banner mới');
      setBannerForm({ title: '', targetUrl: '', sortOrder: '0' });
      setBannerFile(null);
      setShowCreateBanner(false);
      await loadBanners(1);
      setBannerPage(1);
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleBanner(item) {
    const nextStatus = item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setBusy(true);
    try {
      await apiRequest(`/admin/banners/${item.id}`, { method: 'PATCH', body: { status: nextStatus } });
      notify?.success(nextStatus === 'ACTIVE' ? 'Đã bật banner' : 'Đã ẩn banner');
      await loadBanners(bannerPage);
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCollection(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest('/admin/collections', {
        method: 'POST',
        body: {
          name: collectionForm.name.trim(),
          slug: (collectionForm.slug || toSlug(collectionForm.name)).trim(),
          ...(collectionForm.description.trim() ? { description: collectionForm.description.trim() } : {}),
        },
      });
      notify?.success('Đã tạo bộ sưu tập mới');
      setCollectionForm({ name: '', slug: '', description: '' });
      setShowCreateCollection(false);
      await loadCollections(1);
      setCollectionPage(1);
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleCollection(item) {
    const nextStatus = item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setBusy(true);
    try {
      await apiRequest(`/admin/collections/${item.id}`, { method: 'PATCH', body: { status: nextStatus } });
      notify?.success(nextStatus === 'ACTIVE' ? 'Đã bật bộ sưu tập' : 'Đã ẩn bộ sưu tập');
      await loadCollections(collectionPage);
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function openCollectionProducts(collection) {
    setActiveCollection(collection);
    setProductQuery('');
    setProductResults([]);
    setModalBusy(true);
    try {
      const [itemsRes, prodRes] = await Promise.all([
        apiRequest(`/admin/collections/${collection.id}/products`),
        apiRequest('/admin/products?limit=12'),
      ]);
      setCollectionProducts(itemsRes.data || []);
      setProductResults(prodRes.data || []);
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setModalBusy(false);
    }
  }

  async function searchProductsForCollection(q) {
    setProductQuery(q);
    try {
      const res = await apiRequest(`/admin/products?limit=12${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`);
      setProductResults(res.data || []);
    } catch (err) {
      notify?.error(err.message);
    }
  }

  async function addProductToCollection(productId) {
    if (!activeCollection) return;
    setModalBusy(true);
    try {
      await apiRequest(`/admin/collections/${activeCollection.id}/products`, { method: 'POST', body: { productId: String(productId) } });
      const res = await apiRequest(`/admin/collections/${activeCollection.id}/products`);
      setCollectionProducts(res.data || []);
      notify?.success('Đã thêm sản phẩm vào bộ sưu tập');
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setModalBusy(false);
    }
  }

  async function removeProductFromCollection(productId) {
    if (!activeCollection) return;
    setModalBusy(true);
    try {
      await apiRequest(`/admin/collections/${activeCollection.id}/products/${productId}`, { method: 'DELETE' });
      setCollectionProducts((prev) => prev.filter((p) => String(p.id) !== String(productId)));
      notify?.success('Đã gỡ sản phẩm khỏi bộ sưu tập');
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setModalBusy(false);
    }
  }

  const assignedIds = new Set(collectionProducts.map((p) => String(p.id)));

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Khuyến mãi & Tiếp thị"
        title="Banner & Bộ sưu tập"
        subtitle="Quản lý hình ảnh quảng bá trên trang chủ và nhóm sản phẩm theo chủ đề."
        actions={
          tab === 'banners' ? (
            <button type="button" className="btn" onClick={() => setShowCreateBanner((v) => !v)}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{showCreateBanner ? 'close' : 'add'}</span>
              <span>{showCreateBanner ? 'Đóng biểu mẫu' : 'Tạo banner mới'}</span>
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => setShowCreateCollection((v) => !v)}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{showCreateCollection ? 'close' : 'add'}</span>
              <span>{showCreateCollection ? 'Đóng biểu mẫu' : 'Tạo bộ sưu tập'}</span>
            </button>
          )
        }
      />

      <div className="bg-surface-container-low p-1 rounded-md inline-flex gap-1 self-start border border-outline-variant">
        {[
          { key: 'banners', label: `Banner (${bannerTotal})`, icon: 'image' },
          { key: 'collections', label: `Bộ sưu tập (${collectionTotal})`, icon: 'collections_bookmark' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded font-label text-label-md cursor-pointer transition-colors duration-state-change ${
              tab === item.key
                ? 'bg-surface-container-lowest text-on-surface shadow-xs border border-outline-variant'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {tab === 'banners' ? (
        <>
          {showCreateBanner && (
            <form className="card p-gutter-lg flex flex-col gap-gutter-md" onSubmit={handleCreateBanner}>
              <h2 className="font-title text-title-md m-0">Thêm banner trang chủ</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5 font-label text-label-md">
                  <span>Tiêu đề banner *</span>
                  <input
                    className="input w-full"
                    required
                    minLength={2}
                    maxLength={150}
                    placeholder="VD: Bộ sưu tập Phòng khách Bắc Âu"
                    value={bannerForm.title}
                    onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-1.5 font-label text-label-md">
                  <span>Đường dẫn khi nhấn (không bắt buộc)</span>
                  <input
                    className="input w-full"
                    type="url"
                    placeholder="https://..."
                    value={bannerForm.targetUrl}
                    onChange={(e) => setBannerForm({ ...bannerForm, targetUrl: e.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-1.5 font-label text-label-md">
                  <span>Ảnh banner (JPG, PNG, WebP) *</span>
                  <input
                    className="input w-full"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                    onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                  />
                </label>
                <label className="flex flex-col gap-1.5 font-label text-label-md">
                  <span>Thứ tự hiển thị</span>
                  <input
                    className="input w-full"
                    type="number"
                    value={bannerForm.sortOrder}
                    onChange={(e) => setBannerForm({ ...bannerForm, sortOrder: e.target.value })}
                  />
                </label>
              </div>
              {bannerPreview && (
                <div className="rounded-lg border border-outline-variant overflow-hidden max-w-md bg-surface-container-low">
                  <img src={bannerPreview} alt="Xem trước banner" className="w-full h-36 object-cover" />
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-outline" onClick={() => setShowCreateBanner(false)}>Hủy</button>
                <button type="submit" className="btn" disabled={busy}>{busy ? 'Đang tải lên...' : 'Tạo banner'}</button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="card text-on-surface-variant">Đang tải danh sách banner...</div>
          ) : banners.length === 0 ? (
            <EmptyState icon="image" title="Chưa có banner nào" subtitle="Tải lên ảnh banner đầu tiên để hiển thị trên trang chủ." />
          ) : (
            <div className="card p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="table">
                  <thead className="bg-surface-container-low/60">
                    <tr>
                      <th>Ảnh</th>
                      <th>Tiêu đề &amp; Liên kết</th>
                      <th>Thứ tự</th>
                      <th>Trạng thái</th>
                      <th className="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {banners.map((b) => (
                      <tr key={b.id}>
                        <td className="w-32">
                          {b.public_id ? (
                            <img src={getProductImageUrl(b.public_id, b.version)} alt={b.title} className="w-28 h-14 object-cover rounded border border-outline-variant" />
                          ) : (
                            <span className="text-body-sm text-on-surface-variant">Media #{b.media_id}</span>
                          )}
                        </td>
                        <td>
                          <div className="font-medium text-on-surface">{b.title}</div>
                          {b.target_url && <div className="text-body-sm text-on-surface-variant truncate max-w-xs">{b.target_url}</div>}
                        </td>
                        <td className="tabular-nums">{b.sort_order}</td>
                        <td>
                          <StatusBadge tone={b.status === 'ACTIVE' ? 'success' : 'neutral'}>
                            {b.status === 'ACTIVE' ? 'Đang hiển thị' : 'Đang ẩn'}
                          </StatusBadge>
                        </td>
                        <td className="text-right">
                          <button type="button" className="btn btn-outline h-8 px-3" disabled={busy} onClick={() => handleToggleBanner(b)}>
                            {b.status === 'ACTIVE' ? 'Ẩn' : 'Hiển thị'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-gutter-md border-t border-outline-variant">
                <AdminPagination page={bannerPage} total={bannerTotal} onPageChange={setBannerPage} loading={loading || busy} />
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {showCreateCollection && (
            <form className="card p-gutter-lg flex flex-col gap-gutter-md" onSubmit={handleCreateCollection}>
              <h2 className="font-title text-title-md m-0">Thêm bộ sưu tập mới</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5 font-label text-label-md">
                  <span>Tên bộ sưu tập *</span>
                  <input
                    className="input w-full"
                    required
                    minLength={2}
                    maxLength={150}
                    placeholder="VD: Góc làm việc tối giản"
                    value={collectionForm.name}
                    onChange={(e) => setCollectionForm({ ...collectionForm, name: e.target.value, slug: toSlug(e.target.value) })}
                  />
                </label>
                <label className="flex flex-col gap-1.5 font-label text-label-md">
                  <span>Đường dẫn (slug) *</span>
                  <input
                    className="input w-full font-mono"
                    required
                    pattern="[a-z0-9-]{2,180}"
                    value={collectionForm.slug}
                    onChange={(e) => setCollectionForm({ ...collectionForm, slug: e.target.value })}
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1.5 font-label text-label-md">
                <span>Mô tả</span>
                <textarea
                  className="input w-full"
                  rows={2}
                  value={collectionForm.description}
                  onChange={(e) => setCollectionForm({ ...collectionForm, description: e.target.value })}
                />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-outline" onClick={() => setShowCreateCollection(false)}>Hủy</button>
                <button type="submit" className="btn" disabled={busy}>{busy ? 'Đang tạo...' : 'Tạo bộ sưu tập'}</button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="card text-on-surface-variant">Đang tải danh sách bộ sưu tập...</div>
          ) : collections.length === 0 ? (
            <EmptyState icon="collections_bookmark" title="Chưa có bộ sưu tập nào" subtitle="Tạo bộ sưu tập để nhóm các sản phẩm nổi bật theo chủ đề." />
          ) : (
            <div className="card p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="table">
                  <thead className="bg-surface-container-low/60">
                    <tr>
                      <th>Tên bộ sưu tập</th>
                      <th>Slug</th>
                      <th>Trạng thái</th>
                      <th className="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {collections.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <div className="font-medium text-on-surface">{c.name}</div>
                          {c.description && <div className="text-body-sm text-on-surface-variant line-clamp-1 max-w-md">{c.description}</div>}
                        </td>
                        <td className="font-mono text-body-sm text-on-surface-variant">{c.slug}</td>
                        <td>
                          <StatusBadge tone={c.status === 'ACTIVE' ? 'success' : 'neutral'}>
                            {c.status === 'ACTIVE' ? 'Đang hiển thị' : 'Đang ẩn'}
                          </StatusBadge>
                        </td>
                        <td className="text-right">
                          <div className="inline-flex gap-2">
                            <button type="button" className="btn btn-outline h-8 px-3" onClick={() => openCollectionProducts(c)}>
                              Sản phẩm
                            </button>
                            <button type="button" className="btn btn-outline h-8 px-3" disabled={busy} onClick={() => handleToggleCollection(c)}>
                              {c.status === 'ACTIVE' ? 'Ẩn' : 'Hiển thị'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-gutter-md border-t border-outline-variant">
                <AdminPagination page={collectionPage} total={collectionTotal} onPageChange={setCollectionPage} loading={loading || busy} />
              </div>
            </div>
          )}
        </>
      )}

      {activeCollection && (
        <OrderDialog title={`Sản phẩm trong "${activeCollection.name}"`} onClose={() => setActiveCollection(null)}>
          <div className="flex flex-col gap-gutter-md">
            <div>
              <h3 className="font-label text-label-md text-on-surface-variant m-0 mb-2">Đang có trong bộ sưu tập ({collectionProducts.length})</h3>
              {collectionProducts.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant m-0">Chưa có sản phẩm nào.</p>
              ) : (
                <ul className="list-none p-0 m-0 flex flex-col gap-2 max-h-48 overflow-y-auto">
                  {collectionProducts.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 rounded border border-outline-variant px-3 py-2">
                      <span className="font-medium text-body-sm truncate">{p.name}</span>
                      <button type="button" className="btn btn-outline h-7 px-2.5 text-label-sm" disabled={modalBusy} onClick={() => removeProductFromCollection(p.id)}>
                        Gỡ
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-outline-variant pt-3 flex flex-col gap-2">
              <label className="font-label text-label-md text-on-surface-variant">Thêm sản phẩm</label>
              <input
                type="search"
                className="input w-full"
                placeholder="Tìm theo tên sản phẩm..."
                value={productQuery}
                onChange={(e) => searchProductsForCollection(e.target.value)}
              />
              <ul className="list-none p-0 m-0 flex flex-col gap-1.5 max-h-52 overflow-y-auto">
                {productResults.map((p) => {
                  const added = assignedIds.has(String(p.id));
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-2 rounded bg-surface-container-low px-3 py-2">
                      <span className="text-body-sm truncate">{p.name}</span>
                      <button
                        type="button"
                        className="btn h-7 px-2.5 text-label-sm"
                        disabled={modalBusy || added}
                        onClick={() => addProductToCollection(p.id)}
                      >
                        {added ? 'Đã thêm' : 'Thêm'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </OrderDialog>
      )}
    </section>
  );
}
