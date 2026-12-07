import { z } from 'zod';

export const addCartItemSchema = z.object({
  variantId: z.string(),
  quantity: z.number().int().min(1).max(100),
  aiSessionId: z.string().optional(),
  visualizationId: z.string().optional(),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(100),
});

export const addWishlistSchema = z.object({
  productId: z.string(),
});

export const checkoutQuoteSchema = z.object({
  items: z
    .array(z.object({ variantId: z.string(), quantity: z.number().int().min(1).max(100) }))
    .min(1)
    .superRefine((items, ctx) => {
      if (new Set(items.map((item) => item.variantId)).size !== items.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Duplicate variant in quote' });
      }
    }),
  couponCode: z.string().optional(),
  shippingMethod: z.enum(['STANDARD', 'EXPRESS']).default('STANDARD'),
  deliveryCoords: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .optional(),
});
