import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requirePermission, requireRoles } from '../../middleware/permission.js';
import { validate } from '../../middleware/validate.js';
import * as ctrl from './inventory.controller.js';
import * as schema from './inventory.schema.js';

const router = Router();
export const suppliersRouter = Router();

const authInventory = [authenticate, requireRoles('ADMIN', 'STAFF'), requirePermission('inventory.manage')];
router.use(...authInventory);
suppliersRouter.use(...authInventory);

// Suppliers
suppliersRouter.get('/', ctrl.listSuppliers);
suppliersRouter.post('/', validate({ body: schema.supplierCreateSchema }), ctrl.createSupplier);
suppliersRouter.patch('/:id', validate({ body: schema.supplierPatchSchema }), ctrl.updateSupplier);

// Inventory & stock documents
router.get('/', ctrl.listInventories);
router.get('/movements', ctrl.listMovements);
router.get('/stock-documents', ctrl.listStockDocuments);
router.get('/stock-documents/:id', ctrl.getStockDocumentDetail);
router.post('/stock-documents', validate({ body: schema.stockDocumentCreateSchema }), ctrl.createStockDocument);
router.post('/stock-documents/:id/post', ctrl.postStockDocument);

export default router;
