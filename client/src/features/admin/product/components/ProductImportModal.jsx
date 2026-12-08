import { useMemo, useState } from 'react';
import { apiRequest } from '../../../../services/api.js';

const PRODUCT_FIELDS = [
  ['slug', 'Slug'], ['name', 'Tên sản phẩm'], ['description', 'Mô tả'],
  ['categoryId', 'Danh mục'], ['brandId', 'Nhãn hiệu'], ['roomType', 'Không gian'],
  ['warrantyMonths', 'Bảo hành (tháng)'], ['assemblyRequired', 'Cần lắp đặt'], ['publish', 'Công bố'],
];
const SKU_FIELDS = [
  ['sku', 'Mã SKU'], ['colorId', 'Màu sắc'], ['materialId', 'Chất liệu'],
  ['lengthCm', 'Dài (cm)'], ['widthCm', 'Rộng (cm)'], ['heightCm', 'Cao (cm)'],
  ['sellingPrice', 'Giá bán (VNĐ)'], ['initialStock', 'Tồn kho ban đầu'], ['unitCost', 'Giá vốn (VNĐ)'],
];
const REFERENCE = { categoryId: 'categories', brandId: 'brands', colorId: 'colors', materialId: 'materials' };
const NUMBERS = new Set(['warrantyMonths', 'lengthCm', 'widthCm', 'heightCm', 'sellingPrice', 'initialStock', 'unitCost']);
const ROOMS = ['LIVING_ROOM', 'DINING_ROOM', 'BEDROOM', 'HOME_OFFICE', 'DECOR', 'BALCONY', 'ENTRYWAY'];

/**
 * Định dạng thông báo lỗi trả về từ API import (bao gồm chi tiết từng dòng nếu có).
 */
function describeError(error) {
  if (!Array.isArray(error.details)) return error.message;
  const lines = error.details.map((item) => {
    if (typeof item === 'string') return item;
    if (item.fields) return `Dòng ${item.row || 'chung'}: ${item.fields.join(', ')}`;
    return `${item.path}: ${item.message}`;
  });
  return `${error.message}\n${lines.join('\n')}`;
}

/**
 * Ô nhập liệu động theo từng loại trường trong modal chỉnh sửa dòng Excel.
 */
