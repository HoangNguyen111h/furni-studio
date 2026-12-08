import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requirePermission, requireRoles } from '../../middleware/permission.js';
import { validate } from '../../middleware/validate.js';
import * as ctrl from './support.controller.js';
import * as schema from './support.schema.js';
import { imageAttachments } from '../media/attachments.service.js';

/** Router đánh giá sản phẩm phía khách hàng. */
export const reviewsRouter = Router();

/** Router kiểm duyệt đánh giá sản phẩm phía quản trị viên. */
export const adminReviewsRouter = Router();

reviewsRouter.get('/products/:id/reviews', ctrl.listProductReviews);
reviewsRouter.post('/reviews', authenticate, imageAttachments, ctrl.createReview);

adminReviewsRouter.use(
  authenticate,
  requireRoles('ADMIN', 'STAFF'),
  requirePermission('support.manage')
);
adminReviewsRouter.get('/', ctrl.listAdminReviews);
adminReviewsRouter.patch(
  '/:id',
  validate({ body: schema.adminUpdateReviewSchema }),
  ctrl.moderateReview
);
