import { Router } from 'express';
import { currentBusinessId, requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { CreateSaleSchema, ListSalesQuerySchema } from './sales.schemas.js';
import * as sales from './sales.service.js';

export const salesRouter = Router();
salesRouter.use(requireAuth);

salesRouter.get('/', validate(ListSalesQuerySchema, 'query'), async (req, res) => {
  res.json(await sales.listSales(currentBusinessId(req), res.locals.query));
});

// 201 when created, 200 when the same id was already recorded (safe retry).
salesRouter.post('/', validate(CreateSaleSchema), async (req, res) => {
  const { sale, created } = await sales.createSale(currentBusinessId(req), res.locals.body);
  res.status(created ? 201 : 200).json(sale);
});
