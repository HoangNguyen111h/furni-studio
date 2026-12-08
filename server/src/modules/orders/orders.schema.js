import { z } from 'zod';

/**
 * Schema kiểm tra dữ liệu tạo đơn hàng mới từ khách hàng.
 */
export const createOrderSchema = z.object({
  addressId: z.string(),
  paymentMethod: z.enum(['COD', 'ONLINE']),
  shippingMethod: z.enum(['STANDARD', 'EXPRESS']).default('STANDARD'),
  couponCode: z.string().optional(),
  expectedTotal: z.string().regex(/^\d+$/).optional(),
  deliveryCoords: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .optional(),
  items: z
    .array(
      z.object({
        variantId: z.string(),
        quantity: z.number().int().min(1).max(100),
        aiSessionId: z.string().optional(),
        visualizationId: z.string().optional(),
      })
    )
    .min(1)
    .superRefine((items, ctx) => {
      // Tránh tách cùng một biến thể thành nhiều dòng gây sai lệch giữ chỗ tồn kho
      if (new Set(items.map((item) => item.variantId)).size !== items.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Duplicate variant in order' });
      }
    }),
});

/**
 * Schema kiểm tra dữ liệu cập nhật trạng thái đơn hàng từ quản trị viên.
 */
export const updateOrderStatusSchema = z.object({
  toStatus: z.enum([
    'CONFIRMED',
    'PREPARING',
    'SHIPPING',
    'DELIVERED',
    'DELIVERY_FAILED',
    'COMPLETED',
    'CANCELLED',
  ]),
  reason: z.string().optional(),
  receivedBack: z.boolean().optional(),
});

/**
 * Schema kiểm tra thông tin vận chuyển cập nhật cho đơn hàng.
 */
export const updateShipmentSchema = z.object({
  carrier: z.string().trim().min(2).max(150),
  trackingCode: z.string().trim().min(3).max(64),
});

/**
 * Schema kiểm tra dữ liệu tạo yêu cầu trả hàng từ khách hàng.
 */
export const createReturnSchema = z
  .object({
    orderId: z.string(),
    reasonCategory: z.enum(['DAMAGED', 'DEFECTIVE', 'NOT_AS_DESCRIBED', 'CHANGED_MIND', 'OTHER']),
    acceptedFeePercent: z.number().min(0).max(100).optional(),
    feeAccepted: z.boolean().default(false),
    reason: z.string().trim().max(2000).default(''),
    refundBank: z.object({
      bankName: z.string().trim().min(2).max(150),
      accountNumber: z.string().regex(/^\d{6,25}$/),
      accountHolder: z.string().trim().min(2).max(150),
    }),
    items: z
      .array(
        z.object({
          orderItemId: z.string(),
          quantity: z.number().int().min(1),
        })
      )
      .min(1),
  })
  .superRefine((value, context) => {
    if (value.reasonCategory === 'OTHER' && value.reason.length < 10) {
      context.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'Vui lòng mô tả lý do khác (ít nhất 10 ký tự)',
      });
    }
  });

/**
 * Schema kiểm tra dữ liệu cập nhật trạng thái xử lý yêu cầu trả hàng.
 */
export const updateReturnStatusSchema = z.object({
  status: z.enum([
    'APPROVED',
    'REJECTED',
    'PICKUP_REQUESTED',
    'PICKUP_FAILED',
    'PICKED_UP',
    'RECEIVED',
    'RESOLVED',
  ]),
  carrier: z.string().trim().min(2).max(150).optional(),
  trackingCode: z.string().trim().min(4).max(150).optional(),
  reasonCode: z.enum(['STORE_FAULT', 'CUSTOMER_REASON']).optional(),
  note: z.string().trim().max(2000).optional(),
  restock: z
    .array(
      z.object({
        orderItemId: z.string(),
        quantity: z.number().int().nonnegative(),
      })
    )
    .optional(),
});
