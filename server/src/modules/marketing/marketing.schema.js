import { z } from 'zod';

export const createCouponSchema = z
  .object({
    code: z.string().min(2).max(64),
    discountType: z.enum(['PERCENT', 'FIXED']),
    applyTo: z.enum(['ORDER', 'SHIPPING']).default('ORDER'),
    discountValue: z.number().positive().safe(),
    maxDiscount: z.number().int().nonnegative().optional(),
    minOrderValue: z.number().int().nonnegative().default(0),
    usageLimit: z.number().int().positive().optional(),
    perUserLimit: z.number().int().positive().default(1),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  })
  .superRefine((b, ctx) => {
    if ((b.discountType === 'PERCENT' && b.discountValue > 100) || (b.discountType === 'FIXED' && !Number.isInteger(b.discountValue))) {
      ctx.addIssue({ code: 'custom', message: 'Invalid discount value' });
    }
    if (new Date(b.endsAt) <= new Date(b.startsAt)) {
      ctx.addIssue({ code: 'custom', message: 'Voucher end must be after start' });
    }
  });

export const patchCouponSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

export const createBannerSchema = z.object({
  mediaId: z.string().optional(),
  title: z.string().trim().min(2).max(150),
  targetUrl: z.string().url().refine((url) => /^https?:\/\//i.test(url)).optional(),
  sortOrder: z.coerce.number().int().default(0),
});

export const patchBannerSchema = z.object({
  title: z.string().trim().min(2).max(150).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  sortOrder: z.number().int().optional(),
});

export const createCollectionSchema = z.object({
  name: z.string().trim().min(2).max(150),
  slug: z.string().regex(/^[a-z0-9-]{2,180}$/),
  description: z.string().max(2000).optional(),
});

export const patchCollectionSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const collectionProductSchema = z.object({
  productId: z.string(),
});
