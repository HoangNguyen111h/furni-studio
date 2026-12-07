import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useNotification } from '../../../../app/NotificationContext.jsx';
import { apiRequest, formatVnd } from '../../../../services/api.js';
import { getProductStatusLabel } from '../../../../services/labels.js';
import { resolveMediaUrl } from '../../../../services/media.js';
import { AdminPageHeader } from '../../components/AdminUi.jsx';
import { createStockDocument, postStockDocument } from '../../inventory/admin-inventory.api.js';
import { createAttribute, createCategory, fetchProductMeta } from '../admin-product.api.js';
import { CreatableCombobox } from '../components/CreatableCombobox.jsx';
import { ImageUrlAdder } from '../components/ImageUrlAdder.jsx';
import { ProductForm } from '../components/ProductForm.jsx';
import { ProductVariantForm } from '../components/ProductVariantForm.jsx';
import { toSlug, validateProductForm } from '../product.schema.js';

function toImgUrl(img) {
  return resolveMediaUrl(img?.public_id, img?.version);
}

function buildInitialProductDraft(prod) {
  return {
    categoryId: prod.category_id ? String(prod.category_id) : '',
    ...(prod.brand_id ? { brandId: String(prod.brand_id) } : {}),
    name: (prod.name || '').trim(),
    slug: (prod.slug || '').trim(),
    description: (prod.description || '').trim(),
    roomType: prod.room_type || 'LIVING_ROOM',
    warrantyMonths: Number(prod.warranty_months) || 12,
    assemblyRequired: Boolean(prod.assembly_required),
    styleIds: Array.isArray(prod.styleIds) ? prod.styleIds.map(String) : [],
  };
}

