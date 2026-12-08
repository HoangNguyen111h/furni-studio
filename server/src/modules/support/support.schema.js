import { z } from 'zod';

/**
 * Schema tạo yêu cầu hỗ trợ mới từ khách hàng.
 * Nếu loại yêu cầu là REFUND_ISSUE (khiếu nại hoàn tiền), bắt buộc có `refundId` hợp lệ
 * và mô tả chi tiết tối thiểu 10 ký tự.
 */
export const createSupportSchema = z
  .object({
    type: z.enum(['SIZE_ADVICE', 'ORDER_ISSUE', 'REFUND_ISSUE', 'TECH_SUPPORT', 'OTHER']),
    subject: z.string().min(3).max(150),
    description: z.string().min(5),
    variantId: z.string().optional(),
    orderId: z.string().optional(),
    refundId: z.string().optional(),
    visualizationId: z.string().optional(),
    sharedImageConsent: z.boolean().optional(),
  })
  .superRefine((value, context) => {
    const missingRefundRef =
      !/^\d+$/.test(value.refundId || '') || value.description.trim().length < 10;

    if (value.type === 'REFUND_ISSUE' && missingRefundRef) {
      context.addIssue({
        code: 'custom',
        path: ['refundId'],
        message: 'Select a completed refund and describe the issue (at least 10 characters)',
      });
    }
  });

/** Schema gửi tin nhắn phản hồi trong hội thoại hỗ trợ. */
export const supportMessageSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

/** Schema cập nhật trạng thái xử lý yêu cầu hỗ trợ phía quản trị. */
export const adminUpdateSupportSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'CLOSED']),
});

/** Schema gửi đánh giá sản phẩm sau khi đơn hàng hoàn tất. */
export const createReviewSchema = z.object({
  orderItemId: z.string(),
  rating: z.number().int().min(1).max(5),
  content: z.string().trim().min(10).max(2000),
});

/** Schema duyệt/từ chối và phản hồi đánh giá từ nhân viên/quản trị viên. */
export const adminUpdateReviewSchema = z.object({
  status: z.enum(['PUBLISHED', 'REJECTED']),
  staffReply: z.string().max(2000).optional(),
});
