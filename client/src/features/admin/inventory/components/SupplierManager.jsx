import { useState } from 'react';
import { getStatusLabel } from '../../../../services/labels.js';
import { EmptyState } from '../../components/AdminUi.jsx';

/**
 * Khu vực quản lý nhà cung cấp: thêm mới, sửa trực tiếp trên bảng và ẩn/hiện trạng thái.
 */
export function SupplierManager({ suppliers, busy, onCreate, onUpdate }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreate({ name: name.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}) });
    setName('');
    setPhone('');
  }

  async function handleSaveEdit(id) {
    if (!editName.trim()) return;
    await onUpdate(id, { name: editName.trim(), ...(editPhone.trim() ? { phone: editPhone.trim() } : {}) });
    setEditingId(null);
  }

  return (
    <div className="flex flex-col gap-gutter-md">
      <form onSubmit={handleSubmit} className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-wrap items-center gap-gutter-md">
        <input className="input flex-1 min-w-48" placeholder="Tên nhà cung cấp *" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className="input" placeholder="Số điện thoại" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button type="submit" className="btn" disabled={busy}>
          + Thêm nhà cung cấp
        </button>
      </form>

      {suppliers.length === 0 ? (
        <EmptyState icon="local_shipping" title="Chưa có nhà cung cấp nào" subtitle="Thêm nhà cung cấp để gắn vào phiếu nhập kho." />
      ) : (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
          <table className="table">
            <thead className="bg-surface-container-low/60">
              <tr>
                <th>ID</th>
                <th>Tên nhà cung cấp</th>
                <th>Điện thoại</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-surface-container-low/40">
                  <td className="tabular-nums text-on-surface-variant">#{s.id}</td>
                  <td className="font-medium">
                    {editingId === s.id ? (
                      <input className="input h-8 text-body-sm" value={editName} onChange={(e) => setEditName(e.target.value)} />
                    ) : (
                      s.name
                    )}
                  </td>
                  <td>
                    {editingId === s.id ? (
                      <input className="input h-8 text-body-sm" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
                    ) : (
                      s.phone || '—'
                    )}
                  </td>
                  <td>
                    <span className={`badge ${s.status === 'ACTIVE' ? 'bg-success-container text-on-success-container' : ''}`}>
                      {getStatusLabel(s.status)}
                    </span>
                  </td>
                  <td>
                    <div className="flex justify-end gap-2">
                      {editingId === s.id ? (
                        <>
                          <button
                            type="button"
                            className="btn h-8 px-3"
                            disabled={busy}
                            onClick={() => handleSaveEdit(s.id)}
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline h-8 px-3"
                            onClick={() => setEditingId(null)}
                          >
                            Hủy
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-outline"
                            onClick={() => {
                              setEditingId(s.id);
                              setEditName(s.name);
                              setEditPhone(s.phone || '');
                            }}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline"
                            disabled={busy}
                            onClick={() => onUpdate(s.id, { status: s.status === 'ACTIVE' ? 'HIDDEN' : 'ACTIVE' })}
                          >
                            {s.status === 'ACTIVE' ? 'Ẩn' : 'Hiện'}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
