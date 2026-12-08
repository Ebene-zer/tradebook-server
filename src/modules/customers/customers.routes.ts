import { prisma } from '../../lib/prisma.js';
import { crudRouter } from '../../lib/crud.js';
import { balances } from '../credit/credit.service.js';
import { CustomerSchema } from './customers.schemas.js';

/** Customer list includes each customer's outstanding balance and last SMS reminder. */
export const customersRouter = crudRouter(prisma.customer, CustomerSchema, {
  decorateList: async (items, businessId) => {
    const [bal, sms] = await Promise.all([
      balances(businessId),
      prisma.smsNotification.groupBy({
        by: ['customerId'],
        where: { businessId },
        _max: { createdAt: true },
      }),
    ]);
    const balById = new Map(bal.map((b) => [b.customerId, b]));
    const smsById = new Map(sms.map((s) => [s.customerId, s._max.createdAt]));
    return items.map((c) => ({
      ...c,
      balance: balById.get(c.id)?.balance ?? 0,
      openCredits: balById.get(c.id)?.openCredits ?? 0,
      lastSmsAt: smsById.get(c.id) ?? null,
    }));
  },
});
