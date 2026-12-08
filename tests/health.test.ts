import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const app = createApp();

describe('API skeleton', () => {
  it('GET /api/v1/health returns ok', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('unknown routes return 404 JSON', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('protected routes require a token', async () => {
    const res = await request(app).get('/api/v1/products');
    expect(res.status).toBe(401);
  });

  it('validates request bodies', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('auth validation', () => {
  it('rejects a PIN that is not 4 digits', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ phone: '024 810 3340', pin: '12', shopName: 'Makola Mart' });
    expect(res.status).toBe(400);
  });

  it('rejects an invalid phone number', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ phone: '123', pin: '1234' });
    expect(res.status).toBe(400);
  });
});
