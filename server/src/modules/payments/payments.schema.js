import { z } from 'zod';

export const confirmRefundSchema = z.object({
  externalRef: z.string().trim().min(4).max(150),
});
