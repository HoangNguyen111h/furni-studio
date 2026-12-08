import { Router } from 'express';
import { authRateLimiter } from '../../middleware/limits.js';
import { validate } from '../../middleware/validate.js';
import * as ctrl from './auth.controller.js';
import * as schema from './auth.schema.js';

const router = Router();

// Áp dụng authRateLimiter cho các endpoint nhạy cảm để chống brute-force
router.post('/register', authRateLimiter, validate({ body: schema.registerSchema }), ctrl.register);
router.post('/login', authRateLimiter, validate({ body: schema.loginSchema }), ctrl.login);
router.post('/refresh', ctrl.refresh);
router.post('/logout', ctrl.logout);
router.post('/forgot-password', authRateLimiter, validate({ body: schema.forgotPasswordSchema }), ctrl.forgotPassword);
router.post('/reset-password', authRateLimiter, validate({ body: schema.resetPasswordSchema }), ctrl.resetPassword);

/** Router xác thực tài khoản và phiên đăng nhập. */
export default router;
