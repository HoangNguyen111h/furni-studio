import { parsePagination, sendCreated, sendSuccess } from '../../shared/response.js';
import { Errors } from '../../shared/errors.js';
import * as service from './catalog.service.js';
import * as excelImport from './catalog.import.js';
import { importRowsSchema } from './catalog.schema.js';

/** Lấy danh sách danh mục đang hoạt động cho trang công khai. */
export async function getPublicCategories(_req, res, next) {
  try {
    return sendSuccess(res, await service.getPublicCategories());
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách sản phẩm công khai có lọc và phân trang. */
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

/** Lấy chi tiết sản phẩm công khai theo ID hoặc slug. */
export async function getPublicProductDetail(req, res, next) {
  try {
    return sendSuccess(res, await service.getPublicProductDetail(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách biến thể đang bán của một sản phẩm công khai. */
export async function getPublicProductVariants(req, res, next) {
  try {
    return sendSuccess(res, await service.getPublicProductVariants(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Tạo bộ controller CRUD dùng chung cho các bảng thuộc tính (thương hiệu, phong cách, màu sắc, chất liệu).
 * @param {string} table Tên bảng thuộc tính trong cơ sở dữ liệu.
 * @param {boolean} [hasHex=false] Có hỗ trợ trường mã màu hex hay không.
 */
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

/** Lấy toàn bộ danh mục cho trang quản trị. */
export async function listAdminCategories(_req, res, next) {
  try {
    return sendSuccess(res, await service.listAdminCategories());
  } catch (err) {
    return next(err);
  }
}

/** Tạo danh mục sản phẩm mới. */
export async function createCategory(req, res, next) {
  try {
    return sendCreated(res, await service.createCategory(req.body));
  } catch (err) {
    return next(err);
  }
}

/** Cập nhật thông tin danh mục sản phẩm. */
export async function updateCategory(req, res, next) {
  try {
    return sendSuccess(res, await service.updateCategory(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách sản phẩm cho trang quản trị (bao gồm mọi trạng thái). */
export async function listAdminProducts(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const { rows, total } = await service.listAdminProducts(req.query, pagination);
    return sendSuccess(res, rows, {
      page: pagination.page,
      limit: pagination.limit,
      total,
    });
  } catch (err) {
    return next(err);
  }
}

/** Lấy chi tiết sản phẩm cho trang quản trị. */
export async function getAdminProductDetail(req, res, next) {
  try {
    return sendSuccess(res, await service.getAdminProductDetail(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/** Tạo sản phẩm mới ở trạng thái nháp. */
export async function createProduct(req, res, next) {
  try {
    return sendCreated(res, await service.createProduct(req.body));
  } catch (err) {
    return next(err);
  }
}

/** Tải file Excel mẫu để nhập hàng loạt sản phẩm kèm danh sách thuộc tính đang hoạt động. */
export async function downloadImportTemplate(_req, res, next) {
  try {
    const [categories, brands, colors, materials] = await Promise.all([
      service.listAttributes('categories'),
      service.listAttributes('brands'),
      service.listAttributes('colors'),
      service.listAttributes('materials'),
    ]);
    const active = (rows) => rows.filter((row) => row.status === 'ACTIVE');
    const buffer = await excelImport.createImportTemplate({
      categories: active(categories),
      brands: active(brands),
      colors: active(colors),
      materials: active(materials),
    });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="furni-products-template.xlsx"'
    );
    return res.send(Buffer.from(buffer));
  } catch (err) {
    return next(err);
  }
}

function importSource(req) {
  if (req.file) {
    if (!req.file.originalname.toLowerCase().endsWith('.xlsx')) {
      throw Errors.badRequest('Chọn file .xlsx theo mẫu');
    }
    return req.file.buffer;
  }
  if (!req.body?.rows) {
    throw Errors.badRequest('Chọn file .xlsx theo mẫu hoặc danh sách đã xem trước');
  }
  return importRowsSchema.parse(req.body).rows;
}

/** Xem trước và kiểm tra hợp lệ dữ liệu nhập sản phẩm từ Excel. */
export async function previewImport(req, res, next) {
  try {
    return sendSuccess(res, await excelImport.previewImport(importSource(req)));
  } catch (err) {
    return next(err);
  }
}

/** Thực hiện nhập hàng loạt sản phẩm từ file Excel hoặc dữ liệu đã xem trước. */
export async function importProducts(req, res, next) {
  try {
    return sendCreated(res, await excelImport.importProducts(importSource(req), req.user.id));
  } catch (err) {
    return next(err);
  }
}

/** Cập nhật thông tin sản phẩm. */
export async function updateProduct(req, res, next) {
  try {
    return sendSuccess(res, await service.updateProduct(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/** Cập nhật trạng thái hàng loạt cho nhiều sản phẩm. */
export async function bulkUpdateProductStatus(req, res, next) {
  try {
    return sendSuccess(res, await service.bulkUpdateProductStatus(req.body));
  } catch (err) {
    return next(err);
  }
}

/** Cập nhật trạng thái hàng loạt cho nhiều danh mục hoặc thuộc tính. */
export async function bulkUpdateAttributeStatus(req, res, next) {
  try {
    return sendSuccess(res, await service.bulkUpdateAttributeStatus(req.body));
  } catch (err) {
    return next(err);
  }
}

/** Tạo mới biến thể (SKU) cho sản phẩm. */
export async function createVariant(req, res, next) {
  try {
    return sendCreated(res, await service.createVariant(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/** Cập nhật thông tin biến thể (SKU). */
export async function updateVariant(req, res, next) {
  try {
    return sendSuccess(res, await service.updateVariant(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/** Tải lên ảnh sản phẩm (tệp ảnh hoặc URL ngoài). */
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

/** Đặt ảnh sản phẩm làm ảnh đại diện chính. */
export async function setPrimaryProductImage(req, res, next) {
  try {
    return sendSuccess(res, await service.setPrimaryProductImage(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/** Xóa ảnh sản phẩm. */
export async function deleteProductImage(req, res, next) {
  try {
    return sendSuccess(res, await service.deleteProductImage(req.params.id));
  } catch (err) {
    return next(err);
  }
}

