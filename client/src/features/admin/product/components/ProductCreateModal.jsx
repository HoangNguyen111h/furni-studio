import { useState } from 'react';
import { useNotification } from '../../../../app/NotificationContext.jsx';
import { createStockDocument, postStockDocument } from '../../inventory/admin-inventory.api.js';
import * as api from '../admin-product.api.js';
import { generateSku, productPayload, toSlug, validateProductForm, validateVariantForm } from '../product.schema.js';
import { ColorSwatchPicker } from './ColorSwatchPicker.jsx';
import { ImageUrlAdder } from './ImageUrlAdder.jsx';
import { ProductForm } from './ProductForm.jsx';
import { CreatableCombobox } from './CreatableCombobox.jsx';

const emptyVariant = (productName = '', index = 1) => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  sku: generateSku({ productName, index }),
  skuManual: false,
  colorId: '',
  materialId: '',
  sellingPrice: '',
  lengthCm: '200',
  widthCm: '90',
  heightCm: '80',
  weightKg: '',
  initialStock: '10',
  unitCost: '',
  files: [], // [{ file, previewUrl }]
  primaryIdx: 0,
});

export function ProductCreateModal({ open, meta, onClose, onCreated, onMetaUpdated }) {
  const notify = useNotification();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [publishNow, setPublishNow] = useState(true);

  const [form, setForm] = useState({
    name: '',
    slug: '',
    categoryId: '',
    brandId: '',
    roomType: 'LIVING_ROOM',
    warrantyMonths: '12',
    assemblyRequired: false,
    description: '',
    styleIds: [],
  });
  const [variants, setVariants] = useState([emptyVariant()]);
  const [primaryImage, setPrimaryImage] = useState(null); // { variantKey, fileIdx }

  if (!open) return null;

  function handleNameChange(name) {
    setVariants((prev) =>
      prev.map((v, idx) => {
        if (v.skuManual) return v;
        const colorName = meta.colors.find((c) => String(c.id) === String(v.colorId))?.name || '';
        return { ...v, sku: generateSku({ productName: name, colorName, index: idx + 1 }) };
      })
    );
  }

  async function createAndReload(fn, label) {
    try {
      const res = await fn();
      if (onMetaUpdated) await onMetaUpdated();
      notify.success(`Đã thêm ${label}`);
      return res;
    } catch (err) {
      notify.error(err.message);
      return null;
    }
  }

  function updateVariantField(idx, patch) {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  }

  function handleVariantFiles(idx, e) {
    const selected = Array.from(e.target.files || []).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    if (!selected.length) return;
    setVariants((prev) =>
      prev.map((v, i) => (i === idx ? { ...v, files: [...v.files, ...selected] } : v))
    );
    setPrimaryImage((prev) => {
      if (prev) return prev;
      return variants[idx] ? { variantKey: variants[idx].key, fileIdx: variants[idx].files.length } : null;
    });
    e.target.value = '';
  }

  function handleVariantImageUrl(idx, imageUrl) {
    setVariants((prev) =>
      prev.map((v, i) => (i === idx ? { ...v, files: [...v.files, { imageUrl, previewUrl: imageUrl }] } : v))
    );
    setPrimaryImage((prev) => {
      if (prev) return prev;
      return variants[idx] ? { variantKey: variants[idx].key, fileIdx: variants[idx].files.length } : null;
    });
  }

  function removeVariantFile(vIdx, fIdx) {
    const targetKey = variants[vIdx]?.key;
    setVariants((prev) =>
      prev.map((v, i) => {
        if (i !== vIdx) return v;
        const nextFiles = v.files.filter((_, fi) => fi !== fIdx);
        return { ...v, files: nextFiles };
      })
    );
    setPrimaryImage((prev) => {
      if (!prev || prev.variantKey !== targetKey) return prev;
      if (prev.fileIdx === fIdx) return null;
      if (prev.fileIdx > fIdx) return { ...prev, fileIdx: prev.fileIdx - 1 };
      return prev;
    });
  }

  function isVariantFilePrimary(vIdx, fIdx) {
    const v = variants[vIdx];
    if (!v) return false;
    if (primaryImage && variants.some((item) => item.key === primaryImage.variantKey && item.files[primaryImage.fileIdx])) {
      return primaryImage.variantKey === v.key && primaryImage.fileIdx === fIdx;
    }
    const firstWithImage = variants.find((item) => item.files.length > 0);
    return firstWithImage?.key === v.key && fIdx === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const prodErr = validateProductForm(form);
    if (prodErr) {
      setError(prodErr);
      notify.warning(prodErr);
      return;
    }
    for (let i = 0; i < variants.length; i += 1) {
      const vErr = validateVariantForm(variants[i]);
      if (vErr) {
        const msg = `Biến thể #${i + 1}: ${vErr}`;
        setError(msg);
        notify.warning(msg);
        return;
      }
    }

    setError('');
    setBusy(true);
    try {
      const prodRes = await api.createProduct(productPayload(form));
      const productId = prodRes.data.id;

      const createdStockItems = [];
      for (let vIdx = 0; vIdx < variants.length; vIdx += 1) {
        const v = variants[vIdx];
        const varRes = await api.createVariant(productId, {
          sku: v.sku.trim(),
          colorId: v.colorId,
          materialId: v.materialId,
          lengthCm: Number(v.lengthCm),
          widthCm: Number(v.widthCm),
          heightCm: Number(v.heightCm),
          ...(v.weightKg ? { weightKg: Number(v.weightKg) } : {}),
          sellingPrice: Number(v.sellingPrice),
        });
        const variantId = varRes.data.id;
        const qty = Number.parseInt(v.initialStock, 10) || 0;
        if (qty > 0) {
          createdStockItems.push({
            variantId,
            quantityDelta: qty,
            unitCost: Number(v.unitCost) || Math.round(Number(v.sellingPrice) * 0.6),
          });
        }

        for (let fi = 0; fi < v.files.length; fi += 1) {
          const item = v.files[fi];
          const isPrimary = isVariantFilePrimary(vIdx, fi);
          if (item.imageUrl) {
            await api.uploadProductImage(productId, {
              imageUrl: item.imageUrl,
              variantId,
              isPrimary,
              sortOrder: fi,
            });
          } else {
            const fd = new FormData();
            fd.append('image', item.file);
            fd.append('variantId', variantId);
            fd.append('isPrimary', String(isPrimary));
            fd.append('sortOrder', String(fi));
            await api.uploadProductImage(productId, fd);
          }
        }
      }

      if (createdStockItems.length > 0) {
        const docRes = await createStockDocument({
          code: `IMP-INIT-${Date.now()}`,
          type: 'IMPORT',
          note: `Nhập tồn ban đầu khi tạo sản phẩm ${form.name.trim()}`,
          items: createdStockItems,
        });
        await postStockDocument(docRes.data.id);
      }

      if (publishNow) {
        await api.updateProduct(productId, { status: 'ACTIVE' });
      }

      notify.success(`Đã tạo sản phẩm với ${variants.length} biến thể SKU thành công!`);
      onCreated();
      onClose();
    } catch (err) {
      setError(err.message);
      notify.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-md overflow-y-auto">
      <div className="bg-surface border border-outline-variant rounded-md w-full max-w-5xl max-h-[93vh] flex flex-col overflow-hidden shadow-lg">
        {/* Header */}
        <div className="px-gutter-lg py-4 bg-surface-container-lowest border-b border-outline-variant flex items-center justify-between">
          <div>
            <h2 className="font-headline text-headline-md m-0">Thêm sản phẩm nội thất mới</h2>
            <p className="muted m-0">Hỗ trợ nhập mới nhanh danh mục, thương hiệu, phong cách, không gian và nhiều biến thể kèm ảnh riêng.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded border border-outline-variant flex items-center justify-center hover:bg-surface-container-low cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Body */}
        <form noValidate onSubmit={handleSubmit} className="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-lg">
          {/* 1. Product Info */}
          <ProductForm
            sectionOnly
            hideSubmit
            meta={meta}
            initial={{
              name: form.name,
              slug: form.slug,
              category_id: form.categoryId,
              brand_id: form.brandId,
              room_type: form.roomType,
              warranty_months: form.warrantyMonths,
              assembly_required: form.assemblyRequired,
              description: form.description,
              styleIds: form.styleIds,
            }}
            onChange={setForm}
            onNameChange={handleNameChange}
            onCreateCategory={async (name) => {
              const res = await createAndReload(() => api.createCategory({ name, slug: toSlug(name) }), 'danh mục');
              return res?.data?.id ? { id: String(res.data.id), name } : null;
            }}
            onCreateBrand={async (name) => {
              const res = await createAndReload(() => api.createAttribute('brands', { name }), 'thương hiệu');
              return res?.data?.id ? { id: String(res.data.id), name } : null;
            }}
            onCreateStyle={async (name) => {
              const res = await createAndReload(() => api.createAttribute('styles', { name }), 'phong cách');
              return res?.data?.id ? { id: String(res.data.id), name } : null;
            }}
            onCreateRoom={(name) => {
              const code = toSlug(name).toUpperCase().replace(/-/g, '_').slice(0, 60);
              return { id: code || name, name };
            }}
          />
          {/* 2. Multi-Variants with Per-Variant Images */}
          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md m-0">
                2. Biến thể SKU &amp; Ảnh riêng từng biến thể ({variants.length})
              </h3>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setVariants((prev) => [...prev, emptyVariant(form.name, prev.length + 1)])}
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span>Thêm biến thể SKU</span>
              </button>
            </div>

            {variants.map((v, vIdx) => (
              <div key={v.key} className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between border-b border-outline-variant pb-2">
                  <span className="font-title text-label-lg text-primary">Biến thể #{vIdx + 1}</span>
                  {variants.length > 1 && (
                    <button
                      type="button"
                      className="text-body-sm text-error hover:underline cursor-pointer"
                      onClick={() => setVariants((prev) => prev.filter((_, i) => i !== vIdx))}
                    >
                      Xóa biến thể này
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Mã SKU (tự động) *</span>
                    <input
                      className="input bg-surface-container-low/60 tabular-nums"
                      placeholder="VD: FS-SK-XD-01"
                      value={v.sku}
                      onChange={(e) => updateVariantField(vIdx, { sku: e.target.value, skuManual: true })}
                    />
                  </label>

                  <CreatableCombobox
                    label="Chất liệu *"
                    placeholder="Tìm hoặc thêm chất liệu..."
                    options={meta.materials}
                    valueId={v.materialId}
                    onSelect={(opt) => updateVariantField(vIdx, { materialId: String(opt.id) })}
                    onCreateNew={async (typed) => {
                      const res = await createAndReload(
                        () => api.createAttribute('materials', { name: typed }),
                        `chất liệu "${typed}"`
                      );
                      return res?.data?.id ? { id: String(res.data.id), name: typed } : null;
                    }}
                  />

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Giá bán (VND) *</span>
                    <input
                      className="input tabular-nums"
                      type="number"
                      min="0"
                      placeholder="VD: 18500000"
                      value={v.sellingPrice}
                      onChange={(e) => updateVariantField(vIdx, { sellingPrice: e.target.value })}
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Trọng lượng (kg)</span>
                    <input
                      className="input tabular-nums"
                      type="number"
                      min="0.1"
                      step="0.1"
                      placeholder="Tùy chọn"
                      value={v.weightKg}
                      onChange={(e) => updateVariantField(vIdx, { weightKg: e.target.value })}
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Dài (cm) *</span>
                    <input className="input tabular-nums" type="number" min="1" value={v.lengthCm} onChange={(e) => updateVariantField(vIdx, { lengthCm: e.target.value })} />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Rộng (cm) *</span>
                    <input className="input tabular-nums" type="number" min="1" value={v.widthCm} onChange={(e) => updateVariantField(vIdx, { widthCm: e.target.value })} />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Cao (cm) *</span>
                    <input className="input tabular-nums" type="number" min="1" value={v.heightCm} onChange={(e) => updateVariantField(vIdx, { heightCm: e.target.value })} />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Số lượng nhập kho ban đầu</span>
                    <input
                      className="input tabular-nums"
                      type="number"
                      min="0"
                      placeholder="VD: 10"
                      value={v.initialStock}
                      onChange={(e) => updateVariantField(vIdx, { initialStock: e.target.value })}
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Giá vốn nhập (VND)</span>
                    <input
                      className="input tabular-nums"
                      type="number"
                      min="0"
                      placeholder="Mặc định 60% giá bán"
                      value={v.unitCost}
                      onChange={(e) => updateVariantField(vIdx, { unitCost: e.target.value })}
                    />
                  </label>
                </div>

                <ColorSwatchPicker
                  colors={meta.colors}
                  valueId={v.colorId}
                  onSelect={(id) => {
                    const colorName = meta.colors.find((c) => String(c.id) === String(id))?.name || '';
                    updateVariantField(vIdx, {
                      colorId: id,
                      ...(v.skuManual ? {} : { sku: generateSku({ productName: form.name, colorName, index: vIdx + 1 }) }),
                    });
                  }}
                  onCreateColor={async (payload) => {
                    const res = await createAndReload(
                      () => api.createAttribute('colors', payload),
                      `màu "${payload.name}"`
                    );
                    return res?.data || null;
                  }}
                />

                {/* Per-variant image upload */}
                <div className="pt-2 border-t border-outline-variant flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-md">Ảnh riêng của biến thể #{vIdx + 1}</span>
                    <label className="btn btn-outline h-9 cursor-pointer">
                      <span className="material-symbols-outlined text-[18px]">add_photo_alternate</span>
                      <span>Tải ảnh từ máy</span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => handleVariantFiles(vIdx, e)}
                      />
                    </label>
                  </div>

                  <ImageUrlAdder
                    disabled={busy}
                    onAdd={(url) => handleVariantImageUrl(vIdx, url)}
                  />

                  {v.files.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                      {v.files.map((item, fIdx) => {
                        const isPrimary = isVariantFilePrimary(vIdx, fIdx);
                        return (
                          <div
                            key={item.previewUrl}
                            className={`border rounded overflow-hidden flex flex-col ${
                              isPrimary ? 'border-primary ring-1 ring-primary' : 'border-outline-variant'
                            }`}
                          >
                            <img src={item.previewUrl} alt={`v-${vIdx}-img-${fIdx}`} className="w-full aspect-[4/3] object-cover" />
                            <div className="p-1.5 flex items-center justify-between text-body-sm bg-surface-container-lowest">
                              <button
                                type="button"
                                onClick={() => setPrimaryImage({ variantKey: v.key, fileIdx: fIdx })}
                                className={`cursor-pointer ${isPrimary ? 'text-primary font-semibold' : 'text-on-surface-variant hover:text-primary'}`}
                              >
                                {isPrimary ? '★ Ảnh chính' : 'Đặt chính'}
                              </button>
                              <button type="button" onClick={() => removeVariantFile(vIdx, fIdx)} className="text-error cursor-pointer">
                                Xóa
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {error && (
            <div className="p-3 rounded bg-error-container text-on-error-container text-body-sm font-medium">
              {error}
            </div>
          )}

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-2 border-t border-outline-variant">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} />
              <span className="font-label text-label-md">Công bố bán ngay (ACTIVE) sau khi tạo</span>
            </label>

            <div className="flex items-center gap-gutter-sm">
              <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
                Hủy
              </button>
              <button type="submit" className="btn" disabled={busy}>
                <span className="material-symbols-outlined text-[18px]">save</span>
                <span>{busy ? 'Đang lưu & tải ảnh...' : 'Lưu sản phẩm'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
