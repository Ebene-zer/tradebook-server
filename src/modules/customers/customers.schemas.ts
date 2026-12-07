import { z } from 'zod';

export const CustomerSchema = z.object({
  name: z.string().trim().min(1),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{9,15}$/, 'Invalid phone number')
    .optional(),
  smsOptIn: z.boolean().default(true),
  isActive: z.boolean().default(true),
});
