import { useState } from 'react';

/**
 * Biểu mẫu tạo phiếu nhập kho, điều chỉnh hoặc nhập trả ở trạng thái bản nháp.
 */
export function StockDocumentForm({ inventories, suppliers, busy, onCreate }) {
  const [form, setForm] = useState({
    code: `DOC-${Date.now().toString().slice(-6)}`,
    type: 'IMPORT',
    supplierId: '',
    variantId: '',
    quantityDelta: '10',
    unitCost: '1000000',
    note: '',
  });

  async function handleSubmit(e) {
    e.preventDefault();
    await onCreate({
      code: form.code.trim(),
      type: form.type,
      ...(form.supplierId ? { supplierId: form.supplierId } : {}),
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
      items: [
        {
          variantId: form.variantId,
          quantityDelta: Number(form.quantityDelta),
          unitCost: Number(form.unitCost) || 0,
        },
      ],
    });
    setForm((prev) => ({ ...prev, code: `DOC-${Date.now().toString().slice(-6)}`, note: '' }));
  }

  return (
    <form onSubmit={handleSubmit} className="card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
      <h3 className="sm:col-span-2 lg:col-span-4 font-title text-title-md">
        Tạo phiếu nhập / điều chỉnh kho (Bản nháp)
      </h3>

      <input
        className="input"
        placeholder="Mã phiếu"
        value={form.code}
        onChange={(e) => setForm({ ...form, code: e.target.value })}
        required
      />

      <select
        className="select"
        value={form.type}
        onChange={(e) => setForm({ ...form, type: e.target.value })}
      >
        <option value="IMPORT">Nhập kho</option>
        <option value="ADJUST">Điều chỉnh</option>
        <option value="RETURN">Nhập trả</option>
      </select>

      <select
        className="select"
        value={form.variantId}
        onChange={(e) => setForm({ ...form, variantId: e.target.value })}
        required
      >
        <option value="">-- Chọn SKU --</option>
        {inventories.map((i) => (
          <option key={i.variant_id} value={i.variant_id}>
            {i.sku} ({i.product_name})
          </option>
        ))}
      </select>

      <select
        className="select"
        value={form.supplierId}
        onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
      >
        <option value="">-- Nhà cung cấp --</option>
        {suppliers.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>

      <input
        className="input"
        type="number"
        placeholder="Số lượng (+/-)"
        value={form.quantityDelta}
        onChange={(e) => setForm({ ...form, quantityDelta: e.target.value })}
        required
      />
      <input
        className="input"
        type="number"
        min="0"
        placeholder="Đơn giá nhập (VND)"
        value={form.unitCost}
        onChange={(e) => setForm({ ...form, unitCost: e.target.value })}
      />
      <input
        className="input sm:col-span-2"
        placeholder={form.type === 'ADJUST' ? 'Lý do điều chỉnh (bắt buộc) *' : 'Ghi chú'}
        value={form.note}
        onChange={(e) => setForm({ ...form, note: e.target.value })}
        required={form.type === 'ADJUST'}
      />

      <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Đang tạo...' : '+ Tạo phiếu nháp'}
        </button>
      </div>
    </form>
  );
}
