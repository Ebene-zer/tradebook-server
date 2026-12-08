import { Router } from 'express';
import { z } from 'zod';
import { currentBusinessId, requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  CreateCreditSchema,
  CreateRepaymentSchema,
  CreditListQuerySchema,
} from './credit.schemas.js';
import * as credit from './credit.service.js';

// Credit transactions are append-only: created by sales or as opening balances, and changed
// only by repayments. There is no generic PATCH/DELETE.
export const creditRouter = Router();
creditRouter.use(requireAuth);

creditRouter.get('/', validate(CreditListQuerySchema, 'query'), async (req, res) => {
  res.json(await credit.list(currentBusinessId(req), res.locals.query));
});

creditRouter.post('/', validate(CreateCreditSchema), async (req, res) => {
  const { credit: c, created } = await credit.createCredit(currentBusinessId(req), res.locals.body);
  res.status(created ? 201 : 200).json(c);
});

creditRouter.get('/summary/balances', async (req, res) => {
  res.json(await credit.balances(currentBusinessId(req)));
});

creditRouter.post('/repayments', validate(CreateRepaymentSchema), async (req, res) => {
  const { result, created } = await credit.createRepayment(currentBusinessId(req), res.locals.body);
  res.status(created ? 201 : 200).json(result);
});

creditRouter.get('/:id', validate(z.object({ id: z.uuid() }), 'params'), async (req, res) => {
  res.json(await credit.get(currentBusinessId(req), res.locals.params.id));
});
