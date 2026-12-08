import { useEffect, useMemo, useRef, useState } from 'react';
import { productPayload, toSlug, validateProductForm } from '../product.schema.js';
import { CreatableCombobox } from './CreatableCombobox.jsx';

const ROOM_TYPES = [
  { id: 'LIVING_ROOM', name: 'Phòng khách' },
  { id: 'DINING_ROOM', name: 'Phòng ăn' },
  { id: 'BEDROOM', name: 'Phòng ngủ' },
  { id: 'HOME_OFFICE', name: 'Phòng làm việc' },
  { id: 'DECOR', name: 'Trang trí' },
  { id: 'BALCONY', name: 'Ban công / Sân vườn' },
  { id: 'ENTRYWAY', name: 'Sảnh / Lối vào' },
];

/**
 * Biểu mẫu thông tin cơ bản, phân loại, phong cách và lắp đặt cho sản phẩm nội thất.
 * Có thể dùng độc lập (`<form>`) hoặc nhúng dạng phân vùng (`sectionOnly`).
 */
export function ProductForm({
  initial = {}, meta, busy, submitLabel = 'Lưu sản phẩm', hideSubmit = false,
  sectionOnly = false, onChange, onSubmit, onNameChange,
  onCreateCategory, onCreateBrand, onCreateStyle, onCreateRoom,
}) {
  const [customRooms, setCustomRooms] = useState(() => {
    const initRoom = initial.room_type;
    if (initRoom && !ROOM_TYPES.some((r) => r.id === initRoom)) {
      return [{ id: initRoom, name: initRoom }];
    }
    return [];
  });
  const roomOptions = useMemo(() => [...ROOM_TYPES, ...customRooms], [customRooms]);
  const [form, setForm] = useState({
    categoryId: initial.category_id ? String(initial.category_id) : '',
    brandId: initial.brand_id ? String(initial.brand_id) : '',
    brandName: '',
    clearBrand: false,
    name: initial.name || '',
    slug: initial.slug || '',
    description: initial.description || '',
    roomType: initial.room_type || 'LIVING_ROOM',
    warrantyMonths: initial.warranty_months ?? 12,
    assemblyRequired: Boolean(initial.assembly_required),
    styleIds: Array.isArray(initial.styleIds) ? initial.styleIds.map(String) : [],
  });
  const [localError, setLocalError] = useState('');
  const [newStyleName, setNewStyleName] = useState('');
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    // Phát payload mới lên component cha qua ref để không phụ thuộc identity của callback `onChange`.
    onChangeRef.current?.(productPayload(form));
  }, [form]);

  const groupedCategories = useMemo(() => {
    const roots = meta.categories.filter((c) => !c.parent_id);
    return roots.map((root) => ({
      root,
      children: meta.categories.filter((c) => String(c.parent_id) === String(root.id)),
    }));
  }, [meta.categories]);
  const categoryOptions = useMemo(() => {
    const names = new Map(meta.categories.map((category) => [String(category.id), category.name]));
    return meta.categories.map((category) => ({
      ...category,
      group: category.parent_id ? names.get(String(category.parent_id)) : null,
    }));
  }, [meta.categories]);

  function handleNameChange(name) {
    setForm((prev) => ({
      ...prev,
      name,
      slug: initial.id ? prev.slug : toSlug(name),
    }));
    onNameChange?.(name);
  }

  function toggleStyle(styleId) {
    const id = String(styleId);
    setForm((prev) => ({
      ...prev,
      styleIds: prev.styleIds.includes(id)
        ? prev.styleIds.filter((s) => s !== id)
        : [...prev.styleIds, id],
    }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    const err = validateProductForm(form);
    if (err) {
      setLocalError(err);
      return;
    }
    setLocalError('');
    onSubmit(productPayload(form));
  }

  const Root = sectionOnly ? 'div' : 'form';

  return (
    <Root {...(sectionOnly ? {} : { noValidate: true, onSubmit: handleSubmit })} className="flex flex-col gap-gutter-lg">
      {/* Section 1: Basic Info & Classification */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
        <div className="px-gutter-lg py-3 border-b border-outline-variant bg-surface-container-low/50">
          <h3 className="font-title text-title-md m-0">1. Thông tin cơ bản &amp; Phân loại</h3>
        </div>
        <div className="p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md">Tên sản phẩm *</span>
            <input
              className="input"
              placeholder="VD: Sofa Koto Gỗ Sồi 3 Chỗ"
              value={form.name}
              onChange={(e) => handleNameChange(e.target.value)}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md">Đường dẫn (Slug) *</span>
            <input
              className="input"
              placeholder="sofa-koto-go-soi-3-cho"
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
            />
          </label>

          {onCreateCategory ? (
            <CreatableCombobox
              label="Danh mục nội thất *"
              placeholder="Gõ tìm hoặc thêm danh mục mới..."
              options={categoryOptions}
              valueId={form.categoryId}
              onSelect={(option) => setForm((prev) => ({ ...prev, categoryId: String(option.id) }))}
              onCreateNew={onCreateCategory}
            />
          ) : (
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md">Danh mục nội thất *</span>
              <select className="select" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                <option value="">-- Chọn danh mục --</option>
                {groupedCategories.map(({ root, children }) => children.length > 0 ? (
                  <optgroup key={root.id} label={root.name}>
                    <option value={root.id}>{root.name} (Chung)</option>
                    {children.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </optgroup>
                ) : <option key={root.id} value={root.id}>{root.name}</option>)}
              </select>
            </label>
          )}

          <CreatableCombobox
            label="Thương hiệu"
            placeholder="Nhập hoặc chọn thương hiệu..."
            options={meta.brands}
            valueId={form.brandId}
            onSelect={(option) =>
              setForm((prev) => ({
                ...prev,
                brandId: option?.id ? String(option.id) : '',
                brandName: option?.name || '',
                clearBrand: !option?.id,
              }))
            }
            onTextChange={(val) => {
              const trimmed = val.trim();
              const matched = trimmed
                ? (meta.brands || []).find((b) => b.name.toLowerCase() === trimmed.toLowerCase())
                : null;
              setForm((prev) => ({
                ...prev,
                brandId: matched ? String(matched.id) : '',
                brandName: matched ? '' : trimmed,
                clearBrand: !trimmed,
              }));
            }}
            onCreateNew={onCreateBrand}
          />

          <div className="flex flex-col gap-1.5">
            <CreatableCombobox
              label="Không gian sử dụng *"
              placeholder="Chọn hoặc nhập không gian mới..."
              options={roomOptions}
              valueId={form.roomType}
              onSelect={(opt) => {
                if (opt?.id) setForm((prev) => ({ ...prev, roomType: String(opt.id) }));
              }}
              onTextChange={(val) => {
                const trimmed = val.trim();
                if (!trimmed) {
                  setForm((prev) => ({ ...prev, roomType: '' }));
                  return;
                }
                const matched = roomOptions.find((r) => r.name.toLowerCase() === trimmed.toLowerCase());
                setForm((prev) => ({ ...prev, roomType: matched ? matched.id : trimmed }));
              }}
              onCreateNew={async (name) => {
                const created = onCreateRoom ? await onCreateRoom(name) : { id: name, name };
                if (!created) return null;
                setCustomRooms((prev) =>
                  prev.some((r) => String(r.id).toLowerCase() === String(created.id).toLowerCase()) ? prev : [...prev, created]
                );
                return created;
              }}
            />
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md">Bảo hành (tháng)</span>
            <input
              className="input tabular-nums"
              type="number"
              min="0"
              value={form.warrantyMonths}
              onChange={(e) => setForm({ ...form, warrantyMonths: e.target.value })}
            />
          </label>

          <label className="md:col-span-2 flex flex-col gap-1.5">
            <span className="font-label text-label-md">Mô tả chi tiết *</span>
            <textarea
              className="input h-28 py-2.5 resize-y"
              placeholder="Mô tả chất liệu, hoàn thiện bề mặt, công năng và gợi ý bố trí không gian..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>
        </div>
      </div>

      {/* Section 2: Styles & Service */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
        <div className="px-gutter-lg py-3 border-b border-outline-variant bg-surface-container-low/50">
          <h3 className="font-title text-title-md m-0">2. Phong cách thiết kế &amp; Lắp đặt</h3>
        </div>
        <div className="p-gutter-lg flex flex-col gap-gutter-md">
          <div>
            <span className="font-label text-label-md block mb-2">Phong cách phù hợp</span>
            <div className="flex flex-wrap gap-2">
              {meta.styles.map((s) => {
                const selected = form.styleIds.includes(String(s.id));
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleStyle(s.id)}
                    className={`px-3 py-1.5 rounded-full font-label text-label-md border cursor-pointer transition-colors duration-state-change ${
                      selected
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-low text-on-surface border-outline-variant hover:border-outline'
                    }`}
                  >
                    {selected ? '✓ ' : ''}{s.name}
                  </button>
                );
              })}
            </div>
            {onCreateStyle && (
              <div className="flex items-center gap-2 max-w-sm mt-3">
                <input
                  className="input h-8 text-body-sm flex-1"
                  placeholder="Thêm phong cách mới..."
                  value={newStyleName}
                  onChange={(e) => setNewStyleName(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-outline h-8 px-3 text-body-sm"
                  onClick={async () => {
                    if (!newStyleName.trim()) return;
                    const created = await onCreateStyle(newStyleName.trim());
                    if (created?.id) {
                      setForm((prev) => ({
                        ...prev,
                        styleIds: [...new Set([...prev.styleIds, String(created.id)])],
                      }));
                      setNewStyleName('');
                    }
                  }}
                >
                  + Thêm
                </button>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 pt-2 border-t border-outline-variant cursor-pointer">
            <input
              type="checkbox"
              checked={form.assemblyRequired}
              onChange={(e) => setForm({ ...form, assemblyRequired: e.target.checked })}
            />
            <span className="font-body text-body-md">Yêu cầu kỹ thuật viên lắp đặt tại nhà</span>
          </label>
        </div>
      </div>

      {localError && (
        <div className="p-3 rounded bg-error-container text-on-error-container text-body-sm font-medium">
          {localError}
        </div>
      )}

      {!hideSubmit && (
        <div className="flex justify-end">
          <button type="submit" className="btn" disabled={busy}>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>
            <span>{busy ? 'Đang lưu...' : submitLabel}</span>
          </button>
        </div>
      )}
    </Root>
  );
}
