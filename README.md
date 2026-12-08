# Tradebook Server

Backend API for Tradebook, an offline-first stock and credit book.

## Tech stack

- Node.js 20+ and TypeScript
- Express 5
- PostgreSQL and Prisma 7
- Zod validation, JWT authentication, and bcrypt PIN hashing
- Pino logging
- Vitest and Supertest
- Docker Compose

## Implemented

- Phone number + 4-digit PIN registration and login (rate-limited)
- Business profile
- Products and stock movements (stock in/out), with no negative stock
- Customers with outstanding balances
- Sales: items, stock deduction and credit recorded in one transaction
- Credit: opening balances, repayments applied oldest-first, no overpayment
- SMS reminders: queued once per request (gateway not connected yet)
- Activity report and rule-based restock suggestions
- Every write takes a client-generated id and is safe to retry (offline queue)
- All records scoped per business

Frontend: [TradeBook](https://github.com/Ebene-zer/TradeBook). Data model: [docs/ERD.md](docs/ERD.md).

## API (`/api/v1`)

| Endpoint                                                  | Purpose                               |
| --------------------------------------------------------- | ------------------------------------- |
| `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | Phone + PIN auth                      |
| `GET/PATCH /business`                                     | Shop profile                          |
| `/products` (CRUD), `POST /products/:id/stock`            | Products, stock in/out                |
| `/customers` (CRUD)                                       | Customers, with `balance` in the list |
| `GET/POST /sales`                                         | Record and list sales                 |
| `GET/POST /credit`, `POST /credit/repayments`             | Credit and repayments                 |
| `POST /sms/reminders`                                     | Queue an SMS reminder                 |
| `GET /reports/activity`                                   | Sales and repayments in a date range  |
| `GET /restock/suggestions`                                | Restock suggestions                   |
| `GET /sync/pull`                                          | All changes since a timestamp         |

## Run locally

```bash
cp .env.example .env
#Update .env with actual credentials before running below commands
docker compose up -d db
npm install
npm run db:migrate
npm run dev
```

The API runs at `http://localhost:4000/api/v1`. Set `CORS_ORIGIN` in `.env` to the frontend's address (default `http://localhost:5173`).

## Tests

```bash
npm test                                         # unit tests
INTEGRATION_DATABASE_URL=postgresql://... npm test   # + integration tests (use a disposable, migrated DB)
```
