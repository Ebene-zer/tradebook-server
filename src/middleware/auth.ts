import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors.js';
import { verifyToken } from '../lib/jwt.js';

declare module 'express-serve-static-core' {
  interface Request {
    userId?: string;
    businessId?: string;
  }
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw AppError.unauthorized('Missing bearer token');
  try {
    const { sub, bid } = verifyToken(header.slice(7));
    if (!sub || !bid) throw new Error('bad token');
    req.userId = sub;
    req.businessId = bid;
    next();
  } catch {
    throw AppError.unauthorized('Invalid or expired token');
  }
};

/** Use inside handlers behind `requireAuth`. */
export function currentUserId(req: { userId?: string }): string {
  if (!req.userId) throw AppError.unauthorized();
  return req.userId;
}

/** The business every record in this request is scoped to (FR-004). */
export function currentBusinessId(req: { businessId?: string }): string {
  if (!req.businessId) throw AppError.unauthorized();
  return req.businessId;
}
