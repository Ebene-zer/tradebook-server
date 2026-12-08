import { Router } from 'express';
import type { ZodObject } from 'zod';
import { z } from 'zod';
import { currentBusinessId, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from './errors.js';

/** Minimal delegate shape shared by Prisma model delegates we expose. */
type Delegate = Record<
  'findMany' | 'findFirst' | 'create' | 'update' | 'updateMany',
  (args: any) => Promise<any>
>;

const IdParams = z.object({ id: z.uuid() });

export interface CrudOptions {
  /** Transform validated create data (e.g. derive server-managed fields). */
  onCreate?: (data: Record<string, any>) => Record<string, any>;
  /** Fields that may be set on create but never changed afterwards. */
  immutableOnUpdate?: string[];
  /** Enrich list results (e.g. add computed balances). */
  decorateList?: (items: any[], businessId: string) => Promise<any[]>;
}

/**
 * Builds standard REST routes for a business-owned, soft-deletable descriptive record
 * (products, customers). Do NOT use for financial/inventory records — those are append-only.
 * Clients send their own UUID `id` on create, so offline-created records keep the same id.
 */
export function crudRouter(delegate: Delegate, schema: ZodObject, opts: CrudOptions = {}) {
  const router = Router();
  router.use(requireAuth);

  const CreateSchema = schema.extend({ id: z.uuid() });
  const UpdateSchema = schema
    .omit(Object.fromEntries((opts.immutableOnUpdate ?? []).map((k) => [k, true])) as any)
    .partial();

  router.get('/', async (req, res) => {
    const items = await delegate.findMany({
      where: { businessId: currentBusinessId(req), deletedAt: null },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(opts.decorateList ? await opts.decorateList(items, currentBusinessId(req)) : items);
  });

  router.get('/:id', validate(IdParams, 'params'), async (req, res) => {
    const item = await delegate.findFirst({
      where: { id: res.locals.params.id, businessId: currentBusinessId(req), deletedAt: null },
    });
    if (!item) throw AppError.notFound();
    res.json(item);
  });

  router.post('/', validate(CreateSchema), async (req, res) => {
    const item = await delegate.create({
      data: {
        ...(opts.onCreate?.(res.locals.body) ?? res.locals.body),
        businessId: currentBusinessId(req),
      },
    });
    res.status(201).json(item);
  });

  router.patch('/:id', validate(IdParams, 'params'), validate(UpdateSchema), async (req, res) => {
    const { count } = await delegate.updateMany({
      where: { id: res.locals.params.id, businessId: currentBusinessId(req), deletedAt: null },
      data: { ...res.locals.body, version: { increment: 1 } },
    });
    if (!count) throw AppError.notFound();
    res.json(await delegate.findFirst({ where: { id: res.locals.params.id } }));
  });

  router.delete('/:id', validate(IdParams, 'params'), async (req, res) => {
    const { count } = await delegate.updateMany({
      where: { id: res.locals.params.id, businessId: currentBusinessId(req), deletedAt: null },
      data: { deletedAt: new Date(), isActive: false, version: { increment: 1 } },
    });
    if (!count) throw AppError.notFound();
    res.status(204).end();
  });

  return router;
}
