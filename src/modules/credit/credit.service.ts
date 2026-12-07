import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';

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
  });
  return rows.map((r) => ({
    customerId: r.customerId,
    balance: Number(r._sum.outstandingBalance ?? 0),
  }));
}
