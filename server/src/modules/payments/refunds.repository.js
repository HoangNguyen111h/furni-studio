import { Errors } from '../../shared/errors.js';

// The payment row serializes refund creation, including overlapping returns.
export async function createPendingRefund(conn, { paymentId, returnId = null, amount, reason, grossAmount = amount, feeAmount = 0, feeRateBps = 0, refundBank = null }) {
  const [payments] = await conn.query("SELECT amount FROM payments WHERE id = ? AND status = 'PAID' FOR UPDATE", [paymentId]);
  if (!payments.length) throw Errors.conflict('Only collected payments can be refunded');
  const [totals] = await conn.query('SELECT COALESCE(SUM(amount), 0) AS amount FROM refunds WHERE payment_id = ?', [paymentId]);
  if (BigInt(amount) <= 0n || BigInt(amount) + BigInt(totals[0].amount) > BigInt(payments[0].amount)) {
    throw Errors.conflict('Refund exceeds the amount collected');
  }
  if (returnId !== null) {
    const [existing] = await conn.query('SELECT id FROM refunds WHERE return_id = ? LIMIT 1', [returnId]);
    if (existing.length) throw Errors.conflict('Return refund already exists');
  }
  const [result] = await conn.query(
    "INSERT INTO refunds (payment_id, return_id, amount, gross_amount, fee_amount, fee_rate_bps, status, reason, bank_details_ciphertext, bank_name, bank_account_last4, beneficiary_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [paymentId, returnId, String(amount), String(grossAmount), String(feeAmount), feeRateBps,
      refundBank?.ciphertext ? 'READY_TO_TRANSFER' : 'PENDING', reason,
      refundBank?.ciphertext || null, refundBank?.bankName || null, refundBank?.accountLast4 || null, refundBank?.accountHolder || null]
  );
  return String(result.insertId);
}
