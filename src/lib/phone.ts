import { z } from 'zod';

/**
 * Normalises a Ghanaian (or international) phone number to E.164.
 * Accepts "024 810 3340", "0248103340", "233248103340", "+233 24 810 3340".
 * Returns null if it isn't a plausible number.
 */
export function normalizePhone(input: string): string | null {
  const raw = input.replace(/[\s\-().]/g, '');
  let digits: string;
  if (/^0\d{9}$/.test(raw))
    digits = '233' + raw.slice(1); // local Ghana format
  else if (/^\+\d{9,15}$/.test(raw)) digits = raw.slice(1);
  else if (/^233\d{9}$/.test(raw)) digits = raw;
  else return null;
  if (digits.startsWith('233') && digits.length !== 12) return null;
  return '+' + digits;
}

/** Zod field: validates and normalises a phone number to E.164. */
export const PhoneSchema = z.string().transform((val, ctx) => {
  const phone = normalizePhone(val);
  if (!phone) {
    ctx.addIssue({ code: 'custom', message: 'Invalid phone number' });
    return z.NEVER;
  }
  return phone;
});
