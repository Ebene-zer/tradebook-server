import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { PhoneSchema } from '../../lib/phone.js';
import { currentBusinessId, requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';

/** The trader's business profile (FR-003). */
export const businessRouter = Router();
businessRouter.use(requireAuth);

const UpdateBusinessSchema = z.object({
  name: z.string().trim().min(1).optional(),
  location: z.string().trim().optional(),
  phone: PhoneSchema.optional(),
  smsSenderName: z.string().trim().max(11).optional(),
});

businessRouter.get('/', async (req, res) => {
  res.json(await prisma.business.findUnique({ where: { id: currentBusinessId(req) } }));
});

businessRouter.patch('/', validate(UpdateBusinessSchema), async (req, res) => {
  res.json(
    await prisma.business.update({
      where: { id: currentBusinessId(req) },
      data: res.locals.body,
    }),
  );
});
