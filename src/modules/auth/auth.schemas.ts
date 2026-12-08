import { z } from 'zod';
import { PhoneSchema } from '../../lib/phone.js';

const PinSchema = z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits');

/** Matches the "New Shop Setup" screen. */
export const RegisterSchema = z.object({
  phone: PhoneSchema,
  pin: PinSchema,
  shopName: z.string().trim().min(1),
  marketTown: z.string().trim().optional(),
  name: z.string().trim().optional(),
});

/** Matches the "Sign In" screen. */
export const LoginSchema = z.object({
  phone: PhoneSchema,
  pin: z.string().min(1),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
