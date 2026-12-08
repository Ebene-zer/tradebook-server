import { z } from 'zod';
import { PhoneSchema } from '../../lib/phone.js';

export const CustomerSchema = z.object({
  name: z.string().trim().min(1),
  phone: PhoneSchema.optional(),
  smsOptIn: z.boolean().default(true),
  isActive: z.boolean().default(true),
});
