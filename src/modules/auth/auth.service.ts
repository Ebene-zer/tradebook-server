import bcrypt from 'bcryptjs';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { signToken } from '../../lib/jwt.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';

const publicUser = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  createdAt: true,
  businesses: { select: { id: true, name: true, location: true, currency: true } },
} as const;

/** Registers a trader and their first business in one transaction. */
export async function register(input: RegisterInput) {
  const exists = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (exists) throw AppError.conflict('Phone number already registered');

  const user = await prisma.user.create({
    data: {
      phone: input.phone,
      name: input.name,
      pinHash: await bcrypt.hash(input.pin, 10),
      businesses: {
        create: { name: input.shopName, location: input.marketTown, phone: input.phone },
      },
    },
    select: publicUser,
  });
  return { user, token: signToken({ sub: user.id, bid: user.businesses[0]!.id }) };
}

export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { phone: input.phone },
    include: { businesses: { select: { id: true }, orderBy: { createdAt: 'asc' }, take: 1 } },
  });
  if (!user || !(await bcrypt.compare(input.pin, user.pinHash))) {
    throw AppError.unauthorized('Invalid phone number or PIN');
  }
  const business = user.businesses[0];
  if (!business) throw AppError.forbidden('No business linked to this account');
  // TODO: issue refresh token + Session row (FR-002); allow switching business.
  return { token: signToken({ sub: user.id, bid: business.id }) };
}

export async function me(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUser });
  if (!user) throw AppError.notFound('User not found');
  return user;
}
