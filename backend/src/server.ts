import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';

import { authRouter } from './routes/auth.routes.js';
import { catalogRouter } from './routes/catalog.routes.js';
import { billingRouter } from './routes/billing.routes.js';
import { tokensRouter } from './routes/tokens.routes.js';
import { customersRouter } from './routes/customers.routes.js';
import { ordersRouter } from './routes/orders.routes.js';
import { expensesRouter } from './routes/expenses.routes.js';
import { employeesRouter } from './routes/employees.routes.js';
import { advancesRouter } from './routes/advances.routes.js';
import { pendingRouter } from './routes/pending.routes.js';
import { suppliersRouter } from './routes/suppliers.routes.js';
import { reportsRouter } from './routes/reports.routes.js';
import { settingsRouter } from './routes/settings.routes.js';
import { packagingRouter } from './routes/packaging.routes.js';
import { cashBankRouter } from './routes/cashbank.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(cookieParser());

  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      max: 600,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/catalog', catalogRouter);
  app.use('/api/bills', billingRouter);
  app.use('/api/tokens', tokensRouter);
  app.use('/api/customers', customersRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/expenses', expensesRouter);
  app.use('/api/employees', employeesRouter);
  app.use('/api/advances', advancesRouter);
  app.use('/api/pending', pendingRouter);
  app.use('/api/suppliers', suppliersRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/packaging', packagingRouter);
  app.use('/api/cash-bank', cashBankRouter);

  app.use(errorHandler);
  return app;
}

const PORT = Number(process.env.PORT || 4000);
if (process.env.NODE_ENV !== 'test') {
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Restaurant Billing API running on http://localhost:${PORT}`);
  });
}
