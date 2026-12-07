import { z } from 'zod';

export const createSupportSchema = z.object({
  type: z.enum(['SIZE_ADVICE', 'ORDER_ISSUE', 'REFUND_ISSUE', 'TECH_SUPPORT', 'OTHER']),
  subject: z.string().min(3).max(150),
  description: z.string().min(5),
  variantId: z.string().optional(),
  orderId: z.string().optional(),
  refundId: z.string().optional(),
  visualizationId: z.string().optional(),
  sharedImageConsent: z.boolean().optional(),
}).superRefine((value, context) => {
  if (value.type === 'REFUND_ISSUE' && (!/^\d+$/.test(value.refundId || '') || value.description.trim().length < 10)) {
    context.addIssue({ code: 'custom', path: ['refundId'], message: 'Select a completed refund and describe the issue (at least 10 characters)' });
  }
});

export const supportMessageSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

export const adminUpdateSupportSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'CLOSED']),
});

export const createReviewSchema = z.object({
  orderItemId: z.string(),
  rating: z.number().int().min(1).max(5),
  content: z.string().trim().min(10).max(2000),
});

export const adminUpdateReviewSchema = z.object({
  status: z.enum(['PUBLISHED', 'REJECTED']),
  staffReply: z.string().max(2000).optional(),
});
