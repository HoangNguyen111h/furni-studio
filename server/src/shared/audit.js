/**
 * Ghi nhận bản ghi audit log cho thao tác quan trọng trong hệ thống.
 */
export async function audit(conn, req, action, entityType, entityId, metadata = {}) {
  await conn.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata_redacted, request_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      req.user?.id || null,
      action,
      entityType,
      String(entityId),
      JSON.stringify(metadata),
      req.requestId,
    ],
  );
}
