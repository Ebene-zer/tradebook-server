import { Router } from 'express';
import { healthRouter } from './modules/health/health.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { businessRouter } from './modules/business/business.routes.js';
import { productsRouter } from './modules/products/products.routes.js';
import { customersRouter } from './modules/customers/customers.routes.js';
import { salesRouter } from './modules/sales/sales.routes.js';
import { creditRouter } from './modules/credit/credit.routes.js';
import { smsRouter } from './modules/sms/sms.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';
import { restockRouter } from './modules/restock/restock.routes.js';
import { syncRouter } from './modules/sync/sync.routes.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/business', businessRouter);
apiRouter.use('/products', productsRouter);
apiRouter.use('/customers', customersRouter);
apiRouter.use('/sales', salesRouter);
apiRouter.use('/credit', creditRouter);
apiRouter.use('/sms', smsRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/restock', restockRouter);
apiRouter.use('/sync', syncRouter);
