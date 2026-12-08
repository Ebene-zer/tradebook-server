import { z } from 'zod';

export const CreateSaleSchema = z
  .object({
    /** Client-generated id: makes retries from the offline queue idempotent (FR-048). */
    id: z.uuid(),
    customerId: z.uuid().optional(),
    items: z
      .array(z.object({ productId: z.uuid(), quantity: z.coerce.number().positive() }))
      .min(1, 'A sale needs at least one item'),
    amountPaid: z.coerce.number().nonnegative(),
    saleDate: z.coerce.date().optional(),
  })
  .refine((s) => new Set(s.items.map((i) => i.productId)).size === s.items.length, {
    message: 'Each product may appear only once per sale',
    path: ['items'],
  });

export const ListSalesQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export type CreateSaleInput = z.infer<typeof CreateSaleSchema>;