export function ProductEditPage() {
  const { id } = useParams();
  const notify = useNotification();
  const [product, setProduct] = useState(null);
  const [variants, setVariants] = useState([]);
  const [images, setImages] = useState([]);
  const [meta, setMeta] = useState({ categories: [], brands: [], styles: [], colors: [], materials: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [formKey, setFormKey] = useState(0);

  // Staged changes (only persisted when clicking "Lưu thay đổi")
  const [draftProductInfo, setDraftProductInfo] = useState(null);
  const [draftStatus, setDraftStatus] = useState('');
  const [draftVariants, setDraftVariants] = useState({});
  const [pendingNewVariants, setPendingNewVariants] = useState([]);
  const [pendingNewImages, setPendingNewImages] = useState([]);
  const [pendingDeleteImageIds, setPendingDeleteImageIds] = useState([]);
  const [pendingPrimaryImage, setPendingPrimaryImage] = useState(null); // { type: 'existing' | 'pending', key }

  const [editingVariantId, setEditingVariantId] = useState(null);
  const [editVariantForm, setEditVariantForm] = useState({
    sku: '',
    colorId: '',
    colorText: '',
    materialId: '',
    materialText: '',
    lengthCm: '',
    widthCm: '',
    heightCm: '',
    sellingPrice: '',
    onHand: '',
  });

  const clearPendingImages = useCallback((list) => {
    list.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
  }, []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setLoadError('');
    try {
      const [prodRes, metaRes] = await Promise.all([apiRequest(`/admin/products/${id}`), fetchProductMeta()]);
      const prod = prodRes.data;
      setProduct(prod);
      setVariants(prod?.variants || []);
      setImages(prod?.images || []);
      setMeta(metaRes);

      setDraftProductInfo(buildInitialProductDraft(prod));
      setDraftStatus(prod.status);
      setDraftVariants({});
      setPendingNewVariants([]);
      setPendingDeleteImageIds([]);
      setPendingNewImages((prev) => {
        clearPendingImages(prev);
        return [];
      });
      setPendingPrimaryImage(null);
      setEditingVariantId(null);
      setFormKey((k) => k + 1);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id, clearPendingImages]);

  useEffect(() => {
    load();
  }, [load]);

  const initialProductJson = useMemo(() => (product ? JSON.stringify(buildInitialProductDraft(product)) : ''), [product]);
  const infoChanged = Boolean(product && draftProductInfo && JSON.stringify(draftProductInfo) !== initialProductJson);
  const statusChanged = Boolean(product && draftStatus && draftStatus !== product.status);
  const variantEditCount = Object.keys(draftVariants).length;
  const hasUnsavedChanges =
    infoChanged ||
    statusChanged ||
    variantEditCount > 0 ||
    pendingNewVariants.length > 0 ||
    pendingNewImages.length > 0 ||
    pendingDeleteImageIds.length > 0 ||
    Boolean(pendingPrimaryImage);

  const handleProductFormChange = useCallback((nextDraft) => {
    setDraftProductInfo(nextDraft);
  }, []);

  function handleStageAddVariant(variantBody) {
    setPendingNewVariants((prev) => [
      ...prev,
      { ...variantBody, tempId: `new-var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
    ]);
    notify.info(`Đã thêm tạm biến thể ${variantBody.sku}. Nhấn "Lưu thay đổi" để lưu.`);
  }

  async function resolveEditAttribute(type, currentId, text, options, createBodyFn) {
    if (currentId) return String(currentId);
    const trimmed = (text || '').trim();
    if (!trimmed) return '';
    const match = options.find((o) => o.name.toLowerCase() === trimmed.toLowerCase());
    if (match) return String(match.id);
    const res = await createAttribute(type, createBodyFn(trimmed));
    const raw = res?.data;
    if (raw?.id) {
      const created = { id: String(raw.id), name: raw.name || trimmed, ...(type === 'colors' ? { hex_code: raw.hex_code || '#8C8F8A' } : {}) };
      setMeta((prev) => ({
        ...prev,
        [type]: prev[type]?.some((x) => String(x.id) === String(created.id)) ? prev[type] : [...(prev[type] || []), created],
      }));
      return String(created.id);
    }
    return '';
  }

  async function handleApplyVariantEdit(v) {
    const newSku = editVariantForm.sku.trim();
    const newPrice = Number(editVariantForm.sellingPrice);
    const lengthCm = Number(editVariantForm.lengthCm);
    const widthCm = Number(editVariantForm.widthCm);
    const heightCm = Number(editVariantForm.heightCm);
    const targetOnHand = Number.parseInt(editVariantForm.onHand, 10);

    if (!newSku) {
      notify.warning('Mã SKU không được để trống');
      return;
    }
    if (Number.isNaN(newPrice) || newPrice < 0) {
      notify.warning('Giá bán không hợp lệ');
      return;
    }
    if (!(lengthCm > 0 && widthCm > 0 && heightCm > 0)) {
      notify.warning('Kích thước dài, rộng, cao phải > 0');
      return;
    }
    if (Number.isNaN(targetOnHand) || targetOnHand < Number(v.reserved || 0)) {
      notify.warning(`Số lượng tồn phải >= số đang giữ chỗ (${v.reserved || 0})`);
      return;
    }

    try {
      const resolvedColorId = await resolveEditAttribute(
        'colors',
        editVariantForm.colorId,
        editVariantForm.colorText,
        meta.colors,
        (name) => ({ name, hexCode: '#8C8F8A' })
      );
      const resolvedMaterialId = await resolveEditAttribute(
        'materials',
        editVariantForm.materialId,
        editVariantForm.materialText,
        meta.materials,
        (name) => ({ name })
      );
      if (!resolvedColorId) {
        notify.warning('Vui lòng chọn hoặc nhập màu sắc');
        return;
      }
      if (!resolvedMaterialId) {
        notify.warning('Vui lòng chọn hoặc nhập chất liệu');
        return;
      }

      const colorObj = meta.colors.find((c) => String(c.id) === String(resolvedColorId));
      const materialObj = meta.materials.find((m) => String(m.id) === String(resolvedMaterialId));

      setDraftVariants((prev) => ({
        ...prev,
        [v.id]: {
          ...(prev[v.id] || {}),
          sku: newSku,
          colorId: resolvedColorId,
          colorName: colorObj?.name || editVariantForm.colorText.trim() || v.color_name,
          hexCode: colorObj?.hex_code || v.hex_code,
          materialId: resolvedMaterialId,
          materialName: materialObj?.name || editVariantForm.materialText.trim() || v.material_name,
          lengthCm,
          widthCm,
          heightCm,
          sellingPrice: newPrice,
          onHand: targetOnHand,
        },
      }));
      setEditingVariantId(null);
    } catch (err) {
      notify.error(err.message);
    }
  }

  function handleToggleVariantStatus(v) {
    const currentStatus = draftVariants[v.id]?.status ?? v.status;
    const nextStatus = currentStatus === 'ACTIVE' ? 'HIDDEN' : 'ACTIVE';
    setDraftVariants((prev) => ({
      ...prev,
      [v.id]: {
        ...(prev[v.id] || {}),
        status: nextStatus,
      },
    }));
  }

  function handleStageImages(variantId, e) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    const currentVisibleCount =
      images.filter((img) => !pendingDeleteImageIds.includes(img.id)).length + pendingNewImages.length;

    const staged = files.map((file, idx) => ({
      tempId: `img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      variantId: variantId ? String(variantId) : null,
      isPrimary: currentVisibleCount === 0 && idx === 0,
    }));

    setPendingNewImages((prev) => [...prev, ...staged]);
  }

  function handleStageImageUrl(variantId, imageUrl) {
    const currentVisibleCount =
      images.filter((img) => !pendingDeleteImageIds.includes(img.id)).length + pendingNewImages.length;

    setPendingNewImages((prev) => [
      ...prev,
      {
        tempId: `img-url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        imageUrl,
        previewUrl: imageUrl,
        variantId: variantId ? String(variantId) : null,
        isPrimary: currentVisibleCount === 0,
      },
    ]);
  }

  function handleStageDeleteExistingImage(imgId) {
    setPendingDeleteImageIds((prev) => (prev.includes(imgId) ? prev : [...prev, imgId]));
    setPendingPrimaryImage((prev) =>
      prev?.type === 'existing' && String(prev.key) === String(imgId) ? null : prev
    );
  }

  function handleRemovePendingImage(tempId) {
    setPendingNewImages((prev) => {
      const target = prev.find((i) => i.tempId === tempId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.tempId !== tempId);
    });
    setPendingPrimaryImage((prev) =>
      prev?.type === 'pending' && prev.key === tempId ? null : prev
    );
  }

  function isImagePrimary(type, key, fallbackFlag = false) {
    if (pendingPrimaryImage) {
      return pendingPrimaryImage.type === type && String(pendingPrimaryImage.key) === String(key);
    }
    return Boolean(fallbackFlag);
  }

  function handleDiscardChanges() {
    if (!product) return;
    setDraftProductInfo(buildInitialProductDraft(product));
    setDraftStatus(product.status);
    setDraftVariants({});
    setPendingNewVariants([]);
    setPendingDeleteImageIds([]);
    setPendingPrimaryImage(null);
    setPendingNewImages((prev) => {
      clearPendingImages(prev);
      return [];
    });
    setEditingVariantId(null);
    setFormKey((k) => k + 1);
    notify.info('Đã hủy các thay đổi chưa lưu');
  }

  async function handleSaveAll() {
    if (!product || !hasUnsavedChanges) return;

    if (infoChanged && draftProductInfo) {
      const err = validateProductForm(draftProductInfo);
      if (err) {
        notify.error(err);
        return;
      }
    }

    setSaving(true);
    try {
      // 1. Update product info
      if (infoChanged && draftProductInfo) {
        await apiRequest(`/admin/products/${id}`, { method: 'PATCH', body: draftProductInfo });
      }

      // 2. Create newly staged variants (+ initial stock)
      for (const nv of pendingNewVariants) {
        const { tempId, initialStock, ...variantBody } = nv;
        const res = await apiRequest(`/admin/products/${id}/variants`, { method: 'POST', body: variantBody });
        const skuCode = res?.data?.sku || variantBody.sku;
        if (initialStock > 0 && res?.data?.id) {
          const doc = await createStockDocument({
            code: `IMP-VAR-${Date.now()}`,
            type: 'IMPORT',
            note: `Nhập tồn ban đầu cho SKU ${skuCode}`,
            items: [
              {
                variantId: res.data.id,
                quantityDelta: initialStock,
                unitCost: Math.round(Number(variantBody.sellingPrice) * 0.6),
              },
            ],
          });
          await postStockDocument(doc.data.id);
        }
      }

      // 3. Apply staged edits on existing variants
      for (const v of variants) {
        const patch = draftVariants[v.id];
        if (!patch) continue;

        const varBody = {};
        if (patch.sku !== undefined && patch.sku !== v.sku) {
          varBody.sku = patch.sku;
        }
        if (patch.colorId !== undefined && String(patch.colorId) !== String(v.color_id)) {
          varBody.colorId = String(patch.colorId);
        }
        if (patch.materialId !== undefined && String(patch.materialId) !== String(v.material_id)) {
          varBody.materialId = String(patch.materialId);
        }
        if (patch.lengthCm !== undefined && Number(patch.lengthCm) !== Number(v.length_cm)) {
          varBody.lengthCm = Number(patch.lengthCm);
        }
        if (patch.widthCm !== undefined && Number(patch.widthCm) !== Number(v.width_cm)) {
          varBody.widthCm = Number(patch.widthCm);
        }
        if (patch.heightCm !== undefined && Number(patch.heightCm) !== Number(v.height_cm)) {
          varBody.heightCm = Number(patch.heightCm);
        }
        if (patch.sellingPrice !== undefined && Number(patch.sellingPrice) !== Number(v.selling_price)) {
          varBody.sellingPrice = Number(patch.sellingPrice);
        }
        if (patch.status !== undefined && patch.status !== v.status) {
          varBody.status = patch.status;
        }
        if (Object.keys(varBody).length > 0) {
          await apiRequest(`/admin/variants/${v.id}`, { method: 'PATCH', body: varBody });
        }

        if (patch.onHand !== undefined) {
          const delta = Number(patch.onHand) - Number(v.on_hand || 0);
          if (delta !== 0) {
            const doc = await createStockDocument({
              code: `ADJ-${v.id}-${Date.now()}`,
              type: 'ADJUST',
              note: `Cập nhật số lượng tồn SKU ${v.sku} từ trang sửa sản phẩm`,
              items: [{ variantId: String(v.id), quantityDelta: delta, unitCost: 0 }],
            });
            await postStockDocument(doc.data.id);
          }
        }
      }

      // 4. Delete staged images
      for (const imgId of pendingDeleteImageIds) {
        await apiRequest(`/admin/images/${imgId}`, { method: 'DELETE' });
      }

      // 5. Upload staged images (file upload or external URL)
      for (const img of pendingNewImages) {
        const isPrimary = pendingPrimaryImage
          ? pendingPrimaryImage.type === 'pending' && pendingPrimaryImage.key === img.tempId
          : Boolean(img.isPrimary);
        if (img.imageUrl) {
          await apiRequest(`/admin/products/${id}/images`, {
            method: 'POST',
            body: {
              imageUrl: img.imageUrl,
              ...(img.variantId ? { variantId: img.variantId } : {}),
              isPrimary,
            },
          });
        } else {
          const fd = new FormData();
          fd.append('image', img.file);
          if (img.variantId) fd.append('variantId', img.variantId);
          fd.append('isPrimary', String(isPrimary));
          await apiRequest(`/admin/products/${id}/images`, { method: 'POST', body: fd });
        }
      }

      // 5b. Set existing image as primary if selected
      if (pendingPrimaryImage?.type === 'existing') {
        await apiRequest(`/admin/images/${pendingPrimaryImage.key}/primary`, { method: 'PATCH' });
      }

      // 6. Update product status (last, so newly added variants satisfy publish guard)
      if (statusChanged) {
        await apiRequest(`/admin/products/${id}`, { method: 'PATCH', body: { status: draftStatus } });
      }

      await load({ silent: true });
      notify.success('Đã lưu toàn bộ thay đổi sản phẩm');
    } catch (err) {
      notify.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="card text-on-surface-variant">Đang tải thông tin sản phẩm...</div>;
  if (loadError) return <div className="card error-text">{loadError}</div>;
  if (!product) return null;

  const visibleExistingShared = images.filter(
    (img) => !img.variant_id && !pendingDeleteImageIds.includes(img.id)
  );
  const pendingSharedImages = pendingNewImages.filter((img) => !img.variantId);

  return (
    <section className="flex flex-col gap-gutter-lg pb-24">
      <AdminPageHeader
        eyebrow={`Sản phẩm #${product.id}`}
        title={product.name}
        subtitle={`Đường dẫn: ${product.slug} · Trạng thái: ${getProductStatusLabel(draftStatus)}`}
        actions={
          <>
            <Link to="/admin/products" className="btn btn-outline">
              ← Danh sách
            </Link>
            {draftStatus !== 'ACTIVE' ? (
              <button
                type="button"
                className="btn btn-outline"
                disabled={saving}
                onClick={() => setDraftStatus('ACTIVE')}
              >
                Công bố bán
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-outline"
                disabled={saving}
                onClick={() => setDraftStatus('HIDDEN')}
              >
                Ẩn sản phẩm
              </button>
            )}
            <button
              type="button"
              className="btn"
              disabled={saving || !hasUnsavedChanges}
              onClick={handleSaveAll}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>
              <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
            </button>
          </>
        }
      />

      <ProductForm
        key={formKey}
        initial={product}
        meta={meta}
        busy={saving}
        hideSubmit
        onChange={handleProductFormChange}
        onSubmit={() => {}}
        onCreateCategory={async (name) => {
          try {
            const res = await createCategory({ name, slug: toSlug(name) });
            if (res?.data?.id) {
              const created = { id: String(res.data.id), name, slug: toSlug(name) };
              setMeta((prev) => ({
                ...prev,
                categories: prev.categories.some((c) => String(c.id) === created.id) ? prev.categories : [...prev.categories, created],
              }));
              notify.success(`Đã thêm danh mục: ${name}`);
              return created;
            }
          } catch (err) {
            notify.error(err.message);
          }
          return null;
        }}
        onCreateBrand={async (name) => {
          try {
            const res = await createAttribute('brands', { name });
            if (res?.data?.id) {
              const created = { id: String(res.data.id), name };
              setMeta((prev) => ({
                ...prev,
                brands: prev.brands.some((b) => String(b.id) === created.id) ? prev.brands : [...prev.brands, created],
              }));
              notify.success(`Đã thêm thương hiệu: ${name}`);
              return created;
            }
          } catch (err) {
            notify.error(err.message);
          }
          return null;
        }}
        onCreateStyle={async (name) => {
          try {
            const res = await createAttribute('styles', { name });
            if (res?.data?.id) {
              const created = { id: String(res.data.id), name };
              setMeta((prev) => ({
                ...prev,
                styles: prev.styles.some((s) => String(s.id) === created.id) ? prev.styles : [...prev.styles, created],
              }));
              notify.success(`Đã thêm phong cách: ${name}`);
              return created;
            }
          } catch (err) {
            notify.error(err.message);
          }
          return null;
        }}
      />

      {/* Pending New Variants */}
      {pendingNewVariants.length > 0 && (
        <div className="card border-primary/40 bg-primary/5 flex flex-col gap-3">
          <h3 className="font-title text-title-md m-0 text-primary">
            Biến thể SKU mới chờ lưu ({pendingNewVariants.length})
          </h3>
          <div className="divide-y divide-outline-variant">
            {pendingNewVariants.map((nv) => (
              <div key={nv.tempId} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-title font-semibold text-on-surface tabular-nums">{nv.sku}</span>
                  <span className="ml-3 text-body-sm text-on-surface-variant">
                    Giá: {formatVnd(nv.sellingPrice)} · Tồn đầu: {nv.initialStock}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-outline text-error h-8 px-3"
                  disabled={saving}
                  onClick={() => setPendingNewVariants((prev) => prev.filter((x) => x.tempId !== nv.tempId))}
                >
                  Gỡ bỏ
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Existing SKU Variant Cards */}
      <div className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-headline text-headline-sm m-0">Danh sách biến thể SKU ({variants.length})</h3>
        </div>

        {variants.length === 0 ? (
          <div className="card muted">Chưa có biến thể SKU nào. Hãy thêm ít nhất 1 biến thể ở biểu mẫu phía dưới.</div>
        ) : (
          <div className="flex flex-col gap-gutter-md">
            {variants.map((v) => {
              const isEditing = editingVariantId === v.id;
              const stagedPatch = draftVariants[v.id] || {};
              const displaySku = stagedPatch.sku ?? v.sku;
              const displayColorId = stagedPatch.colorId ?? v.color_id;
              const displayColorName = stagedPatch.colorName ?? v.color_name;
              const displayHexCode = stagedPatch.hexCode ?? v.hex_code;
              const displayMaterialId = stagedPatch.materialId ?? v.material_id;
              const displayMaterialName = stagedPatch.materialName ?? v.material_name;
              const displayLength = stagedPatch.lengthCm ?? v.length_cm;
              const displayWidth = stagedPatch.widthCm ?? v.width_cm;
              const displayHeight = stagedPatch.heightCm ?? v.height_cm;
              const displayPrice = stagedPatch.sellingPrice ?? v.selling_price;
              const displayOnHand = stagedPatch.onHand ?? (v.on_hand ?? v.available_qty);
              const displayStatus = stagedPatch.status ?? v.status;

              const existingSkuImgs = images.filter(
                (img) => String(img.variant_id) === String(v.id) && !pendingDeleteImageIds.includes(img.id)
              );
              const pendingSkuImgs = pendingNewImages.filter((img) => String(img.variantId) === String(v.id));

              return (
                <article
                  key={v.id}
                  className={`card p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md ${
                    draftVariants[v.id] ? 'border-primary/50' : ''
                  }`}
                >
                  {/* Top Info + Actions */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-title text-title-md text-on-surface tabular-nums font-semibold">
                          {displaySku}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                            displayStatus === 'ACTIVE'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-surface-container-high text-on-surface-variant'
                          }`}
                        >
                          {displayStatus === 'ACTIVE' ? 'Đang bán' : 'Đang ẩn'}
                        </span>
                        {draftVariants[v.id] && (
                          <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                            Chưa lưu
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-md text-on-surface-variant">
                        <span className="inline-flex items-center gap-1.5">
                          {displayHexCode && (
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-outline-variant inline-block"
                              style={{ backgroundColor: displayHexCode }}
                            />
                          )}
                          <span>{displayColorName} · {displayMaterialName}</span>
                        </span>
                        <span className="tabular-nums">
                          Kích thước: {displayLength} × {displayWidth} × {displayHeight} cm
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-md shrink-0">
                      <div className="flex items-center gap-gutter-lg">
                        <div className="flex flex-col">
                          <span className="text-label-sm text-on-surface-variant">Giá bán</span>
                          <span className="font-title text-title-md text-primary tabular-nums font-semibold">
                            {formatVnd(displayPrice)}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-label-sm text-on-surface-variant">Tồn / Khả dụng</span>
                          <span className="font-title text-title-md text-on-surface tabular-nums">
                            {displayOnHand} / <strong>{Math.max(0, Number(displayOnHand) - Number(v.reserved || 0))}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!isEditing && (
                          <button
                            type="button"
                            className="btn btn-outline"
                            onClick={() => {
                              setEditingVariantId(v.id);
                              setEditVariantForm({
                                sku: displaySku,
                                colorId: String(displayColorId || ''),
                                colorText: displayColorName || '',
                                materialId: String(displayMaterialId || ''),
                                materialText: displayMaterialName || '',
                                lengthCm: String(displayLength),
                                widthCm: String(displayWidth),
                                heightCm: String(displayHeight),
                                sellingPrice: String(displayPrice),
                                onHand: String(displayOnHand),
                              });
                            }}
                          >
                            Sửa SKU
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-outline"
                          disabled={saving}
                          onClick={() => handleToggleVariantStatus(v)}
                        >
                          {displayStatus === 'ACTIVE' ? 'Ẩn SKU' : 'Bật SKU'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Inline Edit Row */}
                  {isEditing && (
                    <div className="p-gutter-md rounded-md bg-surface-container-low border border-outline-variant grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-end">
                      <label className="flex flex-col gap-1 text-body-sm font-medium">
                        <span>Mã SKU</span>
                        <input
                          className="input w-full tabular-nums"
                          value={editVariantForm.sku}
                          onChange={(e) => setEditVariantForm({ ...editVariantForm, sku: e.target.value })}
                        />
                      </label>

                      <div className="flex flex-col gap-1 text-body-sm font-medium">
                        <CreatableCombobox
                          label="Màu sắc"
                          placeholder="Nhập hoặc chọn màu sắc..."
                          options={meta.colors}
                          valueId={editVariantForm.colorId}
                          onTextChange={(val) => setEditVariantForm((prev) => ({ ...prev, colorText: val }))}
                          onSelect={(opt) =>
                            setEditVariantForm((prev) => ({
                              ...prev,
                              colorId: opt?.id ? String(opt.id) : '',
                              colorText: opt?.name || prev.colorText,
                            }))
                          }
                          onCreateNew={async (name) => {
                            const res = await createAttribute('colors', { name, hexCode: '#8C8F8A' });
                            const raw = res?.data;
                            const created = raw?.id
                              ? { id: String(raw.id), name: raw.name || name, hex_code: raw.hex_code || '#8C8F8A' }
                              : null;
                            if (created) {
                              setMeta((prev) => ({ ...prev, colors: [...prev.colors, created] }));
                            }
                            return created;
                          }}
                        />
                      </div>

                      <div className="flex flex-col gap-1 text-body-sm font-medium">
                        <CreatableCombobox
                          label="Chất liệu"
                          placeholder="Nhập hoặc chọn chất liệu..."
                          options={meta.materials}
                          valueId={editVariantForm.materialId}
                          onTextChange={(val) => setEditVariantForm((prev) => ({ ...prev, materialText: val }))}
                          onSelect={(opt) =>
                            setEditVariantForm((prev) => ({
                              ...prev,
                              materialId: opt?.id ? String(opt.id) : '',
                              materialText: opt?.name || prev.materialText,
                            }))
                          }
                          onCreateNew={async (name) => {
                            const res = await createAttribute('materials', { name });
                            const raw = res?.data;
                            const created = raw?.id ? { id: String(raw.id), name: raw.name || name } : null;
                            if (created) {
                              setMeta((prev) => ({ ...prev, materials: [...prev.materials, created] }));
                            }
                            return created;
                          }}
                        />
                      </div>

                      <label className="flex flex-col gap-1 text-body-sm font-medium">
                        <span>Giá bán (VNĐ)</span>
                        <input
                          className="input w-full tabular-nums"
                          type="number"
                          min="0"
                          value={editVariantForm.sellingPrice}
                          onChange={(e) => setEditVariantForm({ ...editVariantForm, sellingPrice: e.target.value })}
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-body-sm font-medium">
                        <span>Dài (cm)</span>
                        <input
                          className="input w-full tabular-nums"
                          type="number"
                          min="1"
                          value={editVariantForm.lengthCm}
                          onChange={(e) => setEditVariantForm({ ...editVariantForm, lengthCm: e.target.value })}
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-body-sm font-medium">
                        <span>Rộng (cm)</span>
                        <input
                          className="input w-full tabular-nums"
                          type="number"
                          min="1"
                          value={editVariantForm.widthCm}
                          onChange={(e) => setEditVariantForm({ ...editVariantForm, widthCm: e.target.value })}
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-body-sm font-medium">
                        <span>Cao (cm)</span>
                        <input
                          className="input w-full tabular-nums"
                          type="number"
                          min="1"
                          value={editVariantForm.heightCm}
                          onChange={(e) => setEditVariantForm({ ...editVariantForm, heightCm: e.target.value })}
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-body-sm font-medium">
                        <span>Số lượng tồn thực tế</span>
                        <input
                          className="input w-full tabular-nums"
                          type="number"
                          min={Number(v.reserved || 0)}
                          value={editVariantForm.onHand}
                          onChange={(e) => setEditVariantForm({ ...editVariantForm, onHand: e.target.value })}
                        />
                      </label>

                      <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn"
                          disabled={saving}
                          onClick={() => handleApplyVariantEdit(v)}
                        >
                          Áp dụng
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => setEditingVariantId(null)}
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Per-SKU Images */}
                  <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-label text-label-md text-on-surface-variant">
                        Ảnh riêng của SKU {v.sku} ({existingSkuImgs.length + pendingSkuImgs.length})
                      </span>
                      <label className="btn btn-outline h-9 px-3 text-label-md cursor-pointer">
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add_photo_alternate</span>
                        <span>Tải ảnh từ máy</span>
                        <input
                          type="file"
                          className="hidden"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          disabled={saving}
                          onChange={(e) => handleStageImages(v.id, e)}
                        />
                      </label>
                    </div>

                    <ImageUrlAdder
                      disabled={saving}
                      onAdd={(url) => handleStageImageUrl(v.id, url)}
                    />

                    {(existingSkuImgs.length > 0 || pendingSkuImgs.length > 0) && (
                      <div className="flex flex-wrap gap-3">
                        {existingSkuImgs.map((img) => {
                          const src = toImgUrl(img);
                          const isPrimary = isImagePrimary('existing', img.id, img.is_primary);
                          return (
                            <div
                              key={img.id}
                              className={`relative group w-24 h-24 rounded-md overflow-hidden bg-surface-container-low shrink-0 flex flex-col ${
                                isPrimary ? 'border-2 border-primary ring-1 ring-primary' : 'border border-outline-variant'
                              }`}
                            >
                              {src ? (
                                <img src={src} alt={v.sku} className="w-full h-16 object-cover" />
                              ) : (
                                <div className="w-full h-16 flex items-center justify-center text-[11px] p-1 text-center text-on-surface-variant">
                                  {img.public_id}
                                </div>
                              )}
                              <div className="h-8 px-1.5 bg-surface-container-lowest border-t border-outline-variant flex items-center justify-between text-[11px]">
                                <button
                                  type="button"
                                  disabled={saving || isPrimary}
                                  onClick={() => setPendingPrimaryImage({ type: 'existing', key: img.id })}
                                  className={`cursor-pointer truncate ${isPrimary ? 'text-primary font-semibold' : 'text-on-surface-variant hover:text-primary'}`}
                                >
                                  {isPrimary ? '★ Ảnh chính' : 'Đặt chính'}
                                </button>
                              </div>
                              <button
                                type="button"
                                title="Xóa ảnh này"
                                disabled={saving}
                                onClick={() => handleStageDeleteExistingImage(img.id)}
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-on-surface/75 text-surface-container-lowest flex items-center justify-center text-xs hover:bg-error cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          );
                        })}

                        {pendingSkuImgs.map((img) => {
                          const isPrimary = isImagePrimary('pending', img.tempId, img.isPrimary);
                          return (
                            <div
                              key={img.tempId}
                              className={`relative group w-24 h-24 rounded-md overflow-hidden bg-surface-container-low shrink-0 flex flex-col ${
                                isPrimary ? 'border-2 border-primary ring-1 ring-primary' : 'border border-primary/50'
                              }`}
                            >
                              <img src={img.previewUrl} alt="Ảnh mới" className="w-full h-16 object-cover" />
                              <div className="h-8 px-1.5 bg-surface-container-lowest border-t border-outline-variant flex items-center justify-between text-[11px]">
                                <button
                                  type="button"
                                  disabled={saving || isPrimary}
                                  onClick={() => setPendingPrimaryImage({ type: 'pending', key: img.tempId })}
                                  className={`cursor-pointer truncate ${isPrimary ? 'text-primary font-semibold' : 'text-on-surface-variant hover:text-primary'}`}
                                >
                                  {isPrimary ? '★ Ảnh chính' : 'Đặt chính'}
                                </button>
                              </div>
                              <button
                                type="button"
                                title="Bỏ ảnh này"
                                disabled={saving}
                                onClick={() => handleRemovePendingImage(img.tempId)}
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-on-surface/75 text-surface-container-lowest flex items-center justify-center text-xs hover:bg-error cursor-pointer"
                              >
                              ×
                            </button>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ProductVariantForm
        meta={meta}
        productName={draftProductInfo?.name || product.name}
        variantCount={variants.length + pendingNewVariants.length}
        busy={saving}
        onAddVariant={handleStageAddVariant}
        onMetaUpdated={(type, item) =>
          setMeta((prev) => ({
            ...prev,
            [type]: prev[type]?.some((x) => String(x.id) === String(item.id)) ? prev[type] : [...(prev[type] || []), item],
          }))
        }
      />

      {/* Shared Product Images (without ProductImageUploader) */}
      <div className="card flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-title text-title-md m-0">
            Ảnh chung sản phẩm ({visibleExistingShared.length + pendingSharedImages.length})
          </h3>
          <label className="btn btn-outline h-9 px-3 text-label-md cursor-pointer">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add_photo_alternate</span>
            <span>Tải ảnh từ máy</span>
            <input
              type="file"
              className="hidden"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={saving}
              onChange={(e) => handleStageImages(null, e)}
            />
          </label>
        </div>

        <ImageUrlAdder
          disabled={saving}
          onAdd={(url) => handleStageImageUrl(null, url)}
        />

        {visibleExistingShared.length === 0 && pendingSharedImages.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant m-0">Chưa có ảnh chung nào.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
            {visibleExistingShared.map((img) => {
              const src = toImgUrl(img);
              const isPrimary = isImagePrimary('existing', img.id, img.is_primary);
              return (
                <div
                  key={img.id}
                  className={`rounded-md overflow-hidden bg-surface-container-low flex flex-col ${
                    isPrimary ? 'border-2 border-primary ring-1 ring-primary' : 'border border-outline-variant'
                  }`}
                >
                  {src ? (
                    <img src={src} alt={img.public_id} className="w-full aspect-[4/3] object-cover" />
                  ) : (
                    <div className="w-full aspect-[4/3] flex items-center justify-center text-body-sm text-on-surface-variant p-2 text-center">
                      {img.public_id}
                    </div>
                  )}
                  <div className="p-2 flex items-center justify-between gap-2 bg-surface-container-lowest border-t border-outline-variant">
                    <button
                      type="button"
                      disabled={saving || isPrimary}
                      onClick={() => setPendingPrimaryImage({ type: 'existing', key: img.id })}
                      className={`text-body-sm truncate cursor-pointer ${
                        isPrimary ? 'text-primary font-semibold' : 'text-on-surface-variant hover:text-primary'
                      }`}
                    >
                      {isPrimary ? '★ Ảnh chính' : 'Đặt ảnh chính'}
                    </button>
                    <button
                      type="button"
                      className="text-body-sm text-error hover:underline cursor-pointer"
                      disabled={saving}
                      onClick={() => handleStageDeleteExistingImage(img.id)}
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              );
            })}

            {pendingSharedImages.map((img) => {
              const isPrimary = isImagePrimary('pending', img.tempId, img.isPrimary);
              return (
                <div
                  key={img.tempId}
                  className={`rounded-md overflow-hidden bg-surface-container-low flex flex-col ${
                    isPrimary ? 'border-2 border-primary ring-1 ring-primary' : 'border border-primary/50'
                  }`}
                >
                  <img src={img.previewUrl} alt="Ảnh mới" className="w-full aspect-[4/3] object-cover" />
                  <div className="p-2 flex items-center justify-between gap-2 bg-surface-container-lowest border-t border-outline-variant">
                    <button
                      type="button"
                      disabled={saving || isPrimary}
                      onClick={() => setPendingPrimaryImage({ type: 'pending', key: img.tempId })}
                      className={`text-body-sm truncate cursor-pointer ${
                        isPrimary ? 'text-primary font-semibold' : 'text-on-surface-variant hover:text-primary'
                      }`}
                    >
                      {isPrimary ? '★ Ảnh chính (mới)' : 'Đặt ảnh chính'}
                    </button>
                    <button
                      type="button"
                      className="text-body-sm text-error hover:underline cursor-pointer"
                      disabled={saving}
                      onClick={() => handleRemovePendingImage(img.tempId)}
                    >
                      Bỏ
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sticky Bottom Save Bar */}
      {hasUnsavedChanges && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-4xl bg-surface-container-lowest border-2 border-primary rounded-lg shadow-xl px-gutter-lg py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-body-md text-on-surface">
            <span className="w-2.5 h-2.5 rounded-full bg-warning-container border border-primary" />
            <span className="font-medium">Bạn có thay đổi chưa lưu</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-outline" disabled={saving} onClick={handleDiscardChanges}>
              Hủy thay đổi
            </button>
            <button type="button" className="btn" disabled={saving} onClick={handleSaveAll}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>
              <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
