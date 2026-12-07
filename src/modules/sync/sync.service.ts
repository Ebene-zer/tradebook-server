import { prisma } from '../../lib/prisma.js';
import type { PushBody, PushEntity } from './sync.schemas.js';

/**
 * Pull: return every record (including soft-deleted tombstones) changed since `since`.
 * The client stores `serverTime` and sends it back as `since` next time.
 */
export async function pull(businessId: string, since?: Date) {
  const serverTime = new Date();
  const changed = since ? { updatedAt: { gt: since } } : {};
  const where = { businessId, ...changed };

  const [products, customers, sales, saleItems, stockMovements, creditTransactions, repayments] =
    await Promise.all([
      prisma.product.findMany({ where }),
      prisma.customer.findMany({ where }),
      prisma.sale.findMany({ where }),
      prisma.saleItem.findMany({ where: { sale: { businessId }, ...changed } }),
      prisma.stockMovement.findMany({ where }),
      prisma.creditTransaction.findMany({ where }),
      prisma.repayment.findMany({ where }),
    ]);

  return {
    serverTime: serverTime.toISOString(),
    changes: {
      products,
      customers,
      sales,
      saleItems,
      stockMovements,
      creditTransactions,
      repayments,
    },
  };
}

// Fields the client may never set via push.
const SERVER_FIELDS = ['businessId', 'createdAt', 'updatedAt', 'version', 'quantityOnHand'];

/**
 * Push descriptive records (products, customers) with optimistic versioning:
 * applied only if the client's `version` matches the server's; otherwise reported as a conflict
 * so the client can review it (FR-046/047). New ids are created.
 *
 * TODO: push sales / stock movements / repayments / SMS as idempotent operations logged in
 * SyncRecord (idempotencyKey), applied via the same domain services as the REST endpoints.
 */
export async function push(businessId: string, body: PushBody) {
  const result: Record<string, { applied: string[]; conflicts: string[]; rejected: string[] }> = {};

  await prisma.$transaction(async (tx) => {
    const delegates: Record<PushEntity, any> = { products: tx.product, customers: tx.customer };

    for (const [entity, records] of Object.entries(body.changes) as [
      PushEntity,
      NonNullable<PushBody['changes'][PushEntity]>,
    ][]) {
      const d = delegates[entity];
      const stats = {
        applied: [] as string[],
        conflicts: [] as string[],
        rejected: [] as string[],
      };

      for (const rec of records) {
        const { id, version, ...rest } = rec;
        const data = Object.fromEntries(
          Object.entries(rest).filter(([k]) => !SERVER_FIELDS.includes(k)),
        );
        const existing = await d.findUnique({ where: { id } });

        if (!existing) {
          await d.create({
            data: {
              ...data,
              id,
              businessId,
              ...(entity === 'products' && { quantityOnHand: data.openingQuantity ?? 0 }),
            },
          });
          stats.applied.push(id);
        } else if (existing.businessId !== businessId) {
          stats.rejected.push(id);
        } else if (existing.version !== version) {
          stats.conflicts.push(id); // client edited a stale copy
        } else {
          if (entity === 'products') delete data.openingQuantity;
          await d.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
          stats.applied.push(id);
        }
      }
      result[entity] = stats;
    }
  });

  return { serverTime: new Date().toISOString(), result };
}
