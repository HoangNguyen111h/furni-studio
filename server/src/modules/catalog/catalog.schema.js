import { z } from 'zod';

/** Schema tạo mới thuộc tính danh mục (thương hiệu, phong cách, chất liệu...). */
export const attributeCreateSchema = z.object({
  name: z.string().min(1).max(150),
});

/** Schema tạo mới màu sắc kèm mã hex tùy chọn. */
export const colorCreateSchema = attributeCreateSchema.extend({
  hexCode: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
});

/** Schema cập nhật thuộc tính danh mục. */
export const attributePatchSchema = attributeCreateSchema.partial().extend({
  status: z.enum(['ACTIVE', 'HIDDEN']).optional(),
});

/** Schema cập nhật màu sắc. */
export const colorPatchSchema = colorCreateSchema.partial().extend({
  status: z.enum(['ACTIVE', 'HIDDEN']).optional(),
});

/** Schema tạo mới danh mục sản phẩm. */
export const categoryCreateSchema = z.object({
  parentId: z.string().optional(),
  name: z.string().min(1).max(150),
  slug: z.string().min(1).max(180),
});

/** Schema cập nhật danh mục sản phẩm. */
export const categoryPatchSchema = categoryCreateSchema
  .extend({
    parentId: z.string().nullable().optional(),
    status: z.enum(['ACTIVE', 'HIDDEN']).optional(),
  })
  .partial();

/** Schema tạo mới sản phẩm. */
export const productCreateSchema = z.object({
  categoryId: z.string(),
  brandId: z.string().nullable().optional(),
  brandName: z.string().trim().min(1).max(150).optional(),
  name: z.string().min(1).max(150),
  slug: z.string().min(1).max(180),
  description: z.string().min(1),
  roomType: z.string().min(1).max(64),
  warrantyMonths: z.number().int().min(0).default(12),
  assemblyRequired: z.boolean().default(false),
  styleIds: z.array(z.string()).optional(),
});

/** Schema cập nhật sản phẩm. */
export const productPatchSchema = productCreateSchema.partial().extend({
  status: z.enum(['DRAFT', 'ACTIVE', 'HIDDEN', 'DISCONTINUED']).optional(),
});

/** Schema cập nhật trạng thái hàng loạt cho sản phẩm. */
export const bulkProductStatusSchema = z.object({
  ids: z.array(z.string().regex(/^\d+$/)).min(1).max(100),
  status: z.enum(['ACTIVE', 'HIDDEN', 'DISCONTINUED']),
});

/** Schema cập nhật trạng thái hàng loạt cho danh mục hoặc thuộc tính. */
export const bulkAttributeStatusSchema = z.object({
  type: z.enum(['categories', 'brands', 'styles', 'colors', 'materials']),
  ids: z.array(z.string().regex(/^\d+$/)).min(1).max(100),
  status: z.enum(['ACTIVE', 'HIDDEN']),
});

/** Schema tạo mới biến thể (SKU) sản phẩm. */
export const variantCreateSchema = z.object({
  sku: z.string().trim().max(64).optional(),
  colorId: z.string(),
  materialId: z.string(),
  lengthCm: z.number().positive(),
  widthCm: z.number().positive(),
  heightCm: z.number().positive(),
  weightKg: z.number().positive().optional(),
  sellingPrice: z.number().int().nonnegative(),
});

/** Schema cập nhật biến thể (SKU) sản phẩm. */
export const variantPatchSchema = variantCreateSchema.partial().extend({
  status: z.enum(['ACTIVE', 'HIDDEN', 'DISCONTINUED']).optional(),
});

/** Schema danh sách dòng dữ liệu đã xem trước để nhập sản phẩm từ Excel. */
export const importRowsSchema = z.object({
  rows: z
    .array(
      z.object({
        // Dòng 1 là tiêu đề cột trong file Excel nên dữ liệu bắt đầu từ dòng 2
        row: z.number().int().min(2),
        fields: z.record(z.string().max(5000)),
      })
    )
    .min(1)
    .max(1000),
});

