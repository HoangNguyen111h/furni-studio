import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { openApiSpec } from './config/swagger.js';
import { pingDb } from './config/db.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { apiRateLimiter } from './middleware/limits.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { sendSuccess } from './shared/response.js';

import authRoutes from './modules/auth/auth.routes.js';
import { meRouter, adminUsersRouter, adminRolesRouter } from './modules/users/users.routes.js';
import { publicCatalogRouter, adminCatalogRouter } from './modules/catalog/catalog.routes.js';
import inventoryRoutes, { suppliersRouter } from './modules/inventory/inventory.routes.js';
import { cartRouter, wishlistRouter, checkoutRouter } from './modules/cart/cart.routes.js';
import { customerOrdersRouter, adminOrdersRouter, returnsRouter, adminReturnsRouter } from './modules/orders/orders.routes.js';
import { paymentsRouter, adminPaymentsRouter } from './modules/payments/payments.routes.js';
import { publicMarketingRouter, adminMarketingRouter } from './modules/marketing/marketing.routes.js';
import { customerSupportRouter, notificationsRouter, adminSupportRouter } from './modules/support/support.routes.js';
import { reviewsRouter, adminReviewsRouter } from './modules/support/reviews.routes.js';
import reportsRoutes from './modules/reports/reports.routes.js';
import workQueueRoutes from './modules/reports/workQueue.routes.js';
import settingsRoutes from './modules/settings/settings.routes.js';
import mediaRoutes from './modules/media/media.routes.js';
import { aiRouter, adminAiRouter } from './modules/ai/ai.routes.js';

export function createApp() {
  const app = express();
  if (env.isProd || env.payment.ipnUrl) app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true,
    })
  );
  app.use(requestIdMiddleware);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', apiRateLimiter);

  // Health check
  app.get('/health', async (_req, res) => {
    let db = { configured: false, ok: false };
    try {
      db = await pingDb();
    } catch {
      db = { configured: true, ok: false };
    }
    return sendSuccess(res, {
      status: 'ok',
      env: env.nodeEnv,
      db,
    });
  });

  // Swagger API Docs
  app.get('/api-docs.json', (_req, res) => res.json(openApiSpec));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, { customSiteTitle: 'FURNI STUDIO API Docs' }));

  const v1 = express.Router();

  // Public & Customer routes
  v1.use('/auth', authRoutes);
  v1.use('/me', meRouter);
  v1.use('/me/wishlist', wishlistRouter);
  v1.use('/', publicCatalogRouter);
  v1.use('/', publicMarketingRouter);
  v1.use('/cart', cartRouter);
  v1.use('/checkout', checkoutRouter);
  v1.use('/orders', customerOrdersRouter);
  v1.use('/returns', returnsRouter);
  v1.use('/', paymentsRouter);
  v1.use('/support', customerSupportRouter);
  v1.use('/', reviewsRouter);
  v1.use('/notifications', notificationsRouter);
  v1.use('/media', mediaRoutes);
  v1.use('/ai', aiRouter);

  // Admin & Staff routes
  v1.use('/admin/work-queue', workQueueRoutes);
  v1.use('/admin', adminCatalogRouter);
  v1.use('/admin/suppliers', suppliersRouter);
  v1.use('/admin/inventory', inventoryRoutes);
  v1.use('/admin/orders', adminOrdersRouter);
  v1.use('/admin/returns', adminReturnsRouter);
  v1.use('/admin/payments', adminPaymentsRouter);
  v1.use('/admin', adminMarketingRouter);
  v1.use('/admin/support', adminSupportRouter);
  v1.use('/admin/reviews', adminReviewsRouter);
  v1.use('/admin/users', adminUsersRouter);
  v1.use('/admin/roles', adminRolesRouter);
  v1.use('/admin/ai', adminAiRouter);
  v1.use('/admin/reports', reportsRoutes);
  v1.use('/admin', settingsRoutes);

  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
