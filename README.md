# Tradebook Server

Backend API for **Tradebook** — an offline-first (PWA) stock & credit book for market traders.

## Tech stack

| Concern    | Choice                                  |
| ---------- | --------------------------------------- |
| Runtime    | Node.js 22 + TypeScript (ESM)           |
| HTTP       | Express 5, helmet, cors, compression    |
| Database   | PostgreSQL 16 + Prisma 7 (`adapter-pg`) |
| Validation | Zod                                     |
| Auth       | JWT (email + password, bcrypt)          |
| Logging    | Pino                                    |
| Testing    | Vitest + Supertest                      |
| Tooling    | ESLint, Prettier, Docker Compose        |

## Getting started

```bash
cp .env.example .env
docker compose up -d db      # start Postgres
npm install
npm run db:migrate           # apply migrations + generate Prisma client
npm run dev                  # http://localhost:4000/api/v1
```

Scripts: `dev`, `build`, `start`, `test`, `lint`, `typecheck`, `format`, `db:migrate`, `db:deploy`, `db:studio`.

## Project structure

```
prisma/              schema + migrations
src/
  config/env.ts      validated env vars
  lib/               prisma, logger, jwt, errors, generic CRUD router
  middleware/        auth, validation, error handling
  modules/
    health/          GET /health, /health/db
    auth/            register, login, me
    products/        stock items
    customers/       credit customers
    credit/          credit transactions (read-only), balances
    sync/            offline sync (pull / push)
  app.ts, server.ts, routes.ts
tests/
```

## API (v1)

| Method | Path                            | Notes                                           |
| ------ | ------------------------------- | ----------------------------------------------- |
| GET    | `/health`, `/health/db`         | liveness / DB check                             |
| POST   | `/auth/register`, `/auth/login` | returns JWT                                     |
| GET    | `/auth/me`                      |                                                 |
| CRUD   | `/products`, `/customers`       | `GET / POST / GET :id / PATCH :id / DELETE :id` |
| GET    | `/credit`, `/credit/:id`        | credit transactions (+ repayments)              |
| GET    | `/credit/summary/balances`      | outstanding balance per customer                |
| GET    | `/sync/pull?since=<ISO date>`   | all changes since last pull                     |
| POST   | `/sync/push`                    | push product/customer edits (version-checked)   |

## Offline-first design

- **Client-generated UUIDs** — records created offline keep their id when synced.
- **`updatedAt` + `deletedAt` (soft delete)** on every synced table, so changes and deletions propagate.
- **Pull**: client sends its last `serverTime`; server returns every changed record (incl. tombstones).
- **Push**: client sends `{ changes: { products: [...], customers: [...] } }` with the `version` it last saw; stale edits come back as `conflicts`. Financial/inventory records are append-only and never use last-write-wins.
- **Scoping**: the JWT carries the user's business id (`bid`); every record is scoped by `businessId`.
- Data model: see [`docs/ERD.md`](docs/ERD.md).

## TODO (next steps)

- Sales endpoint: Sale + items + stock movements + credit in one transaction (BR-007)
- Stock-in/out endpoints; repayments & credit adjustments
- Push sales/stock/repayments/SMS as idempotent operations via `SyncRecord`
- Validate pushed records with the same Zod schemas as REST
- Refresh tokens using the `Session` table; SMS gateway integration
- Verify referenced `customerId` / `productId` belong to the same business
- Smarter conflict resolution & per-record conflict reporting in sync
- Refresh tokens / email verification / password reset, rate limiting
- Reports (daily sales, low stock, overdue credit)
