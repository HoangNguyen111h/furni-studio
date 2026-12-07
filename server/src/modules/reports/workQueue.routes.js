import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireRoles } from '../../middleware/permission.js';
import { getWorkQueue, markWorkQueueSeen } from './workQueue.controller.js';

const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'STAFF'));

router.get('/', getWorkQueue);
router.post('/:tab/seen', markWorkQueueSeen);

export default router;
