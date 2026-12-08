import { Router } from 'express';
import { z } from 'zod';
import { currentBusinessId, requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { queueReminder } from './sms.service.js';

export const smsRouter = Router();
smsRouter.use(requireAuth);

const ReminderSchema = z.object({
  customerId: z.uuid(),
  /** Client-generated; prevents duplicate SMS when the offline queue retries. */
  idempotencyKey: z.string().min(8).max(100),
});

smsRouter.post('/reminders', validate(ReminderSchema), async (req, res) => {
  const { customerId, idempotencyKey } = res.locals.body;
  const { sms, created } = await queueReminder(currentBusinessId(req), customerId, idempotencyKey);
  res.status(created ? 201 : 200).json(sms);
});
