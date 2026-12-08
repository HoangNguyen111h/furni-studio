import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { Errors } from '../../shared/errors.js';
import { withTransaction } from '../../shared/transaction.js';
import { audit } from '../../shared/audit.js';
import * as repo from './manualRefunds.repository.js';

/**
 * Lấy khóa AES-256 (32 byte hex) từ cấu hình để mã hóa/giải mã thông tin ngân hàng.
 */
function encryptionKey() {
  if (!/^[\da-f]{64}$/i.test(env.payment.bankDetailsEncryptionKey)) {
    throw Errors.internal('Bank account encryption key is not configured');
  }
  return Buffer.from(env.payment.bankDetailsEncryptionKey, 'hex');
}

/**
 * Mã hóa thông tin tài khoản ngân hàng bằng AES-256-GCM trước khi lưu vào cơ sở dữ liệu.
 */
export function encryptBankDetails(details) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const bytes = Buffer.concat([cipher.update(JSON.stringify(details), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), bytes].map((part) => part.toString('base64url')).join('.');
}

/**
 * Giải mã chuỗi AES-256-GCM chứa thông tin tài khoản ngân hàng.
 */
function decrypt(value) {
  const [nonce, tag, bytes] = value.split('.').map((part) => Buffer.from(part, 'base64url'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), nonce);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(bytes), decipher.final()]).toString('utf8'));
}

/** Lấy danh sách khoản hoàn tiền của khách hàng. */
export const customerRefunds = repo.listForCustomer;
/** Lấy danh sách khoản hoàn tiền cho nhân viên quản trị. */
export const staffRefunds = repo.listForStaff;

/**
 * Khách hàng cập nhật thông tin tài khoản ngân hàng nhận hoàn tiền
 * khi khoản hoàn còn ở trạng thái PENDING hoặc READY_TO_TRANSFER.
 */
export async function saveBankDetails(userId, refundId, details) {
  return withTransaction(async (conn) => {
    const row = await repo.lockForCustomer(conn, refundId, userId);
    if (!row) throw Errors.notFound('Refund not found');
    if (!['PENDING', 'READY_TO_TRANSFER'].includes(row.status)) {
      throw Errors.conflict('Bank details can no longer be changed');
    }
    const ciphertext = encryptBankDetails({
      bankName: details.bankName,
      accountNumber: details.accountNumber,
      accountHolder: details.accountHolder,
    });
    await conn.query(
      `UPDATE refunds
       SET bank_details_ciphertext = ?, bank_account_last4 = ?,
           bank_name = ?, beneficiary_name = ?, status = 'READY_TO_TRANSFER'
       WHERE id = ?`,
      [ciphertext, details.accountNumber.slice(-4), details.bankName, details.accountHolder, refundId]
    );
    return { id: refundId, status: 'READY_TO_TRANSFER' };
  });
}

/**
 * Giải mã thông tin ngân hàng của khoản hoàn tiền cho nhân viên xử lý
 * kèm dấu vân tay (SHA-256) và ghi nhận audit log bắt buộc.
 */
export async function getBankDetails(req, refundId) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      'SELECT bank_details_ciphertext, status FROM refunds WHERE id = ?',
      [refundId]
    );
    if (!rows.length) throw Errors.notFound('Refund not found');
    if (!rows[0].bank_details_ciphertext) {
      throw Errors.conflict('Bank details have not been provided');
    }
    if (rows[0].status === 'PENDING') {
      throw Errors.conflict('Refund is waiting for bank details');
    }
    const details = decrypt(rows[0].bank_details_ciphertext);
    await audit(conn, req, 'REFUND_BANK_DETAILS_VIEWED', 'refund', refundId, {});
    return {
      ...details,
      // Trả về hash của ciphertext để đảm bảo khi nhân viên bấm xác nhận chuyển khoản, khách không vừa đổi số tài khoản
      fingerprint: crypto.createHash('sha256').update(rows[0].bank_details_ciphertext).digest('hex'),
    };
  });
}

/**
 * Kiểm tra thông tin ngân hàng không bị khách hàng thay đổi giữa lúc nhân viên xem và lúc ghi nhận chuyển khoản.
 */
export function assertBankDetailsUnchanged(ciphertext, fingerprint) {
  if (crypto.createHash('sha256').update(ciphertext).digest('hex') !== fingerprint) {
    throw Errors.conflict('Customer changed bank details; reload before recording the transfer');
  }
}

