import { useState } from 'react';
import { getStatusMeta } from '../../orders/orderLabels.js';

/**
 * Bảng ánh xạ các trạng thái tiếp theo hợp lệ từ trạng thái hiện tại của đơn hàng.
 */
export const NEXT_ORDER_STATUS = {
  PENDING_CONFIRMATION: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['SHIPPING', 'CANCELLED'],
  DELIVERED: ['COMPLETED'],
};

/**
 * Nhãn nút thao tác tương ứng với từng trạng thái đích của đơn hàng.
 */
export const ORDER_ACTION_LABELS = {
  CONFIRMED: 'Xác nhận đơn',
  PREPARING: 'Chuẩn bị hàng',
  SHIPPING: 'Xuất kho giao',
  DELIVERED: 'Đã giao hàng',
  DELIVERY_FAILED: 'Giao thất bại',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Hủy đơn',
};

/**
 * Kiểm tra bước chuyển trạng thái có bắt buộc nhập lý do hay không.
 * @param {string} fromStatus Trạng thái hiện tại của đơn.
 * @param {string} toStatus Trạng thái muốn chuyển tới.
 * @returns {boolean}
 */
export function needsTransitionReason(fromStatus, toStatus) {
  return (
    ['CANCELLED', 'DELIVERY_FAILED'].includes(toStatus) ||
    (toStatus === 'CANCELLED' && fromStatus === 'DELIVERY_FAILED')
  );
}

/**
 * Hộp thoại nhập lý do chuyển trạng thái đơn hàng (hủy đơn, giao thất bại)
 * và xác nhận hoàn hàng về kho khi hủy đơn giao thất bại.
 */
export function OrderTransitionModal({ transition, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState('');
  const [receivedBack, setReceivedBack] = useState(false);

  if (!transition) return null;

  const isFailedReturnCancel =
    transition.toStatus === 'CANCELLED' && transition.order.status === 'DELIVERY_FAILED';

  return (
    <div className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4">
      <form
        className="card bg-surface-container-lowest w-full max-w-md flex flex-col gap-gutter-md"
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm({
            id: transition.order.id,
            toStatus: transition.toStatus,
            reason,
            receivedBack,
          });
        }}
      >
        <h2 className="font-headline text-headline-sm m-0">
          {ORDER_ACTION_LABELS[transition.toStatus] || getStatusMeta(transition.toStatus).label} ({transition.order.code})
        </h2>
        <label className="flex flex-col gap-1.5 text-body-sm font-medium">
          <span>Lý do cập nhật <span className="text-error">*</span></span>
          <textarea
            className="input w-full h-24 py-2"
            required
            placeholder="Nhập lý do chi tiết..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        {isFailedReturnCancel && (
          <label className="flex items-start gap-2 cursor-pointer text-body-md">
            <input
              type="checkbox"
              checked={receivedBack}
              onChange={(e) => setReceivedBack(e.target.checked)}
              className="mt-1 accent-primary"
            />
            <span>Xác nhận hàng giao thất bại đã hoàn về kho nguyên vẹn và đủ điều kiện nhập lại tồn kho</span>
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Đóng
          </button>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Đang xử lý...' : 'Xác nhận'}
          </button>
        </div>
      </form>
    </div>
  );
}
