import { z } from 'zod';

/**
 * Schema kiểm tra mã tham chiếu giao dịch hoàn tiền từ bên ngoài.
 */
export const confirmRefundSchema = z.object({
  externalRef: z.string().trim().min(4).max(150),
});
