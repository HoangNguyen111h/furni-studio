import { Link } from 'react-router-dom';
import { formatVnd } from '../../../../services/api.js';
import { getProductStatusLabel, getRoomLabel } from '../../../../services/labels.js';
import { resolveMediaUrl } from '../../../../services/media.js';
import { EmptyState } from '../../components/AdminUi.jsx';

function toProductImgUrl(p) {
  return resolveMediaUrl(p.primary_image_public_id, p.primary_image_version);
}

const STATUS_BADGE = {
  ACTIVE: 'bg-success-container text-on-success-container',
  DRAFT: 'bg-warning-container text-on-warning-container',
  HIDDEN: 'bg-surface-container text-on-surface-variant',
  DISCONTINUED: 'bg-error-container text-on-error-container',
};

/**
 * Bảng danh sách sản phẩm quản trị hỗ trợ chọn hàng loạt và thao tác nhanh trạng thái.
 */
export function ProductTable({
  products,
  selectedIds = [],
  onToggleSelect,
  onToggleSelectAll,
  onToggleStatus,
  onCreateClick,
}) {
  if (products.length === 0) {
    return (
      <EmptyState
        icon="chair"
        title="Chưa có sản phẩm nào phù hợp"
        subtitle="Thử thay đổi bộ lọc hoặc tạo sản phẩm nội thất mới để bắt đầu bán."
        action={
          onCreateClick ? (
            <button type="button" className="btn" onClick={onCreateClick}>
              + Tạo sản phẩm mới
            </button>
          ) : null
        }
      />
    );
  }

  const allSelected = products.length > 0 && products.every((p) => selectedIds.includes(p.id));

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
      <table className="table">
        <thead className="bg-surface-container-low/60">
          <tr>
            <th className="w-10">
              <input
                type="checkbox"
                aria-label="Chọn tất cả"
                checked={allSelected}
                onChange={onToggleSelectAll}
              />
            </th>
            <th>ID</th>
            <th>Sản phẩm</th>
            <th>Không gian</th>
            <th>Giá từ</th>
            <th>Biến thể</th>
            <th>Trạng thái</th>
            <th className="text-right">Thao tác nhanh</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => {
            const checked = selectedIds.includes(p.id);
            return (
              <tr
                key={p.id}
                className={`transition-colors duration-state-change ${
                  checked ? 'bg-primary-container/25' : 'hover:bg-surface-container-low/40'
                }`}
              >
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Chọn ${p.name}`}
                    checked={checked}
                    onChange={() => onToggleSelect(p.id)}
                  />
                </td>
                <td className="tabular-nums text-on-surface-variant">#{p.id}</td>
                <td>
                  <div className="flex items-center gap-3 min-w-[220px]">
                    {toProductImgUrl(p) ? (
                      <img
                        src={toProductImgUrl(p)}
                        alt={p.name}
                        className="w-12 h-12 rounded object-cover border border-outline-variant bg-surface-container-low shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded border border-outline-variant bg-surface-container-low shrink-0 flex items-center justify-center text-on-surface-variant">
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">chair</span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-medium text-on-surface truncate">{p.name}</div>
                      <div className="text-body-sm text-on-surface-variant truncate">{p.slug}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <span className="badge badge-accent">{getRoomLabel(p.room_type)}</span>
                </td>
                <td className="tabular-nums font-medium">{p.min_price ? formatVnd(p.min_price) : '—'}</td>
                <td className="tabular-nums">
                  <span className="badge">{p.variant_count} SKU</span>
                </td>
                <td>
                  <span className={`badge ${STATUS_BADGE[p.status] || ''}`}>{getProductStatusLabel(p.status)}</span>
                </td>
                <td>
                  <div className="flex justify-end items-center gap-1.5">
                    {p.status === 'ACTIVE' && (
                      <Link
                        to={`/products/${p.id}`}
                        target="_blank"
                        title="Xem trên cửa hàng"
                        className="btn btn-outline px-2.5"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">open_in_new</span>
                      </Link>
                    )}
                    <Link to={`/admin/products/${p.id}/edit`} className="btn btn-outline px-3">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">edit</span>
                      <span>Chi tiết / SKU</span>
                    </Link>
                    {p.status !== 'ACTIVE' ? (
                      <button type="button" className="btn px-3" onClick={() => onToggleStatus(p.id, 'ACTIVE')}>
                        Công bố
                      </button>
                    ) : (
                      <button type="button" className="btn btn-outline px-3" onClick={() => onToggleStatus(p.id, 'HIDDEN')}>
                        Ẩn
                      </button>
                    )}
                    {p.status !== 'DISCONTINUED' && (
                      <button
                        type="button"
                        title="Ngừng kinh doanh"
                        className="btn btn-outline px-2.5 text-error"
                        onClick={() => onToggleStatus(p.id, 'DISCONTINUED')}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete_outline</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
