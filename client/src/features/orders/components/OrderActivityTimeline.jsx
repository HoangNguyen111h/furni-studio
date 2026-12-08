import { formatVnd } from '../../../services/api.js';
import { getStatusMeta, ORDER_STATUS_META, RETURN_STATUS_META } from '../orderLabels.js';

const REFUND_EVENTS = {
  CREATED: { label: 'Đã lập khoản hoàn', badgeClass: 'bg-warning-container text-on-warning-container' },
  TRANSFER_RECORDED: { label: 'Đã ghi nhận chuyển khoản', badgeClass: 'bg-secondary-container text-on-secondary-container' },
  COMPLETED: { label: 'Hoàn tiền thành công', badgeClass: 'bg-success-container text-on-success-container' },
};

/** Dòng thời gian ghi nhận các mốc trạng thái đơn hàng, trả hàng và hoàn tiền. */
export function OrderActivityTimeline({ activity = [], showActor = false }) {
  return (
    <div className="flex flex-col gap-2">
      {activity.map((entry, index) => {
        const meta =
          entry.kind === 'RETURN'
            ? getStatusMeta(entry.status, RETURN_STATUS_META)
            : entry.kind === 'REFUND'
              ? REFUND_EVENTS[entry.status] || getStatusMeta(entry.status)
              : getStatusMeta(entry.status || entry.to_status, ORDER_STATUS_META);
        const date = new Date(entry.created_at);
        return (
          <div
            key={`${entry.kind || 'ORDER'}-${entry.reference_id || index}-${entry.status || entry.to_status}-${index}`}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant last:border-b-0 pb-2 last:pb-0 text-body-md"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${meta.badgeClass}`}>
                {meta.label}
              </span>
              {entry.kind === 'RETURN' && (
                <span className="text-on-surface-variant">Yêu cầu trả hàng #{entry.reference_id}</span>
              )}
              {entry.kind === 'REFUND' && (
                <span className="text-on-surface-variant">
                  Khoản hoàn #{entry.reference_id} · {formatVnd(entry.amount)}
                </span>
              )}
              {entry.reason && <span className="text-on-surface-variant">{entry.reason}</span>}
              {showActor && entry.actor_name && (
                <span className="text-body-sm text-on-surface-variant">({entry.actor_name})</span>
              )}
            </div>
            <time dateTime={date.toISOString()} className="text-body-sm text-on-surface-variant tabular-nums">
              {date.toLocaleString('vi-VN')}
            </time>
          </div>
        );
      })}
    </div>
  );
}
