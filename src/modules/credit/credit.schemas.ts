import { z } from 'zod';

export const CreditListQuerySchema = z.object({
  customerId: z.uuid().optional(),
  status: z.enum(['OUTSTANDING', 'PARTIALLY_PAID', 'PAID']).optional(),
});
