import { prisma } from '../../lib/prisma.js';
import { crudRouter } from '../../lib/crud.js';
import { ProductSchema } from './products.schemas.js';

// quantityOnHand is server-managed: set from openingQuantity on create, then only via stock movements.
// TODO: stock-in/stock-out endpoints that write StockMovement + update quantityOnHand atomically (FR-007/008/011).
export const productsRouter = crudRouter(prisma.product, ProductSchema, {
  onCreate: (data) => ({ ...data, quantityOnHand: data.openingQuantity ?? 0 }),
  immutableOnUpdate: ['openingQuantity'],
});
