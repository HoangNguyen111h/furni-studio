import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { uploadImageMiddleware } from '../../middleware/limits.js';
import { requirePermission, requireRoles } from '../../middleware/permission.js';
import { validate } from '../../middleware/validate.js';
import * as ctrl from './marketing.controller.js';
import * as schema from './marketing.schema.js';

export const publicMarketingRouter = Router();
export const adminMarketingRouter = Router();

publicMarketingRouter.get('/banners', ctrl.getPublicBanners);
publicMarketingRouter.get('/collections', ctrl.getPublicCollections);
publicMarketingRouter.get('/coupons/available', authenticate, ctrl.getPublicCoupons);

// Guard each route instead of router.use() because adminMarketingRouter is mounted at /admin
const marketingGuard = [authenticate, requireRoles('ADMIN', 'STAFF'), requirePermission('marketing.manage')];

adminMarketingRouter.get('/coupons', ...marketingGuard, ctrl.listCoupons);
adminMarketingRouter.post('/coupons', ...marketingGuard, validate({ body: schema.createCouponSchema }), ctrl.createCoupon);
adminMarketingRouter.patch('/coupons/:id', ...marketingGuard, validate({ body: schema.patchCouponSchema }), ctrl.updateCoupon);

adminMarketingRouter.get('/banners', ...marketingGuard, ctrl.listBanners);
adminMarketingRouter.post('/banners', ...marketingGuard, uploadImageMiddleware.single('image'), ctrl.createBanner);
adminMarketingRouter.patch('/banners/:id', ...marketingGuard, validate({ body: schema.patchBannerSchema }), ctrl.updateBanner);

adminMarketingRouter.get('/collections', ...marketingGuard, ctrl.listCollections);
adminMarketingRouter.post('/collections', ...marketingGuard, validate({ body: schema.createCollectionSchema }), ctrl.createCollection);
adminMarketingRouter.patch('/collections/:id', ...marketingGuard, validate({ body: schema.patchCollectionSchema }), ctrl.updateCollection);
adminMarketingRouter.get('/collections/:id/products', ...marketingGuard, ctrl.listCollectionProducts);
adminMarketingRouter.post('/collections/:id/products', ...marketingGuard, validate({ body: schema.collectionProductSchema }), ctrl.addCollectionProduct);
adminMarketingRouter.delete('/collections/:id/products/:productId', ...marketingGuard, ctrl.removeCollectionProduct);
