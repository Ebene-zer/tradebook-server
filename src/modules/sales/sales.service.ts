import { randomUUID } from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { D, isUniqueViolation, money } from '../../lib/money.js';
import type { CreateSaleInput } from './sales.schemas.js';

export const saleInclude = {
  items: { include: { product: { select: { name: true, unit: true } } } },
  customer: { select: { id: true, name: true } },
  creditTransaction: true,
} as const;

async function findExisting(businessId: string, id: string) {
  const sale = await prisma.sale.findUnique({ where: { id }, include: saleInclude });
  if (sale && sale.businessId !== businessId) throw AppError.conflict('Sale id already in use');
  return sale;
}

/**
 * Records a sale as one logical transaction (BR-007): sale + items + stock deductions
 * (FR-015) + credit for any unpaid amount (FR-023). Prices come from the server's product
 * records (FR-013). Idempotent on `id`: retrying returns the original sale.
 */
export async function createSale(businessId: string, input: CreateSaleInput) {
  const existing = await findExisting(businessId, input.id);
  if (existing) return { sale: existing, created: false };

  const saleDate = input.saleDate ?? new Date();

  try {
    await prisma.$transaction(async (tx) => {
      if (input.customerId) {
        const customer = await tx.customer.findFirst({
          where: { id: input.customerId, businessId, deletedAt: null },
        });
        if (!customer) throw AppError.badRequest('Unknown customer');
      }

      const ids = input.items.map((i) => i.productId);
      const products = await tx.product.findMany({
        where: { id: { in: ids }, businessId, deletedAt: null, isActive: true },
      });
      if (products.length !== ids.length) throw AppError.badRequest('Unknown or inactive product');
      const byId = new Map(products.map((p) => [p.id, p]));

      const lines = input.items.map((item) => {
        const product = byId.get(item.productId)!;
        const quantity = D(item.quantity);
        if (quantity.gt(product.quantityOnHand)) {
          throw AppError.badRequest(
            `Not enough stock for ${product.name} (${product.quantityOnHand.toString()} left)`,
          );
        }
        return {
          product,
          quantity,
          unitPrice: product.sellingPrice,
          lineTotal: money(product.sellingPrice.mul(quantity)),
        };
      });

      const total = lines.reduce((sum, l) => sum.add(l.lineTotal), D(0));
      const amountPaid = money(D(input.amountPaid)).gt(total) ? total : money(D(input.amountPaid));
      const creditAmount = total.sub(amountPaid);

      if (creditAmount.gt(0) && !input.customerId) {
        throw AppError.badRequest('Choose a customer for credit or part-paid sales');
      }

      await tx.sale.create({
        data: {
          id: input.id,
          businessId,
          customerId: input.customerId,
          totalAmount: total,
          amountPaid,
          creditAmount,
          paymentStatus: creditAmount.eq(0) ? 'PAID' : amountPaid.eq(0) ? 'CREDIT' : 'PARTIAL',
          saleDate,
        },
      });

      for (const line of lines) {
        const saleItem = await tx.saleItem.create({
          data: {
            id: randomUUID(),
            saleId: input.id,
            productId: line.product.id,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            lineTotal: line.lineTotal,
          },
        });
        await tx.stockMovement.create({
          data: {
            id: randomUUID(),
            businessId,
            productId: line.product.id,
            saleItemId: saleItem.id,
            type: 'SALE',
            quantity: line.quantity.neg(),
            movementDate: saleDate,
          },
        });
        // Conditional decrement guards against concurrent sales driving stock negative (FR-011).
        const { count } = await tx.product.updateMany({
          where: { id: line.product.id, quantityOnHand: { gte: line.quantity } },
          data: { quantityOnHand: { decrement: line.quantity } },
        });
        if (!count) throw AppError.badRequest(`Not enough stock for ${line.product.name}`);
      }

      if (creditAmount.gt(0)) {
        await tx.creditTransaction.create({
          data: {
            id: randomUUID(),
            businessId,
            customerId: input.customerId!,
            saleId: input.id,
            originalAmount: creditAmount,
            outstandingBalance: creditAmount,
            transactionDate: saleDate,
          },
        });
      }
    });
  } catch (err) {
    // Two copies of the same queued sale raced; the other one won.
    if (isUniqueViolation(err)) {
      const sale = await findExisting(businessId, input.id);
      if (sale) return { sale, created: false };
    }
    throw err;
  }

  return { sale: (await findExisting(businessId, input.id))!, created: true };
}

export function listSales(businessId: string, range: { from?: Date; to?: Date }) {
  return prisma.sale.findMany({
    where: { businessId, saleDate: { gte: range.from, lte: range.to } },
    include: saleInclude,
    orderBy: { saleDate: 'desc' },
    take: 500,
  });
}
