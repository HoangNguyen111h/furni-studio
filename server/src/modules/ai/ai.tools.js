import { z } from 'zod';
import * as repo from './ai.repository.js';

const searchSchema = z.object({
  categoryId: z.string().nullable().optional(),
  variantIds: z.array(z.string()).min(1).max(30).optional(),
  category: z.string().max(80).nullable().optional(),
  keyword: z.string().max(80).nullable().optional(),
  preferWide: z.boolean().optional(),
  maxPrice: z.number().nonnegative().nullable().optional(),
  // Nullable fields are produced when the customer has not supplied a constraint.
  colors: z.array(z.string()).max(5).optional(),
  styles: z.array(z.string()).max(5).optional(),
  materials: z.array(z.string()).max(5).optional(),
  maxLengthCm: z.number().positive().nullable().optional(),
  maxWidthCm: z.number().positive().nullable().optional(),
  limit: z.number().int().min(1).max(30).default(10),
});

export async function searchProductsTool(rawArgs) {
  const args = searchSchema.parse(rawArgs || {});
  return repo.findAvailableProducts(args);
}

export async function getProductDetailsTool({ variantIds }) {
  const ids = z.array(z.string()).min(1).max(30).parse(variantIds);
  return repo.findProductDetails(ids);
}
