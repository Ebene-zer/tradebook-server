import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';

const app = createApp();
const run = process.env.INTEGRATION_DATABASE_URL ? describe : describe.skip;

run('trader flows (integration)', () => {
  let auth: { authorization: string };
  const rice = randomUUID();
  const milo = randomUUID();
  const abena = randomUUID();
  // Random phone so the suite can re-run on the same DB.
  const phone = `024${Math.floor(1_000_000 + Math.random() * 8_999_999)}`;

  beforeAll(async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ phone, pin: '4829', shopName: 'Makola Mart', marketTown: 'Makola, Accra' });
    expect(reg.status).toBe(201);
    auth = { authorization: `Bearer ${reg.body.token}` };

    for (const [id, name, price, qty] of [
      [rice, 'Jasmine Rice (25kg)', 160, 10],
      [milo, 'Milo Tin (400g)', 45, 3],
    ] as const) {
      const res = await request(app)
        .post('/api/v1/products')
        .set(auth)
        .send({ id, name, sellingPrice: price, openingQuantity: qty, lowStockThreshold: 5 });
      expect(res.status).toBe(201);
    }
    const c = await request(app)
      .post('/api/v1/customers')
      .set(auth)
      .send({ id: abena, name: 'Abena Mensah', phone: '024 512 8890' });
    expect(c.status).toBe(201);
  });

  it('records a part-paid sale: stock down, credit created, prices from server', async () => {
    const id = randomUUID();
    const body = {
      id,
      customerId: abena,
      items: [
        { productId: rice, quantity: 2 },
        { productId: milo, quantity: 1 },
      ],
      amountPaid: 165,
    };
    const res = await request(app).post('/api/v1/sales').set(auth).send(body);
    expect(res.status).toBe(201);
    expect(res.body.totalAmount).toBe('365');
    expect(res.body.creditAmount).toBe('200');
    expect(res.body.paymentStatus).toBe('PARTIAL');

    // Retrying the same queued sale is a no-op (FR-048).
    const retry = await request(app).post('/api/v1/sales').set(auth).send(body);
    expect(retry.status).toBe(200);

    const products = await request(app).get('/api/v1/products').set(auth);
    const qty = (pid: string) =>
      products.body.find((p: { id: string }) => p.id === pid).quantityOnHand;
    expect(qty(rice)).toBe('8');
    expect(qty(milo)).toBe('2');
  });

  it('rejects sales that would make stock negative', async () => {
    const res = await request(app)
      .post('/api/v1/sales')
      .set(auth)
      .send({ id: randomUUID(), items: [{ productId: milo, quantity: 99 }], amountPaid: 9999 });
    expect(res.status).toBe(400);
  });

  it('requires a customer for credit sales', async () => {
    const res = await request(app)
      .post('/api/v1/sales')
      .set(auth)
      .send({ id: randomUUID(), items: [{ productId: rice, quantity: 1 }], amountPaid: 0 });
    expect(res.status).toBe(400);
  });

  it('records stock in/out and blocks negative stock', async () => {
    const stockIn = await request(app)
      .post(`/api/v1/products/${milo}/stock`)
      .set(auth)
      .send({ id: randomUUID(), type: 'STOCK_IN', quantity: 10 });
    expect(stockIn.status).toBe(201);
    const tooMuch = await request(app)
      .post(`/api/v1/products/${milo}/stock`)
      .set(auth)
      .send({ id: randomUUID(), type: 'STOCK_OUT', quantity: 500 });
    expect(tooMuch.status).toBe(400);
  });

  it('applies repayments oldest-first and blocks overpayment', async () => {
    const opening = await request(app)
      .post('/api/v1/credit')
      .set(auth)
      .send({ id: randomUUID(), customerId: abena, amount: 100 });
    expect(opening.status).toBe(201);

    const customers = await request(app).get('/api/v1/customers').set(auth);
    expect(customers.body[0].balance).toBe(300);

    const over = await request(app)
      .post('/api/v1/credit/repayments')
      .set(auth)
      .send({ id: randomUUID(), customerId: abena, amount: 1000 });
    expect(over.status).toBe(400);

    const pay = await request(app)
      .post('/api/v1/credit/repayments')
      .set(auth)
      .send({ id: randomUUID(), customerId: abena, amount: 250 });
    expect(pay.status).toBe(201);
    expect(pay.body.balance).toBe(50);

    const credits = await request(app).get(`/api/v1/credit?customerId=${abena}`).set(auth);
    const statuses = credits.body.map((c: { status: string }) => c.status).sort();
    expect(statuses).toEqual(['PAID', 'PARTIALLY_PAID']);
  });

  it('queues SMS reminders once per idempotency key', async () => {
    const key = randomUUID();
    const first = await request(app)
      .post('/api/v1/sms/reminders')
      .set(auth)
      .send({ customerId: abena, idempotencyKey: key });
    expect(first.status).toBe(201);
    expect(first.body.message).toContain('GH₵ 50.00');
    const again = await request(app)
      .post('/api/v1/sms/reminders')
      .set(auth)
      .send({ customerId: abena, idempotencyKey: key });
    expect(again.status).toBe(200);
    expect(again.body.id).toBe(first.body.id);
  });

  it('returns activity and restock suggestions', async () => {
    const activity = await request(app).get('/api/v1/reports/activity').set(auth);
    expect(activity.body.sales).toHaveLength(1);
    expect(activity.body.repayments.length).toBeGreaterThan(0);

    const restock = await request(app).get('/api/v1/restock/suggestions').set(auth);
    expect(restock.status).toBe(200);
    expect(Array.isArray(restock.body)).toBe(true);
  });

  it('keeps businesses isolated', async () => {
    const other = await request(app)
      .post('/api/v1/auth/register')
      .send({
        phone: `020${Math.floor(1_000_000 + Math.random() * 8_999_999)}`,
        pin: '1111',
        shopName: 'Other',
      });
    const otherAuth = { authorization: `Bearer ${other.body.token}` };
    const res = await request(app)
      .post('/api/v1/sales')
      .set(otherAuth)
      .send({ id: randomUUID(), items: [{ productId: rice, quantity: 1 }], amountPaid: 160 });
    expect(res.status).toBe(400); // rice belongs to another business
    const list = await request(app).get('/api/v1/products').set(otherAuth);
    expect(list.body).toEqual([]);
  });
});
