import { useState } from 'react';

/**
 * Biểu mẫu tải ảnh sản phẩm hoặc ảnh riêng cho từng biến thể SKU lên Cloudinary.
 */
export function ProductImageUploader({ variants, busy, onUpload }) {
  const [file, setFile] = useState(null);
  const [variantId, setVariantId] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file) return;
    const formData = new FormData();
    formData.append('image', file);
    if (variantId) formData.append('variantId', variantId);
    formData.append('isPrimary', String(isPrimary));
    await onUpload(formData);
    setFile(null);
    e.target.reset();
  }

  return (
    <form onSubmit={handleSubmit} className="card flex flex-wrap items-center gap-gutter-md">
      <h3 className="w-full font-title text-title-md">
        Tải ảnh sản phẩm / biến thể SKU lên Cloudinary
      </h3>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => setFile(e.target.files?.[0] || null)}
        required
      />
      <select className="select" value={variantId} onChange={(e) => setVariantId(e.target.value)}>
        <option value="">Ảnh chung của sản phẩm</option>
        {variants.map((v) => (
          <option key={v.id} value={v.id}>
            {v.sku}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={isPrimary}
          onChange={(e) => setIsPrimary(e.target.checked)}
        />
        <span>Ảnh chính</span>
      </label>
      <button type="submit" className="btn" disabled={busy || !file}>
        {busy ? 'Đang tải...' : 'Upload ảnh'}
      </button>
    </form>
  );
}
