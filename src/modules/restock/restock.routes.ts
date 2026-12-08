import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { currentBusinessId, requireAuth } from '../../middleware/auth.js';

export const restockRouter = Router();
restockRouter.use(requireAuth);

const DAYS = 7;

/**
 * Rule-based restock suggestions from the last 7 days of sales (FR-055/056).
 * Suggestions only — they never change stock or place orders (BR-010).
 */
restockRouter.get('/suggestions', async (req, res) => {
  const businessId = currentBusinessId(req);
  const since = new Date(Date.now() - DAYS * 864e5);

  const [products, sold] = await Promise.all([
    prisma.product.findMany({ where: { businessId, deletedAt: null, isActive: true } }),
    prisma.saleItem.groupBy({
      by: ['productId'],
      where: { sale: { businessId, status: 'COMPLETED', saleDate: { gte: since } } },
      _sum: { quantity: true },
    }),
  ]);
  const soldById = new Map(sold.map((s) => [s.productId, Number(s._sum.quantity ?? 0)]));

  const suggestions = products.flatMap((p) => {
    const qty = Number(p.quantityOnHand);
    const threshold = Number(p.lowStockThreshold ?? 0);
    const soldQty = soldById.get(p.id) ?? 0;
    const perDay = soldQty / DAYS;
    const daysLeft = perDay > 0 ? qty / perDay : Infinity;

    if (qty > threshold && daysLeft >= 3) return [];

    const target = Math.max(Math.ceil(perDay * DAYS), threshold * 2, 1);
    const suggestedQuantity = Math.max(1, Math.ceil(target - qty));
    const reason =
      soldQty > 0
        ? `You sold ${soldQty} ${p.unit} in the last ${DAYS} days.` +
          (Number.isFinite(daysLeft)
            ? ` Current stock may last about ${Math.max(0, Math.floor(daysLeft))} day(s).`
            : '') +
          ` ${suggestedQuantity} more covers about a week.`
        : `Stock (${qty}) is at or below your minimum of ${threshold}.`;

    return [
      {
        productId: p.id,
        productName: p.name,
        unit: p.unit,
        quantityOnHand: qty,
        soldLast7Days: soldQty,
        perDay: Math.round(perDay * 10) / 10,
        suggestedQuantity,
        explanation: reason,
      },
    ];
  });

  res.json(suggestions.sort((a, b) => a.quantityOnHand - b.quantityOnHand));
});
