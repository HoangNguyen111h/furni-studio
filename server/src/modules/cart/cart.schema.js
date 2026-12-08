import { z } from 'zod';

/** Schema thêm sản phẩm vào giỏ hàng (kèm ngữ cảnh AI tư vấn nếu có). */
export const addCartItemSchema = z.object({
  variantId: z.string(),
  quantity: z.number().int().min(1).max(100),
  aiSessionId: z.string().optional(),
  visualizationId: z.string().optional(),
});

/** Schema cập nhật số lượng dòng giỏ hàng. */
export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(100),
});

/** Schema thêm sản phẩm vào danh sách yêu thích. */
export const addWishlistSchema = z.object({
  productId: z.string(),
});

/** Schema tính báo giá thanh toán (kiểm tra không trùng biến thể). */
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
