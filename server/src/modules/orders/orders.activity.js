const RETURN_STATUSES = new Set([
  'APPROVED',
  'REJECTED',
  'PICKUP_REQUESTED',
  'PICKUP_FAILED',
  'PICKED_UP',
  'RECEIVED',
  'RESOLVED',
]);

/**
 * Giải mã metadata từ bản ghi audit log; trả về object rỗng nếu dữ liệu bị lỗi.
 */
function auditMetadata(value) {
  if (value && typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

/**
 * Tổng hợp dòng thời gian hoạt động của đơn hàng từ lịch sử trạng thái,
 * yêu cầu trả hàng, audit log và thông tin hoàn tiền, sắp xếp theo thời gian tăng dần.
 */
export function buildOrderActivity({ history, returns, refunds, returnAudit }) {
  const events = history.map((entry) => ({
    kind: 'ORDER',
    status: entry.to_status,
    created_at: entry.created_at,
    reason: entry.reason,
    actor_name: entry.actor_name,
  }));

  for (const request of returns) {
    events.push({
      kind: 'RETURN',
      status: 'REQUESTED',
      reference_id: String(request.id),
      created_at: request.created_at,
    });
  }

  for (const log of returnAudit) {
    const metadata = auditMetadata(log.metadata_redacted);
    const status = metadata.to;
    if (!RETURN_STATUSES.has(status)) continue;
    events.push({
      kind: 'RETURN',
      status,
      reference_id: String(log.entity_id),
      created_at: log.created_at,
      actor_name: log.actor_name,
      ...(status === 'PICKUP_FAILED' ? { reason: metadata.note } : {}),
    });
  }

  // Bù mốc trạng thái hiện tại của yêu cầu trả hàng nếu chưa có bản ghi audit tương ứng (ví dụ dữ liệu cũ)
  for (const request of returns) {
    const hasAuditForCurrentStatus = returnAudit.some(
      (log) =>
        String(log.entity_id) === String(request.id) &&
        auditMetadata(log.metadata_redacted).to === request.status
    );
    if (request.status === 'REQUESTED' || hasAuditForCurrentStatus) continue;
    if (request.updated_at) {
      events.push({
        kind: 'RETURN',
        status: request.status,
        reference_id: String(request.id),
        created_at: request.updated_at,
      });
    }
  }

  for (const refund of refunds) {
    const common = {
      kind: 'REFUND',
      reference_id: String(refund.id),
      amount: String(refund.amount),
    };
    events.push({ ...common, status: 'CREATED', created_at: refund.created_at });
    const completedAt = refund.verified_at || refund.refunded_at;
    // Chỉ hiển thị bước TRANSFER_RECORDED khi diễn ra trước thời điểm xác nhận hoàn tất
    if (
      refund.transfer_recorded_at &&
      (!completedAt || new Date(refund.transfer_recorded_at) < new Date(completedAt))
    ) {
      events.push({ ...common, status: 'TRANSFER_RECORDED', created_at: refund.transfer_recorded_at });
    }
    if (completedAt) {
      events.push({ ...common, status: 'COMPLETED', created_at: completedAt });
    }
  }

  return events.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
}
