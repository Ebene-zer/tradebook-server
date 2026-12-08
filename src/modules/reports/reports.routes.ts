import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { currentBusinessId, requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { saleInclude } from '../sales/sales.service.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

const RangeSchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

/**
 * Activity feed for the dashboard & sales report: sales and repayments in a date range
 * (FR-016–018, FR-032/033, FR-050/051). Defaults to the last 31 days.
 */
reportsRouter.get('/activity', validate(RangeSchema, 'query'), async (req, res) => {
  const businessId = currentBusinessId(req);
  const from = res.locals.query.from ?? new Date(Date.now() - 31 * 864e5);
  const to = res.locals.query.to;

  const [sales, repayments] = await Promise.all([
    prisma.sale.findMany({
      where: { businessId, saleDate: { gte: from, lte: to } },
      include: saleInclude,
      orderBy: { saleDate: 'desc' },
      take: 1000,
    }),
    prisma.repayment.findMany({
      where: { businessId, paymentDate: { gte: from, lte: to } },
      include: {
        creditTransaction: { select: { customer: { select: { id: true, name: true } } } },
      },
      orderBy: { paymentDate: 'desc' },
      take: 1000,
    }),
  ]);
  res.json({ from, to: to ?? new Date(), sales, repayments });
});
