import { formatVnd } from '../../../../services/api.js';
import { EmptyState } from '../../components/AdminUi.jsx';

/**
 * Bảng hiển thị danh sách tồn kho theo từng SKU, cảnh báo mức khả dụng thấp.
 */
export function InventoryTable({ inventories }) {
  if (inventories.length === 0) {
    return (
      <EmptyState
        icon="inventory_2"
        title="Chưa có dữ liệu tồn kho"
        subtitle="Hãy tạo sản phẩm và biến thể SKU trước, sau đó tạo phiếu nhập kho."
      />
    );
  }

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-x-auto">
      <table className="table">
        <thead className="bg-surface-container-low/60">
          <tr>
            <th>SKU</th>
            <th>Sản phẩm</th>
            <th>Tồn thực</th>
            <th>Giữ chỗ</th>
            <th>Khả dụng</th>
            <th>Giá vốn TB</th>
            <th>Giá trị tồn</th>
          </tr>
        </thead>
        <tbody>
          {inventories.map((i) => {
            const isLow = Number(i.available_qty) <= Number(i.low_stock_threshold);
            return (
              <tr key={i.variant_id} className="hover:bg-surface-container-low/40 transition-colors duration-state-change">
                <td className="tabular-nums font-medium">{i.sku}</td>
                <td>{i.product_name}</td>
                <td className="tabular-nums">{i.on_hand}</td>
                <td className="tabular-nums">{i.reserved}</td>
                <td className="tabular-nums">
                  <span className={`badge ${isLow ? 'bg-warning-container text-on-warning-container' : 'bg-success-container text-on-success-container'}`}>
                    {i.available_qty} {isLow ? '(Thấp)' : ''}
                  </span>
                </td>
                <td className="tabular-nums">{formatVnd(i.avg_unit_cost)}</td>
                <td className="tabular-nums font-medium">{formatVnd(i.total_value)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
