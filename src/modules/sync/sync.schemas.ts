import { z } from 'zod';

/** Everything the client caches locally and pulls. */
export const PULL_ENTITIES = [
  'products',
  'customers',
  'sales',
  'saleItems',
  'stockMovements',
  'creditTransactions',
  'repayments',
] as const;

/**
 * Descriptive records that may be pushed with version-based last-write-wins.
 * Financial/inventory records must NOT use LWW (SRS §8.2) — they will be pushed as
 * idempotent operations (see TODO in sync.service).
 */
export const PUSH_ENTITIES = ['products', 'customers'] as const;
export type PushEntity = (typeof PUSH_ENTITIES)[number];

export const PullQuerySchema = z.object({
  /** ISO timestamp of the client's last successful pull. Omit for a full sync. */
  since: z.coerce.date().optional(),
});

const Record = z.looseObject({
  id: z.uuid(),
  /** The version the client last saw; used to detect conflicting edits (FR-046). */
  version: z.int().positive(),
  deletedAt: z.coerce.date().nullable().optional(),
});

export const PushBodySchema = z.object({
  changes: z.partialRecord(z.enum(PUSH_ENTITIES), z.array(Record)),
});

export type PushBody = z.infer<typeof PushBodySchema>;
