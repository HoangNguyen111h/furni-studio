import { z } from 'zod';

/** Schema tạo mới nhà cung cấp. */
export const supplierCreateSchema = z.object({
  name: z.string().min(1).max(150),
  contactName: z.string().max(150).optional(),
  phone: z.string().max(20).optional(),
  email: z.string().email().max(254).optional(),
  address: z.string().max(500).optional(),
});

/** Schema cập nhật thông tin nhà cung cấp. */
export const supplierPatchSchema = supplierCreateSchema.partial().extend({
  status: z.enum(['ACTIVE', 'HIDDEN']).optional(),
});

/** Schema tạo mới phiếu nhập/điều chỉnh/hoàn trả kho. */
export const stockDocumentCreateSchema = z
  .object({
    code: z.string().min(1).max(64),
    type: z.enum(['IMPORT', 'ADJUST', 'RETURN']),
    supplierId: z.string().optional(),
    note: z.string().optional(),
    items: z
      .array(
        z.object({
          variantId: z.string(),
          // Số lượng thay đổi phải khác 0 (dương khi nhập/tăng, âm khi giảm)
          quantityDelta: z.number().int().refine((n) => n !== 0),
          unitCost: z.number().int().nonnegative().default(0),
          note: z.string().optional(),
        })
      )
      .min(1),
  })
  // Phiếu điều chỉnh kho bắt buộc phải ghi rõ lý do trong ghi chú
  .refine((b) => b.type !== 'ADJUST' || (b.note && b.note.trim().length > 0), {
    message: 'Adjustment documents require a reason in note',
    path: ['note'],
  });

