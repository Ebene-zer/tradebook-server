import { randomUUID } from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { D } from '../../lib/money.js';

/**
 * Queues an SMS balance reminder (FR-034–040). The trader's explicit request is the
 * authorisation (FR-036). Idempotent on `idempotencyKey` so sync retries never double-send
 * (FR-039). Delivery is done by an SMS gateway worker — not connected yet, so reminders stay QUEUED.
 */
export async function queueReminder(
  businessId: string,
  customerId: string,
  idempotencyKey: string,
) {
  const existing = await prisma.smsNotification.findUnique({ where: { idempotencyKey } });
  if (existing) {
    if (existing.businessId !== businessId) throw AppError.conflict('Key already in use');
    return { sms: existing, created: false };
  }

  const [customer, business, agg] = await Promise.all([
    prisma.customer.findFirst({ where: { id: customerId, businessId, deletedAt: null } }),
    prisma.business.findUnique({ where: { id: businessId } }),
    prisma.creditTransaction.aggregate({
      where: { businessId, customerId, status: { not: 'PAID' } },
      _sum: { outstandingBalance: true },
    }),
  ]);
  if (!customer || !business) throw AppError.notFound('Customer not found');
  if (!customer.phone) throw AppError.badRequest(`${customer.name} has no phone number`);
  if (!customer.smsOptIn) throw AppError.badRequest(`${customer.name} has opted out of SMS`);
  const balance = agg._sum.outstandingBalance ?? D(0);
  if (balance.lte(0)) throw AppError.badRequest(`${customer.name} has no outstanding balance`);

  const message =
    `Hello ${customer.name}, this is a friendly reminder from ${business.name} ` +
    `that your outstanding balance is GH₵ ${balance.toFixed(2)}. Thank you.`;

  const sms = await prisma.smsNotification.create({
    data: {
      id: randomUUID(),
      businessId,
      customerId,
      idempotencyKey,
      phone: customer.phone,
      message,
      balanceAtSend: balance,
      authorizedAt: new Date(),
    },
  });
  return { sms, created: true };
}