function ImportField({ field, label, value, references, onChange }) {
  const options = references?.[REFERENCE[field]];
  const optionValue = (item) => (field === 'categoryId' ? item.slug : item.name);
  const matched = options?.find(
    (item) => String(item.id) === value || optionValue(item) === value
  );
  let input;
  if (options) {
    input = (
      <select className="select w-full" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">
          {field === 'brandId' ? 'Không chọn' : `Chọn ${label.toLowerCase()}`}
        </option>
        {value && !matched && (
          <option value={value}>{value} (chưa có trong hệ thống)</option>
        )}
        {matched && String(matched.id) === value && (
          <option value={value}>
            {matched.name} (ID {value})
          </option>
        )}
        {options.map((item) => (
          <option key={item.id} value={optionValue(item)}>
            {item.name}
            {item.slug ? ` · ${item.slug}` : ''}
          </option>
        ))}
      </select>
    );
  } else if (field === 'publish' || field === 'assemblyRequired') {
    input = (
      <select className="select w-full" value={value} onChange={(e) => onChange(e.target.value)}>
        {!['TRUE', 'FALSE'].includes(value) && (
          <option value={value}>{value || 'Chọn giá trị'}</option>
        )}
        <option value="TRUE">Có (TRUE)</option>
        <option value="FALSE">Không (FALSE)</option>
      </select>
    );
  } else if (field === 'roomType') {
    input = (
      <select className="select w-full" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Chọn không gian</option>
        {value && !ROOMS.includes(value) && <option value={value}>{value}</option>}
        {ROOMS.map((room) => (
          <option key={room} value={room}>
            {room}
          </option>
        ))}
      </select>
    );
  } else if (field === 'description') {
    input = (
      <textarea
        className="input w-full min-h-20"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  } else {
    input = (
      <input
        className="input w-full"
        type={NUMBERS.has(field) ? 'number' : 'text'}
        min={NUMBERS.has(field) ? 0 : undefined}
        step="any"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return (
    <label className={`flex flex-col gap-1.5 ${field === 'description' ? 'sm:col-span-2' : ''}`}>
      <span className="font-label text-label-sm">{label}</span>
      {input}
    </label>
  );
}

/**
 * Hộp thoại nhập sản phẩm và biến thể SKU hàng loạt từ file Excel `.xlsx`:
 * cho phép tải file mẫu, xem trước, sửa lỗi từng dòng rồi mới ghi vào hệ thống.
 */
export function ProductImportModal({ open, onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [issues, setIssues] = useState([]);
  const [references, setReferences] = useState(null);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(null);
  const [syncProduct, setSyncProduct] = useState(true);
  const [invalidOnly, setInvalidOnly] = useState(false);
  const [validated, setValidated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const issuesByRow = useMemo(() => new Map(issues.map((item) => [item.row, item.fields])), [issues]);
  const visibleRows = invalidOnly ? rows.filter((item) => issuesByRow.has(item.row)) : rows;
  const errorRows = rows.filter((item) => issuesByRow.has(item.row)).length;
  const globalIssues = issuesByRow.get(null) || [];
  if (!open) return null;

  async function downloadTemplate() {
    setError('');
    try {
      const blob = await apiRequest('/admin/products/import-template', { responseType: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'furni-products-template.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(err.message); }
  }

  async function validateRows(next) {
    setRows(next); setValidated(false); setError('');
    if (!next.length) { setIssues([]); return; }
    setBusy(true);
    try {
      const response = await apiRequest('/admin/products/import-preview', { method: 'POST', body: { rows: next } });
      setIssues(response.data.issues || []);
      setReferences(response.data.references);
      setValidated(true);
    } catch (err) { setError(describeError(err)); }
    finally { setBusy(false); }
  }

  async function selectFile(next) {
    setFile(next); setRows([]); setIssues([]); setEditing(null); setDraft(null);
    setResult(null); setValidated(false); setError('');
    if (!next) return;
    const body = new FormData();
    body.append('file', next);
    setBusy(true);
    try {
      const response = await apiRequest('/admin/products/import-preview', { method: 'POST', body });
      setRows(response.data.rows);
      setIssues(response.data.issues || []);
      setReferences(response.data.references);
      setValidated(true);
    } catch (err) { setError(describeError(err)); }
    finally { setBusy(false); }
  }

  function editRow(entry) {
    setEditing(entry.row); setDraft({ ...entry.fields }); setSyncProduct(true);
  }

  async function saveRow() {
    const original = rows.find((item) => item.row === editing);
    if (!original) return;
    const next = rows.map((item) => {
      if (item.row === editing) return { ...item, fields: draft };
      if (!syncProduct || item.fields.slug !== original.fields.slug) return item;
      const product = Object.fromEntries(PRODUCT_FIELDS.map(([key]) => [key, draft[key]]));
      return { ...item, fields: { ...item.fields, ...product } };
    });
    setEditing(null); setDraft(null);
    await validateRows(next);
  }

  async function importRows() {
    if (!validated || issues.length || !rows.length || busy) return;
    setBusy(true); setError('');
    try {
      const response = await apiRequest('/admin/products/import', { method: 'POST', body: { rows } });
      setResult(response.data);
      setRows([]); setIssues([]); setFile(null); setValidated(false);
      await onImported();
    } catch (err) { setError(describeError(err)); setValidated(false); }
    finally { setBusy(false); }
  }

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/50 p-2 sm:p-5" role="presentation">
    <section role="dialog" aria-modal="true" aria-label="Import sản phẩm Excel" className="bg-surface rounded-lg border border-outline-variant shadow-xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
      <header className="flex items-start justify-between gap-4 p-gutter-md sm:p-gutter-lg border-b border-outline-variant bg-surface-container-lowest">
        <div><span className="font-label text-label-sm uppercase tracking-wider text-primary">Nhập sản phẩm hàng loạt</span>
          <h2 className="font-headline text-headline-md m-0 mt-1">Kiểm tra và chỉnh sửa trước khi nhập</h2>
          <p className="text-body-sm text-on-surface-variant m-0 mt-1">Xem từng SKU, sửa hoặc bỏ dòng sai rồi mới ghi vào cửa hàng.</p></div>
        <button type="button" className="btn btn-outline shrink-0" onClick={onClose} disabled={busy} aria-label="Đóng cửa sổ">Đóng</button>
      </header>

      <div className="p-gutter-md sm:p-gutter-lg overflow-y-auto space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-center rounded-md border border-outline-variant bg-surface-container-lowest p-4">
          <label className="block rounded-md border-2 border-dashed border-outline-variant hover:border-primary p-4 cursor-pointer">
            <span className="font-title text-title-sm block">{file ? file.name : 'Chọn file Excel .xlsx'}</span>
            <span className="text-body-sm text-on-surface-variant">{file ? 'Chọn file khác để bắt đầu lại' : 'Dùng file mẫu để có đúng tiêu đề và danh sách tham chiếu'}</span>
            <input className="sr-only" type="file" accept=".xlsx" disabled={busy} onChange={(e) => { selectFile(e.target.files?.[0] || null); e.target.value = ''; }} />
          </label>
          <button type="button" onClick={downloadTemplate} className="btn btn-outline" disabled={busy}>Tải file mẫu .xlsx</button>
        </div>

        {error && <p role="alert" className="whitespace-pre-wrap text-body-sm text-error bg-error-container/30 rounded-md p-3 max-h-40 overflow-auto">{error}</p>}
        {result && <p role="status" className="text-success bg-success-container/30 rounded-md p-3">Đã nhập {result.products} sản phẩm và {result.variants} SKU.</p>}
        {busy && <p role="status" className="text-body-sm text-primary">Đang xử lý, vui lòng đợi...</p>}

        {rows.length > 0 && <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4">
            {[[rows.length, 'SKU trong file'], [new Set(rows.map((item) => item.fields.slug)).size, 'Sản phẩm'], [errorRows + globalIssues.length, 'Lỗi cần xử lý']].map(([count, label]) =>
              <div key={label} className="rounded-md bg-surface-container-low border border-outline-variant p-3"><strong className="block font-headline text-headline-sm tabular-nums">{count}</strong><span className="text-body-sm text-on-surface-variant">{label}</span></div>)}
          </div>
          {globalIssues.length > 0 && <p className="p-3 rounded-md bg-error-container text-on-error-container text-body-sm">{globalIssues.join(' · ')}</p>}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div><h3 className="font-title text-title-lg m-0">Xem trước dữ liệu</h3><p className="text-body-sm text-on-surface-variant m-0">Các SKU cùng slug thuộc một sản phẩm. Chưa có dữ liệu nào được ghi.</p></div>
            <label className="flex items-center gap-2 text-body-sm cursor-pointer"><input type="checkbox" checked={invalidOnly} onChange={(e) => setInvalidOnly(e.target.checked)} /> Chỉ hiện dòng lỗi</label>
          </div>

          {editing !== null && draft && <div className="rounded-md border-2 border-primary bg-surface-container-lowest p-4 space-y-5" aria-label={`Sửa dòng ${editing}`}>
            <div className="flex justify-between items-start gap-3"><h3 className="font-title text-title-md m-0">Sửa dòng {editing}</h3><button className="btn btn-outline" type="button" onClick={() => { setEditing(null); setDraft(null); }}>Hủy sửa</button></div>
            {(issuesByRow.get(editing) || []).length > 0 && <p className="text-body-sm text-error m-0">Cần kiểm tra: {issuesByRow.get(editing).join(' · ')}</p>}
            <div><h4 className="font-title text-title-sm mb-3">Thông tin sản phẩm</h4><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{PRODUCT_FIELDS.map(([key, label]) => <ImportField key={key} field={key} label={label} value={draft[key] || ''} references={references} onChange={(value) => setDraft((prev) => ({ ...prev, [key]: value }))} />)}</div></div>
            {rows.filter((item) => item.fields.slug === rows.find((original) => original.row === editing)?.fields.slug).length > 1 && <label className="flex items-center gap-2 text-body-sm"><input type="checkbox" checked={syncProduct} onChange={(e) => setSyncProduct(e.target.checked)} /> Áp dụng thông tin sản phẩm cho mọi SKU cùng slug</label>}
            <div><h4 className="font-title text-title-sm mb-3">Thông tin SKU và tồn kho</h4><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{SKU_FIELDS.map(([key, label]) => <ImportField key={key} field={key} label={label} value={draft[key] || ''} references={references} onChange={(value) => setDraft((prev) => ({ ...prev, [key]: value }))} />)}</div></div>
            <button type="button" className="btn" disabled={busy} onClick={saveRow}>Lưu dòng và kiểm tra lại</button>
          </div>}

          <div className="overflow-auto rounded-md border border-outline-variant max-h-80">
            <table className="table w-full">
              <thead className="sticky top-0 bg-surface-container-lowest z-10">
                <tr>
                  <th>Dòng</th>
                  <th>Sản phẩm / slug</th>
                  <th>SKU</th>
                  <th>Giá · Tồn kho</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((item) => {
                  const problems = issuesByRow.get(item.row) || [];
                  return (
                    <tr key={item.row} className={problems.length ? 'bg-error-container/20' : ''}>
                      <td className="tabular-nums">{item.row}</td>
                      <td>
                        <strong className="block text-body-sm">{item.fields.name || '(chưa có tên)'}</strong>
                        <span className="text-body-sm text-on-surface-variant">{item.fields.slug || '—'}</span>
                      </td>
                      <td className="font-mono text-body-sm">{item.fields.sku || '—'}</td>
                      <td className="text-body-sm tabular-nums">
                        {item.fields.sellingPrice || '0'} đ · {item.fields.initialStock || '0'} cái
                      </td>
                      <td>
                        {problems.length ? (
                          <span className="text-error text-body-sm" title={problems.join(' · ')}>
                            {problems.join(' · ')}
                          </span>
                        ) : (
                          <span className="text-success text-body-sm">Hợp lệ</span>
                        )}
                      </td>
                      <td>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="btn btn-outline"
                            disabled={busy || (editing !== null && editing !== item.row)}
                            onClick={() => editRow(item)}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline text-error"
                            disabled={busy || editing !== null}
                            onClick={() => validateRows(rows.filter((entry) => entry.row !== item.row))}
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!visibleRows.length && (
              <p className="p-4 text-body-sm text-on-surface-variant">
                Không có dòng lỗi. Tắt bộ lọc để xem tất cả SKU.
              </p>
            )}
          </div>
        </div>}
      </div>

      <footer className="p-gutter-md sm:p-gutter-lg border-t border-outline-variant bg-surface-container-lowest flex flex-wrap items-center justify-between gap-3">
        <span className="text-body-sm text-on-surface-variant">{!rows.length ? 'Chọn file để xem trước.' : !validated ? 'Nhấn Kiểm tra lại để cập nhật trạng thái.' : issues.length ? 'Sửa hoặc xóa các dòng lỗi để tiếp tục.' : 'Dữ liệu đã sẵn sàng để nhập.'}</span>
        <div className="flex gap-2 flex-wrap"><button type="button" className="btn btn-outline" disabled={busy || !rows.length || editing !== null} onClick={() => validateRows(rows)}>Kiểm tra lại</button>
          <button type="button" className="btn" disabled={busy || !validated || !rows.length || !!issues.length || editing !== null} onClick={importRows}>{busy ? 'Đang xử lý...' : `Nhập ${rows.length} SKU`}</button></div>
      </footer>
    </section>
  </div>;
}
