import { useEffect, useState } from 'react';
import { createAttribute } from '../admin-product.api.js';
import { generateSku, validateVariantForm } from '../product.schema.js';
import { CreatableCombobox } from './CreatableCombobox.jsx';

/**
 * Biểu mẫu thêm biến thể (SKU) mới cho sản phẩm, tự động sinh mã SKU và cho phép
 * tạo nhanh màu sắc/chất liệu chưa có trong danh mục.
 */
export function ProductVariantForm({
  meta,
  productName = '',
  variantCount = 0,
  busy,
  onAddVariant,
  onMetaUpdated,
}) {
  const [skuManual, setSkuManual] = useState(false);
  const [colorText, setColorText] = useState('');
  const [materialText, setMaterialText] = useState('');
  const [submittingAttr, setSubmittingAttr] = useState(false);
  const [form, setForm] = useState(() => ({
    sku: generateSku({ productName, index: variantCount + 1 }),
    colorId: '',
    materialId: '',
    lengthCm: '200',
    widthCm: '90',
    heightCm: '80',
    sellingPrice: '10000000',
    initialStock: '10',
  }));
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    // Chỉ tự động cập nhật SKU khi người dùng chưa tự nhập tay.
    if (skuManual) return;
    const colorName = meta.colors.find((c) => String(c.id) === String(form.colorId))?.name || '';
    setForm((prev) => ({
      ...prev,
      sku: generateSku({ productName, colorName, index: variantCount + 1 }),
    }));
  }, [productName, form.colorId, variantCount, skuManual, meta.colors]);

  function regenerateSku() {
    const colorName = meta.colors.find((c) => String(c.id) === String(form.colorId))?.name || '';
    setSkuManual(false);
    setForm((prev) => ({
      ...prev,
      sku: generateSku({ productName, colorName, index: variantCount + 1 }),
    }));
  }

  async function resolveAttribute(type, currentId, text, options, createBodyFn) {
    if (currentId) return currentId;
    const trimmed = text.trim();
    if (!trimmed) return '';
    const match = options.find((o) => o.name.toLowerCase() === trimmed.toLowerCase());
    if (match) return String(match.id);
    const res = await createAttribute(type, createBodyFn(trimmed));
    const raw = res?.data;
    if (raw?.id) {
      const created = { id: String(raw.id), name: raw.name || trimmed, ...(raw.hex_code ? { hex_code: raw.hex_code } : {}) };
      onMetaUpdated?.(type, created);
      return String(created.id);
    }
    return '';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLocalError('');
    setSubmittingAttr(true);
    try {
      const resolvedColorId = await resolveAttribute(
        'colors',
        form.colorId,
        colorText,
        meta.colors,
        (name) => ({ name, hexCode: '#8C8F8A' })
      );
      const resolvedMaterialId = await resolveAttribute(
        'materials',
        form.materialId,
        materialText,
        meta.materials,
        (name) => ({ name })
      );

      const nextForm = { ...form, colorId: resolvedColorId, materialId: resolvedMaterialId };
      const err = validateVariantForm(nextForm);
      if (err) {
        setLocalError(err);
        return;
      }

      const colorName =
        meta.colors.find((c) => String(c.id) === String(resolvedColorId))?.name || colorText.trim();
      const finalSku = form.sku.trim() || generateSku({ productName, colorName, index: variantCount + 1 });
      await onAddVariant({
        sku: finalSku,
        colorId: resolvedColorId,
        materialId: resolvedMaterialId,
        lengthCm: Number(form.lengthCm),
        widthCm: Number(form.widthCm),
        heightCm: Number(form.heightCm),
        sellingPrice: Number(form.sellingPrice),
        initialStock: Number.parseInt(form.initialStock, 10) || 0,
      });
      setSkuManual(false);
      setForm((prev) => ({
        ...prev,
        colorId: resolvedColorId,
        materialId: resolvedMaterialId,
        sku: generateSku({ productName, colorName, index: variantCount + 2 }),
      }));
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setSubmittingAttr(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
      <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-title text-title-md m-0">Thêm biến thể SKU mới</h3>
        <span className="text-body-sm text-on-surface-variant">Mã SKU được tự động tạo theo sản phẩm &amp; màu sắc</span>
      </div>

      <label className="flex flex-col gap-1 text-body-sm font-medium">
        <span>Mã SKU (tự động)</span>
        <div className="flex gap-1.5">
          <input
            className="input w-full"
            placeholder="Tự động sinh mã SKU"
            value={form.sku}
            onChange={(e) => {
              setSkuManual(Boolean(e.target.value.trim()));
              setForm({ ...form, sku: e.target.value });
            }}
          />
          <button
            type="button"
            title="Tạo mã SKU mới"
            onClick={regenerateSku}
            className="btn btn-outline px-2.5 shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">autorenew</span>
          </button>
        </div>
      </label>

      <div className="flex flex-col gap-1 text-body-sm font-medium">
        <CreatableCombobox
          label={
            <>
              Màu sắc <span className="text-error">*</span>
            </>
          }
          placeholder="Nhập hoặc chọn màu sắc..."
          options={meta.colors}
          valueId={form.colorId}
          onTextChange={setColorText}
          onSelect={(opt) => setForm((prev) => ({ ...prev, colorId: opt?.id ? String(opt.id) : '' }))}
          onCreateNew={async (name) => {
            const res = await createAttribute('colors', { name, hexCode: '#8C8F8A' });
            const raw = res?.data;
            const created = raw?.id ? { id: String(raw.id), name: raw.name || name, hex_code: raw.hex_code || '#8C8F8A' } : null;
            if (created) onMetaUpdated?.('colors', created);
            return created;
          }}
        />
      </div>

      <div className="flex flex-col gap-1 text-body-sm font-medium">
        <CreatableCombobox
          label={
            <>
              Chất liệu <span className="text-error">*</span>
            </>
          }
          placeholder="Nhập hoặc chọn chất liệu..."
          options={meta.materials}
          valueId={form.materialId}
          onTextChange={setMaterialText}
          onSelect={(opt) => setForm((prev) => ({ ...prev, materialId: opt?.id ? String(opt.id) : '' }))}
          onCreateNew={async (name) => {
            const res = await createAttribute('materials', { name });
            const raw = res?.data;
            const created = raw?.id ? { id: String(raw.id), name: raw.name || name } : null;
            if (created) onMetaUpdated?.('materials', created);
            return created;
          }}
        />
      </div>

      <label className="flex flex-col gap-1 text-body-sm font-medium">
        <span>Giá bán (VNĐ) <span className="text-error">*</span></span>
        <input className="input w-full tabular-nums" type="number" min="0" placeholder="Giá bán" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} required />
      </label>

      <label className="flex flex-col gap-1 text-body-sm font-medium">
        <span>Dài (cm) <span className="text-error">*</span></span>
        <input className="input w-full tabular-nums" type="number" min="1" value={form.lengthCm} onChange={(e) => setForm({ ...form, lengthCm: e.target.value })} required />
      </label>

      <label className="flex flex-col gap-1 text-body-sm font-medium">
        <span>Rộng (cm) <span className="text-error">*</span></span>
        <input className="input w-full tabular-nums" type="number" min="1" value={form.widthCm} onChange={(e) => setForm({ ...form, widthCm: e.target.value })} required />
      </label>

      <label className="flex flex-col gap-1 text-body-sm font-medium">
        <span>Cao (cm) <span className="text-error">*</span></span>
        <input className="input w-full tabular-nums" type="number" min="1" value={form.heightCm} onChange={(e) => setForm({ ...form, heightCm: e.target.value })} required />
      </label>

      <label className="flex flex-col gap-1 text-body-sm font-medium">
        <span>Số lượng nhập ban đầu</span>
        <input className="input w-full tabular-nums" type="number" min="0" value={form.initialStock} onChange={(e) => setForm({ ...form, initialStock: e.target.value })} />
      </label>

      <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
        <button type="submit" className="btn" disabled={busy || submittingAttr}>
          {busy || submittingAttr ? 'Đang thêm...' : '+ Thêm biến thể SKU'}
        </button>
      </div>

      {localError && <p className="sm:col-span-2 lg:col-span-4 error-text m-0">{localError}</p>}
    </form>
  );
}
