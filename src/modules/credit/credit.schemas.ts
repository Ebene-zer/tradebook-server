import { z } from 'zod';

export const CreditListQuerySchema = z.object({
  customerId: z.uuid().optional(),
  status: z.enum(['OUTSTANDING', 'PARTIALLY_PAID', 'PAID']).optional(),
});

/** Manual credit not tied to a sale, e.g. a customer's opening balance. */
export const CreateCreditSchema = z.object({
  id: z.uuid(),
  customerId: z.uuid(),
  amount: z.coerce.number().positive(),
  transactionDate: z.coerce.date().optional(),
});

/** A payment from a customer; applied to their oldest outstanding credit first. */
export const CreateRepaymentSchema = z.object({
  id: z.uuid(),
  customerId: z.uuid(),
  amount: z.coerce.number().positive('Repayment must be more than zero'),
  note: z.string().trim().max(200).optional(),
  paymentDate: z.coerce.date().optional(),
});

export type CreateCreditInput = z.infer<typeof CreateCreditSchema>;
export type CreateRepaymentInput = z.infer<typeof CreateRepaymentSchema>;
