import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { crudRouter } from '../../lib/crud.js';
import { currentBusinessId } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ProductSchema } from './products.schemas.js';
import * as stock from './stock.service.js';

// quantityOnHand is server-managed: set from openingQuantity on create, then only via stock movements.
export const productsRouter = crudRouter(prisma.product, ProductSchema, {
  onCreate: (data) => ({ ...data, quantityOnHand: data.openingQuantity ?? 0 }),
  immutableOnUpdate: ['openingQuantity'],
});

const ProductParams = z.object({ id: z.uuid() });

const StockMovementSchema = z.object({
  id: z.uuid(),
  type: z.enum(['STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT']),
  quantity: z.coerce.number().refine((n) => n !== 0, 'Quantity must not be zero'),
  reason: z.string().trim().max(200).optional(),
  movementDate: z.coerce.date().optional(),
});

productsRouter.get('/:id/stock', validate(ProductParams, 'params'), async (req, res) => {
  res.json(await stock.listMovements(currentBusinessId(req), res.locals.params.id));
});

productsRouter.post(
  '/:id/stock',
  validate(ProductParams, 'params'),
  validate(StockMovementSchema),
  async (req, res) => {
    const { movement, created } = await stock.recordMovement(
      currentBusinessId(req),
      res.locals.params.id,
      res.locals.body,
    );
    res.status(created ? 201 : 200).json(movement);
  },
);
