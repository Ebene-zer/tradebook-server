import { randomUUID } from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { D, isUniqueViolation, money } from '../../lib/money.js';
import type { CreateCreditInput, CreateRepaymentInput } from './credit.schemas.js';

export function list(businessId: string, filter: { customerId?: string; status?: any }) {
  return prisma.creditTransaction.findMany({
    where: { businessId, ...filter },
    orderBy: { transactionDate: 'desc' },
  });
}

export async function get(businessId: string, id: string) {
  const credit = await prisma.creditTransaction.findFirst({
    where: { id, businessId },
    include: { repayments: { orderBy: { paymentDate: 'asc' } } },
  });
  if (!credit) throw AppError.notFound();
  return credit;
}

/** Total outstanding balance per customer (FR-022, FR-028). */
export async function balances(businessId: string) {
  const rows = await prisma.creditTransaction.groupBy({
    by: ['customerId'],
    where: { businessId, status: { not: 'PAID' } },
    _sum: { outstandingBalance: true },
    _count: true,
  });
  return rows.map((r) => ({
    customerId: r.customerId,
    balance: Number(r._sum.outstandingBalance ?? 0),
    openCredits: r._count,
  }));
}

async function assertCustomer(businessId: string, customerId: string) {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, businessId, deletedAt: null },
  });
  if (!customer) throw AppError.badRequest('Unknown customer');
  return customer;
}

/** Records credit not linked to a sale (e.g. opening balance). Idempotent on `id`. */
export async function createCredit(businessId: string, input: CreateCreditInput) {
  const existing = await prisma.creditTransaction.findUnique({ where: { id: input.id } });
  if (existing) {
    if (existing.businessId !== businessId) throw AppError.conflict('Credit id already in use');
    return { credit: existing, created: false };
  }
  await assertCustomer(businessId, input.customerId);
  const amount = money(D(input.amount));
  try {
    const credit = await prisma.creditTransaction.create({
      data: {
        id: input.id,
        businessId,
        customerId: input.customerId,
        originalAmount: amount,
        outstandingBalance: amount,
        transactionDate: input.transactionDate ?? new Date(),
      },
    });
    return { credit, created: true };
  } catch (err) {
    if (isUniqueViolation(err)) return createCredit(businessId, input);
    throw err;
  }
}

/**
 * Records a customer payment (FR-029). It is applied to the customer's oldest outstanding
 * credits first, updating each balance and status (FR-030, BR-003/005), and may not exceed
 * what they owe (FR-031). Idempotent on `id` (the first repayment row carries it).
 */
export async function createRepayment(businessId: string, input: CreateRepaymentInput) {
  const existing = await prisma.repayment.findUnique({ where: { id: input.id } });
  if (existing) {
    if (existing.businessId !== businessId) throw AppError.conflict('Repayment id already in use');
    return { result: await summary(businessId, input.customerId), created: false };
  }
  await assertCustomer(businessId, input.customerId);

  const paymentDate = input.paymentDate ?? new Date();
  try {
    await prisma.$transaction(async (tx) => {
      const credits = await tx.creditTransaction.findMany({
        where: { businessId, customerId: input.customerId, status: { not: 'PAID' } },
        orderBy: { transactionDate: 'asc' },
      });
      const owed = credits.reduce((s, c) => s.add(c.outstandingBalance), D(0));
      let remaining = money(D(input.amount));
      if (owed.eq(0)) throw AppError.badRequest('This customer has no outstanding credit');
      if (remaining.gt(owed)) {
        throw AppError.badRequest(`Payment is more than the balance owed (GH₵ ${owed.toFixed(2)})`);
      }

      let first = true;
      for (const credit of credits) {
        if (remaining.lte(0)) break;
        const applied = remaining.gt(credit.outstandingBalance)
          ? credit.outstandingBalance
          : remaining;
        const nextBalance = credit.outstandingBalance.sub(applied);
        await tx.repayment.create({
          data: {
            id: first ? input.id : randomUUID(),
            businessId,
            creditTransactionId: credit.id,
            amount: applied,
            note: input.note,
            paymentDate,
          },
        });
        await tx.creditTransaction.update({
          where: { id: credit.id },
          data: {
            outstandingBalance: nextBalance,
            status: nextBalance.eq(0) ? 'PAID' : 'PARTIALLY_PAID',
          },
        });
        remaining = remaining.sub(applied);
        first = false;
      }
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return { result: await summary(businessId, input.customerId), created: false };
    }
    throw err;
  }
  return { result: await summary(businessId, input.customerId), created: true };
}

async function summary(businessId: string, customerId: string) {
  const agg = await prisma.creditTransaction.aggregate({
    where: { businessId, customerId, status: { not: 'PAID' } },
    _sum: { outstandingBalance: true },
  });
  return { customerId, balance: Number(agg._sum.outstandingBalance ?? 0) };
}
