import { parsePagination, sendCreated, sendSuccess } from '../../shared/response.js';
import { Errors } from '../../shared/errors.js';
import * as service from './catalog.service.js';
import * as excelImport from './catalog.import.js';
import { importRowsSchema } from './catalog.schema.js';

export async function getPublicCategories(_req, res, next) {
  try {
    return sendSuccess(res, await service.getPublicCategories());
  } catch (err) {
    return next(err);
  }
}

export async function getPublicProducts(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const { rows, total } = await service.getPublicProducts(req.query, pagination);
    return sendSuccess(res, rows, {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / pagination.limit)),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getPublicProductDetail(req, res, next) {
  try {
    return sendSuccess(res, await service.getPublicProductDetail(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function getPublicProductVariants(req, res, next) {
  try {
    return sendSuccess(res, await service.getPublicProductVariants(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export const makeAttributeController = (table, hasHex = false) => ({
  listPublic: async (_req, res, next) => {
    try {
      return sendSuccess(res, await service.listPublicAttributes(table));
    } catch (err) {
      return next(err);
    }
  },
  list: async (_req, res, next) => {
    try {
      return sendSuccess(res, await service.listAttributes(table));
    } catch (err) {
      return next(err);
    }
  },
  create: async (req, res, next) => {
    try {
      return sendCreated(res, await service.createAttribute(table, req.body, hasHex));
    } catch (err) {
      return next(err);
    }
  },
  update: async (req, res, next) => {
    try {
      return sendSuccess(res, await service.updateAttribute(table, req.params.id, req.body, hasHex));
    } catch (err) {
      return next(err);
    }
  },
});

export async function listAdminCategories(_req, res, next) {
  try {
    return sendSuccess(res, await service.listAdminCategories());
  } catch (err) {
    return next(err);
  }
}

export async function createCategory(req, res, next) {
  try {
    return sendCreated(res, await service.createCategory(req.body));
  } catch (err) {
    return next(err);
  }
}

export async function updateCategory(req, res, next) {
  try {
    return sendSuccess(res, await service.updateCategory(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function listAdminProducts(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const { rows, total } = await service.listAdminProducts(req.query, pagination);
    return sendSuccess(res, rows, { page: pagination.page, limit: pagination.limit, total });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminProductDetail(req, res, next) {
  try {
    return sendSuccess(res, await service.getAdminProductDetail(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function createProduct(req, res, next) {
  try {
    return sendCreated(res, await service.createProduct(req.body));
  } catch (err) {
    return next(err);
  }
}

export async function downloadImportTemplate(_req, res, next) {
  try {
    const [categories, brands, colors, materials] = await Promise.all([
      service.listAttributes('categories'), service.listAttributes('brands'),
      service.listAttributes('colors'), service.listAttributes('materials'),
    ]);
    const active = (rows) => rows.filter((row) => row.status === 'ACTIVE');
    const buffer = await excelImport.createImportTemplate({ categories: active(categories), brands: active(brands), colors: active(colors), materials: active(materials) });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="furni-products-template.xlsx"');
    return res.send(Buffer.from(buffer));
  } catch (err) { return next(err); }
}

function importSource(req) {
  if (req.file) {
    if (!req.file.originalname.toLowerCase().endsWith('.xlsx')) throw Errors.badRequest('Chọn file .xlsx theo mẫu');
    return req.file.buffer;
  }
  if (!req.body?.rows) throw Errors.badRequest('Chọn file .xlsx theo mẫu hoặc danh sách đã xem trước');
  return importRowsSchema.parse(req.body).rows;
}

export async function previewImport(req, res, next) {
  try {
    return sendSuccess(res, await excelImport.previewImport(importSource(req)));
  } catch (err) { return next(err); }
}

export async function importProducts(req, res, next) {
  try {
    return sendCreated(res, await excelImport.importProducts(importSource(req), req.user.id));
  } catch (err) { return next(err); }
}

export async function updateProduct(req, res, next) {
  try {
    return sendSuccess(res, await service.updateProduct(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function bulkUpdateProductStatus(req, res, next) {
  try { return sendSuccess(res, await service.bulkUpdateProductStatus(req.body)); }
  catch (err) { return next(err); }
}

export async function bulkUpdateAttributeStatus(req, res, next) {
  try { return sendSuccess(res, await service.bulkUpdateAttributeStatus(req.body)); }
  catch (err) { return next(err); }
}

export async function createVariant(req, res, next) {
  try {
    return sendCreated(res, await service.createVariant(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function updateVariant(req, res, next) {
  try {
    return sendSuccess(res, await service.updateVariant(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function uploadProductImage(req, res, next) {
  try {
    const result = await service.uploadProductImage({
      productId: req.params.id,
      userId: req.user.id,
      file: req.file,
      body: req.body,
    });
    return sendCreated(res, result);
  } catch (err) {
    return next(err);
  }
}

export async function setPrimaryProductImage(req, res, next) {
  try {
    return sendSuccess(res, await service.setPrimaryProductImage(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function deleteProductImage(req, res, next) {
  try {
    return sendSuccess(res, await service.deleteProductImage(req.params.id));
  } catch (err) {
    return next(err);
  }
}

