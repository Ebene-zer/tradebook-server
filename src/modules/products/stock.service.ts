import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { D, isUniqueViolation } from '../../lib/money.js';

export interface StockInput {
  id: string;
  type: 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT';
  /** Positive for STOCK_IN/STOCK_OUT; signed for ADJUSTMENT. */
  quantity: number;
  reason?: string;
  movementDate?: Date;
}

/**
 * Records a stock movement and updates the cached quantity atomically (FR-007/008).
 * Rejects reductions that would make stock negative (FR-011). Idempotent on `id`.
 */
export async function recordMovement(businessId: string, productId: string, input: StockInput) {
  const existing = await prisma.stockMovement.findUnique({ where: { id: input.id } });
  if (existing) {
    if (existing.businessId !== businessId) throw AppError.conflict('Movement id already in use');
    return { movement: existing, created: false };
  }

  const delta =
    input.type === 'STOCK_IN'
      ? D(input.quantity).abs()
      : input.type === 'STOCK_OUT'
        ? D(input.quantity).abs().neg()
        : D(input.quantity);
  if (delta.eq(0)) throw AppError.badRequest('Quantity must not be zero');

  try {
    const movement = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: productId, businessId, deletedAt: null },
      });
      if (!product) throw AppError.notFound('Product not found');

      const { count } = await tx.product.updateMany({
        where: {
          id: productId,
          ...(delta.lt(0) && { quantityOnHand: { gte: delta.neg() } }),
        },
        data: { quantityOnHand: { increment: delta } },
      });
      if (!count) {
        throw AppError.badRequest(
          `Only ${product.quantityOnHand.toString()} ${product.unit} of ${product.name} in stock`,
        );
      }

      return tx.stockMovement.create({
        data: {
          id: input.id,
          businessId,
          productId,
          type: input.type,
          quantity: delta,
          reason: input.reason,
          movementDate: input.movementDate ?? new Date(),
        },
      });
    });
    return { movement, created: true };
  } catch (err) {
    if (isUniqueViolation(err)) {
      const movement = await prisma.stockMovement.findUnique({ where: { id: input.id } });
      if (movement?.businessId === businessId) return { movement, created: false };
    }
    throw err;
  }
}

export function listMovements(businessId: string, productId: string) {
  return prisma.stockMovement.findMany({
    where: { businessId, productId },
    orderBy: { movementDate: 'desc' },
    take: 200,
  });
}
