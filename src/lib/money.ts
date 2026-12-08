import { Prisma } from '../generated/prisma/client.js';

export type Dec = Prisma.Decimal;

/** Decimal helper: all money/quantity maths uses Decimal, never floats (NFR-019). */
export const D = (v: string | number | Prisma.Decimal) => new Prisma.Decimal(v);

/** Round money to 2 dp (half-up). */
export const money = (v: Prisma.Decimal) => v.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

/** True when a Prisma error is a unique-constraint violation (duplicate id / key). */
export const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
