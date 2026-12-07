import { z } from 'zod';

export const ProductSchema = z.object({
  name: z.string().trim().min(1),
  category: z.string().trim().optional(),
  unit: z.string().trim().default('pcs'),
  sellingPrice: z.coerce.number().nonnegative(),
  openingQuantity: z.coerce.number().nonnegative().default(0),
  lowStockThreshold: z.coerce.number().nonnegative().optional(),
  isActive: z.boolean().default(true),
});
