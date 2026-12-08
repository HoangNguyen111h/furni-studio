import { z } from 'zod';

/**
 * Schema hồ sơ nhu cầu tìm kiếm nội thất tích lũy qua các lượt hội thoại.
 */
export const criteriaSchema = z.object({
  categoryId: z.coerce.string().nullable().optional(),
  category: z.string().max(80).nullable().optional(),
  keyword: z.string().max(80).nullable().optional(),
  preferWide: z.preprocess((value) => value ?? false, z.boolean()),
  purpose: z.string().max(300).nullable().optional(),
  space: z.string().max(300).nullable().optional(),
  budgetStatus: z.preprocess((value) => value ?? 'UNKNOWN', z.enum(['UNKNOWN', 'KNOWN', 'FLEXIBLE'])),
  materials: z.preprocess((value) => value ?? [], z.array(z.string().max(40)).max(5)),
  maxPrice: z.coerce.number().int().positive().max(1_000_000_000_000).nullable().optional(),
  colors: z.preprocess((value) => value ?? [], z.array(z.string().max(40)).max(5)),
  styles: z.preprocess((value) => value ?? [], z.array(z.string().max(40)).max(5)),
  maxLengthCm: z.coerce.number().positive().max(10000).nullable().optional(),
  maxWidthCm: z.coerce.number().positive().max(10000).nullable().optional(),
});

/**
 * Schema kết quả phân tích ý định (bước 1) từ mô hình Gemini.
 */
export const interpretationSchema = z.object({
  intent: z.enum([
    'GREETING',
    'PRODUCT_SEARCH',
    'PRODUCT_QUESTION',
    'GENERAL_ADVICE',
    'OFF_TOPIC',
    'CLARIFY',
    'PURCHASE_GUIDANCE',
    'ORDER_SUPPORT',
    'CONTACT_SUPPORT',
  ]),
  criteria: criteriaSchema,
  question: z.string().max(800).nullable().optional(),
  nextStep: z.enum(['ASK', 'RECOMMEND', 'ANSWER']).default('ASK'),
  browseRequested: z.boolean().default(false),
  focusVariantIds: z.preprocess((value) => value ?? [], z.array(z.coerce.string()).max(10)),
  strategy: z.string().max(600).nullable().optional(),
  seekLowerPrice: z.preprocess((value) => value ?? false, z.boolean()),
  engagement: z.preprocess(
    (value) => value ?? 'OPEN',
    z.enum(['OPEN', 'HESITANT', 'SOFT_DECLINE', 'STOP'])
  ),
});

/**
 * Schema câu trả lời tư vấn và danh sách biến thể gợi ý (bước 2) từ mô hình Gemini.
 */
export const adviceSchema = z.object({
  message: z.string().min(1).max(2000),
  closing: z.preprocess((value) => value ?? '', z.string().max(600)),
  recommendedVariantIds: z.preprocess((value) => value ?? [], z.array(z.coerce.string()).max(10)),
  reasons: z.preprocess((value) => value ?? {}, z.record(z.string().max(600))),
});
