import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middleware/auth.js';
import { uploadImageMiddleware } from '../../middleware/limits.js';
import { requirePermission, requireRoles } from '../../middleware/permission.js';
import { validate } from '../../middleware/validate.js';
import * as ctrl from './catalog.controller.js';
import * as schema from './catalog.schema.js';

export const publicCatalogRouter = Router();
export const adminCatalogRouter = Router();

// Public routes
publicCatalogRouter.get('/categories', ctrl.getPublicCategories);
publicCatalogRouter.get('/products', ctrl.getPublicProducts);
publicCatalogRouter.get('/products/:id', ctrl.getPublicProductDetail);
publicCatalogRouter.get('/products/:id/variants', ctrl.getPublicProductVariants);

// Admin routes — guard each route instead of router.use() because adminCatalogRouter is mounted at /admin
const catalogGuard = [authenticate, requireRoles('ADMIN', 'STAFF'), requirePermission('catalog.manage')];

const ATTRIBUTE_TABLES = [
  { path: 'brands', table: 'brands', hasHex: false, create: schema.attributeCreateSchema, patch: schema.attributePatchSchema },
  { path: 'styles', table: 'styles', hasHex: false, create: schema.attributeCreateSchema, patch: schema.attributePatchSchema },
  { path: 'materials', table: 'materials', hasHex: false, create: schema.attributeCreateSchema, patch: schema.attributePatchSchema },
  { path: 'colors', table: 'colors', hasHex: true, create: schema.colorCreateSchema, patch: schema.colorPatchSchema },
];

for (const cfg of ATTRIBUTE_TABLES) {
  const attrCtrl = ctrl.makeAttributeController(cfg.table, cfg.hasHex);
  publicCatalogRouter.get(`/${cfg.path}`, attrCtrl.listPublic);
  adminCatalogRouter.get(`/${cfg.path}`, ...catalogGuard, attrCtrl.list);
  adminCatalogRouter.post(`/${cfg.path}`, ...catalogGuard, validate({ body: cfg.create }), attrCtrl.create);
  adminCatalogRouter.patch(`/${cfg.path}/:id`, ...catalogGuard, validate({ body: cfg.patch }), attrCtrl.update);
}

adminCatalogRouter.get('/categories', ...catalogGuard, ctrl.listAdminCategories);
adminCatalogRouter.patch('/attributes/bulk-status', ...catalogGuard, validate({ body: schema.bulkAttributeStatusSchema }), ctrl.bulkUpdateAttributeStatus);
adminCatalogRouter.post('/categories', ...catalogGuard, validate({ body: schema.categoryCreateSchema }), ctrl.createCategory);
adminCatalogRouter.patch('/categories/:id', ...catalogGuard, validate({ body: schema.categoryPatchSchema }), ctrl.updateCategory);

adminCatalogRouter.get('/products', ...catalogGuard, ctrl.listAdminProducts);
adminCatalogRouter.get('/products/import-template', ...catalogGuard, ctrl.downloadImportTemplate);
const importUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } }).single('file');
adminCatalogRouter.post('/products/import-preview', ...catalogGuard, importUpload, ctrl.previewImport);
adminCatalogRouter.post('/products/import', ...catalogGuard, importUpload, ctrl.importProducts);
adminCatalogRouter.patch('/products/bulk-status', ...catalogGuard, validate({ body: schema.bulkProductStatusSchema }), ctrl.bulkUpdateProductStatus);
adminCatalogRouter.get('/products/:id', ...catalogGuard, ctrl.getAdminProductDetail);
adminCatalogRouter.post('/products', ...catalogGuard, validate({ body: schema.productCreateSchema }), ctrl.createProduct);
adminCatalogRouter.patch('/products/:id', ...catalogGuard, validate({ body: schema.productPatchSchema }), ctrl.updateProduct);

adminCatalogRouter.post('/products/:id/variants', ...catalogGuard, validate({ body: schema.variantCreateSchema }), ctrl.createVariant);
adminCatalogRouter.patch('/variants/:id', ...catalogGuard, validate({ body: schema.variantPatchSchema }), ctrl.updateVariant);

adminCatalogRouter.post('/products/:id/images', ...catalogGuard, uploadImageMiddleware.single('image'), ctrl.uploadProductImage);
adminCatalogRouter.patch('/images/:id/primary', ...catalogGuard, ctrl.setPrimaryProductImage);
adminCatalogRouter.delete('/images/:id', ...catalogGuard, ctrl.deleteProductImage);