/**
 * Khóa bản ghi hoàn tiền và ghi nhận đã chuyển khoản thủ công kèm mã giao dịch ngân hàng.
 */
export async function recordTransfer(req, refundId, bankReference, bankFingerprint) {
  return withTransaction(async (conn) => {
    const refund = await repo.lockForStaff(conn, refundId);
    if (!refund) throw Errors.notFound('Refund not found');
    return recordCompletedTransfer(conn, req, refund, bankReference, bankFingerprint);
  });
}

/**
 * Thực thi cập nhật trạng thái hoàn tất chuyển khoản (idempotent nếu trùng `bankReference`).
 */
export async function recordCompletedTransfer(conn, req, refund, bankReference, bankFingerprint) {
  if (refund.status === 'COMPLETED' && refund.external_ref === bankReference) {
    return { id: String(refund.id), status: 'COMPLETED', alreadyRecorded: true };
  }
  if (refund.status !== 'READY_TO_TRANSFER' || !refund.bank_details_ciphertext) {
    throw Errors.conflict('Refund is not ready for transfer');
  }
  assertBankDetailsUnchanged(refund.bank_details_ciphertext, bankFingerprint);
  await conn.query(
    'INSERT INTO refund_transfer_attempts (refund_id, actor_id, bank_reference) VALUES (?, ?, ?)',
    [refund.id, req.user.id, bankReference]
  );
  await conn.query(
    `UPDATE refunds
     SET status = 'COMPLETED', external_ref = ?,
         transfer_recorded_by = ?, transfer_recorded_at = NOW(3), refunded_at = NOW(3)
     WHERE id = ?`,
    [bankReference, req.user.id, refund.id]
  );
  return finishRefund(conn, req, refund, bankReference, 'REFUND_TRANSFER_COMPLETED');
}

/**
 * Đảm bảo khoản hoàn đang ở trạng thái TRANSFER_RECORDED trước khi đối soát.
 */
export function assertCanVerifyTransfer(refund) {
  if (refund.status !== 'TRANSFER_RECORDED') {
    throw Errors.conflict('Transfer has not been recorded');
  }
}

/**
 * Xác minh đối soát sao kê ngân hàng cho khoản hoàn tiền đã ghi nhận chuyển khoản.
 */
export async function verifyTransfer(req, refundId, statementReference) {
  return withTransaction(async (conn) => {
    const refund = await repo.lockForStaff(conn, refundId);
    if (!refund) throw Errors.notFound('Refund not found');
    assertCanVerifyTransfer(refund);
    return completeVerifiedRefund(conn, req, refund, statementReference);
  });
}

/**
 * Cập nhật thông tin xác minh sao kê và hoàn tất quy trình hoàn tiền.
 */
export async function completeVerifiedRefund(conn, req, refund, statementReference) {
  await conn.query(
    `UPDATE refunds
     SET status = 'COMPLETED', verification_reference = ?,
         verified_by = ?, verified_at = NOW(3), refunded_at = NOW(3)
     WHERE id = ?`,
    [statementReference, req.user.id, refund.id]
  );
  return finishRefund(conn, req, refund, statementReference, 'REFUND_TRANSFER_VERIFIED');
}

/**
 * Đồng bộ trạng thái yêu cầu trả hàng liên quan (nếu có), gửi thông báo cho khách và ghi audit log.
 */
async function finishRefund(conn, req, refund, reference, action) {
  if (refund.return_id) {
    const [resolved] = await conn.query(
      "UPDATE return_requests SET status = 'RESOLVED', resolved_at = NOW(3) WHERE id = ? AND status = 'RECEIVED'",
      [refund.return_id]
    );
    if (resolved.affectedRows) {
      await audit(conn, req, 'RETURN_STATUS', 'return', refund.return_id, {
        from: 'RECEIVED',
        to: 'RESOLVED',
      });
    }
  }
  await conn.query(
    `INSERT INTO notifications (user_id, type, title, body, order_id)
     SELECT o.user_id, 'ORDER_STATUS', ?, ?, o.id
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     WHERE p.id = ?`,
    [
      'Hoàn tiền thành công',
      `Khoản hoàn #${refund.id} đã được ghi nhận chuyển khoản. Nếu chưa nhận được tiền, vui lòng gửi khiếu nại trong đơn hàng.`,
      refund.payment_id,
    ]
  );
  await audit(conn, req, action, 'refund', refund.id, { bankReference: reference });
  return { id: String(refund.id), status: 'COMPLETED' };
}
