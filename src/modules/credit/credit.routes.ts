import { Router } from 'express';
import { z } from 'zod';
import { currentBusinessId, requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { CreditListQuerySchema } from './credit.schemas.js';
import * as credit from './credit.service.js';

// Credit transactions are append-only: they are created by sales and changed only by
// repayments/adjustments, so there is no generic PATCH/DELETE.
// TODO: POST /:id/repayments (FR-029–031) and adjustments, updating balance + status atomically.
export const creditRouter = Router();
creditRouter.use(requireAuth);

creditRouter.get('/', validate(CreditListQuerySchema, 'query'), async (req, res) => {
  res.json(await credit.list(currentBusinessId(req), res.locals.query));
});

creditRouter.get('/summary/balances', async (req, res) => {
  res.json(await credit.balances(currentBusinessId(req)));
});

creditRouter.get('/:id', validate(z.object({ id: z.uuid() }), 'params'), async (req, res) => {
  res.json(await credit.get(currentBusinessId(req), res.locals.params.id));
});
