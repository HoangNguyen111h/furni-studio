import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireRoles } from '../../middleware/permission.js';
import { getWorkQueue, markWorkQueueSeen } from './workQueue.controller.js';

/** Router hàng đợi công việc (badge đếm mục mới) cho trang quản trị. */
const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'STAFF'));

router.get('/', getWorkQueue);
router.post('/:tab/seen', markWorkQueueSeen);

export default router;
