import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

/**
 * A 4-digit PIN has only 10,000 combinations, so login attempts must be throttled.
 * Limits per phone number (falls back to IP) to stop brute-forcing a single account.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? 1000 : 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => {
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
    return phone ? `phone:${phone}` : `ip:${req.ip}`;
  },
  // Only count failures; successful logins don't use up attempts.
  skipSuccessfulRequests: true,
  message: {
    error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Try again in 15 minutes.' },
  },
});
