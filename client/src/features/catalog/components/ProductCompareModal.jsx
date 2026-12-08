import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, formatVnd } from '../../../services/api.js';
import { getRoomLabel } from '../../../services/labels.js';
import { resolveMediaUrl } from '../../../services/media.js';

function getProductImg(product) {
  const imgs = product?.images || [];
  const primary = imgs.find((i) => i.is_primary) || imgs[0];
  return (
    resolveMediaUrl(primary?.public_id, primary?.version) ||
    resolveMediaUrl(product?.primary_image_public_id, product?.primary_image_version) ||
    '/images/cat-sofa.jpg'
  );
}

function getPriceDisplay(variants = []) {
  if (!variants.length) return 'Liên hệ';
  const prices = variants.map((v) => Number(v.selling_price));
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatVnd(min) : `${formatVnd(min)} – ${formatVnd(max)}`;
}

/** Hộp thoại so sánh thông số và giá giữa sản phẩm hiện tại với các sản phẩm cùng danh mục. */
export function ProductCompareModal({ open, currentProduct, onClose }) {
  const [candidates, setCandidates] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [detailsById, setDetailsById] = useState({});
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open || !currentProduct?.id) return;
    let active = true;
    setLoadingList(true);
    setSelectedIds([]);
    setQuery('');

    (async () => {
      try {
        const catRes = await apiRequest('/categories');
        const categories = catRes.data || [];
        const currentCat = categories.find((c) => String(c.id) === String(currentProduct.category_id));
        // Mở rộng sang danh mục cha nếu có để tìm đủ sản phẩm đối chiếu cùng nhóm.
        const targetCategoryId = currentCat?.parent_id || currentProduct.category_id;

        const res = await apiRequest(`/products?categoryId=${encodeURIComponent(targetCategoryId)}&limit=100`);
        if (!active) return;
        const others = (res.data || []).filter((p) => String(p.id) !== String(currentProduct.id));
        // Ưu tiên sản phẩm cùng danh mục con lên đầu danh sách.
        others.sort((a, b) => {
          const aExact = String(a.category_id) === String(currentProduct.category_id) ? 0 : 1;
          const bExact = String(b.category_id) === String(currentProduct.category_id) ? 0 : 1;
          return aExact - bExact;
        });
        setCandidates(others);
      } catch {
        if (active) setCandidates([]);
      } finally {
        if (active) setLoadingList(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [open, currentProduct?.id, currentProduct?.category_id]);

  // Chỉ tải chi tiết (variants, chất liệu, kích thước) cho các sản phẩm được chọn mà chưa có trong cache.
  useEffect(() => {
    if (!open) return;
    const missingIds = selectedIds.filter((id) => !detailsById[id]);
    if (missingIds.length === 0) return;

    let active = true;
    Promise.all(
      missingIds.map((id) => apiRequest(`/products/${id}`).then((res) => res.data).catch(() => null))
    ).then((rows) => {
      if (!active) return;
      setDetailsById((prev) => {
        const next = { ...prev };
        for (const row of rows) {
          if (row?.id) next[String(row.id)] = row;
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [open, selectedIds, detailsById]);

  // Chỉ tải chi tiết (variants, chất liệu, kích thước) cho các sản phẩm được chọn mà chưa có trong cache.
  useEffect(() => {
    if (!open) return;
    function handleEsc(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  const filteredCandidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((c) => (c.name || '').toLowerCase().includes(q));
  }, [candidates, query]);

  if (!open || !currentProduct) return null;

  function toggleCandidate(id) {
    const key = String(id);
    setSelectedIds((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  }

  const comparedProducts = [
    currentProduct,
    ...selectedIds.map((id) => detailsById[id] || candidates.find((c) => String(c.id) === id)).filter(Boolean),
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="So sánh sản phẩm"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl max-h-[90vh] bg-surface-container-lowest border border-outline-variant rounded-lg shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-3 bg-surface-container-low/60">
          <div>
            <h2 className="font-headline text-headline-sm m-0">So sánh sản phẩm cùng danh mục</h2>
            <p className="font-body text-body-sm text-on-surface-variant m-0 mt-0.5">
              Chọn các sản phẩm cùng danh mục để đối chiếu cùng <strong>{currentProduct.name}</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low flex items-center justify-center cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </div>

        <div className="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-lg">
          {/* Product Picker (All Products) */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-label text-label-md text-on-surface">
                Sản phẩm cùng danh mục ({selectedIds.length} đã chọn / {candidates.length} sản phẩm)
              </span>
              <div className="relative w-full sm:w-72">
                <span
                  className="material-symbols-outlined text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 text-[18px]"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  className="input w-full pl-9 h-9"
                  placeholder="Tìm nhanh sản phẩm..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            </div>

            {loadingList ? (
              <p className="text-body-sm text-on-surface-variant m-0">Đang tải danh sách sản phẩm...</p>
            ) : filteredCandidates.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant m-0">Không tìm thấy sản phẩm phù hợp.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {filteredCandidates.map((c) => {
                  const selected = selectedIds.includes(String(c.id));
                  const sameCategory = String(c.category_id) === String(currentProduct.category_id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCandidate(c.id)}
                      className={`flex items-center justify-between gap-2.5 p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-primary bg-primary/10 text-on-surface'
                          : 'border-outline-variant bg-surface-container-lowest hover:border-primary/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={getProductImg(c)}
                          alt={c.name}
                          className="w-12 h-12 rounded object-cover border border-outline-variant shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-title text-label-lg truncate">{c.name}</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="font-body text-body-sm text-primary tabular-nums">
                              {c.min_price ? formatVnd(c.min_price) : 'Liên hệ'}
                            </span>
                            {sameCategory && (
                              <span className="px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant font-label text-[10px]">
                                Cùng danh mục
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`material-symbols-outlined text-[20px] shrink-0 ${
                          selected ? 'text-primary' : 'text-on-surface-variant'
                        }`}
                        aria-hidden="true"
                      >
                        {selected ? 'check_box' : 'check_box_outline_blank'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Comparison Table (only shown after user picks at least 1 product) */}
          {selectedIds.length === 0 ? (
            <div className="p-gutter-lg rounded-md border border-dashed border-outline-variant bg-surface-container-low/40 text-center">
              <p className="font-title text-title-md text-on-surface m-0">
                Chọn ít nhất 1 sản phẩm ở danh sách phía trên để bắt đầu so sánh
              </p>
              <p className="font-body text-body-sm text-on-surface-variant m-0 mt-1">
                Bạn có thể chọn nhiều sản phẩm cùng lúc để đối chiếu thông số và giá bán.
              </p>
            </div>
          ) : (
            <div className="border border-outline-variant rounded-md overflow-x-auto">
              <table className="table w-max min-w-full table-fixed">
                <thead>
                  <tr className="bg-surface-container-low/60 align-top">
                    <th className="w-40 min-w-[160px] p-3 text-left font-title text-title-md">Tiêu chí</th>
                    {comparedProducts.map((p, idx) => (
                      <th key={p.id} className="w-[220px] min-w-[220px] max-w-[220px] p-3 text-left">
                        <div className="flex flex-col gap-2">
                          <div className="relative w-full h-36 rounded overflow-hidden border border-outline-variant bg-surface-container-low">
                            <img src={getProductImg(p)} alt={p.name} className="w-full h-full object-cover" />
                            {idx === 0 ? (
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-primary text-on-primary font-label text-label-sm">
                                Đang xem
                              </span>
                            ) : (
                              <button
                                type="button"
                                title="Bỏ sản phẩm này"
                                onClick={() => toggleCandidate(p.id)}
                                className="absolute top-2 right-2 w-6 h-6 rounded-full bg-on-surface/75 text-surface-container-lowest flex items-center justify-center hover:bg-error cursor-pointer"
                              >
                                ×
                              </button>
                            )}
                          </div>
                          <Link
                            to={`/products/${p.slug || p.id}`}
                            onClick={onClose}
                            className="font-title text-title-md text-on-surface hover:text-primary line-clamp-2 min-h-[44px]"
                          >
                            {p.name}
                          </Link>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-medium text-on-surface-variant">Giá bán</td>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="font-title text-title-md text-primary font-semibold tabular-nums">
                        {p.variants ? getPriceDisplay(p.variants) : p.min_price ? formatVnd(p.min_price) : 'Liên hệ'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="font-medium text-on-surface-variant">Không gian</td>
                    {comparedProducts.map((p) => (
                      <td key={p.id}>
                        <span className="badge badge-accent">{getRoomLabel(p.room_type)}</span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="font-medium text-on-surface-variant">Kích thước (D×R×C)</td>
                    {comparedProducts.map((p) => {
                      const dims = [
                        ...new Set((p.variants || []).map((v) => `${v.length_cm} × ${v.width_cm} × ${v.height_cm} cm`)),
                      ];
                      return (
                        <td key={p.id} className="tabular-nums text-body-sm">
                          {dims.length ? dims.join(' / ') : 'Đang tải...'}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="font-medium text-on-surface-variant">Chất liệu</td>
                    {comparedProducts.map((p) => {
                      const mats = [...new Set((p.variants || []).map((v) => v.material_name).filter(Boolean))];
                      return <td key={p.id}>{mats.length ? mats.join(', ') : '—'}</td>;
                    })}
                  </tr>
                  <tr>
                    <td className="font-medium text-on-surface-variant">Màu sắc</td>
                    {comparedProducts.map((p) => {
                      const colors = [];
                      const seen = new Set();
                      for (const v of p.variants || []) {
                        if (v.color_name && !seen.has(v.color_name)) {
                          seen.add(v.color_name);
                          colors.push({ name: v.color_name, hex: v.hex_code });
                        }
                      }
                      return (
                        <td key={p.id}>
                          {colors.length ? (
                            <div className="flex flex-wrap gap-2">
                              {colors.map((c) => (
                                <span key={c.name} className="inline-flex items-center gap-1 text-body-sm">
                                  {c.hex && (
                                    <span
                                      className="w-3 h-3 rounded-full border border-outline-variant inline-block"
                                      style={{ backgroundColor: c.hex }}
                                    />
                                  )}
                                  <span>{c.name}</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="font-medium text-on-surface-variant">Phiên bản (SKU)</td>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="tabular-nums">
                        {p.variants ? `${p.variants.length} phiên bản` : '—'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="font-medium text-on-surface-variant">Lắp đặt</td>
                    {comparedProducts.map((p) => (
                      <td key={p.id}>{p.assembly_required ? 'Lắp đặt tại nhà' : 'Nguyên khối'}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="font-medium text-on-surface-variant">Bảo hành</td>
                    {comparedProducts.map((p) => (
                      <td key={p.id} className="tabular-nums">
                        {p.warranty_months || 12} tháng
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
