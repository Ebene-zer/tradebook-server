# Tradebook Server

Backend API for Tradebook, an offline-first stock and credit book.

## Test it on your computer

You need [Node.js 22](https://nodejs.org), [Docker Desktop](https://www.docker.com/products/docker-desktop) (open it first) and Git.

**1. Start the backend** in a terminal, and leave it running:

```bash
git clone https://github.com/Ebene-zer/tradebook-server.git
cd tradebook-server
cp .env.example .env
docker compose up -d db
npm install
npm run db:migrate
npm run dev
```

**2. Start the frontend** in a second terminal:

```bash
git clone https://github.com/Ebene-zer/TradeBook.git
cd TradeBook
cp .env.example .env
npm install
npm run dev
```

**3. Open http://localhost:5173**, tap **New Shop Setup**, and enter a shop name, any phone number (e.g. `024 123 4567`) and a 4-digit PIN.

**Try it:** add products, record a sale, add a customer on credit, record a payment. To test offline, open Chrome DevTools → Network → **Offline**, record a sale (it shows "1 Pending"), then go back online and it syncs.

**Problems?**

- Docker errors → make sure Docker Desktop is open.
- Can't sign in or nothing saves → check the backend terminal is still running.
- Port already in use → close other apps using port 4000, 5173 or 5433.

The API runs at `http://localhost:4000/api/v1`.

## Tech stack

- Node.js 22 and TypeScript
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

## Tests

```bash
npm test                                         # unit tests
INTEGRATION_DATABASE_URL=postgresql://... npm test   # + integration tests (use a disposable, migrated DB)
```
