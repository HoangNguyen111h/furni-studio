import { parsePagination, sendCreated, sendSuccess } from '../../shared/response.js';
import * as service from './inventory.service.js';
import * as repo from './inventory.repository.js';

/** Lấy danh sách nhà cung cấp có phân trang. */
export async function listSuppliers(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const { rows, total } = await repo.findSuppliers(pagination);
    return sendSuccess(res, rows, {
      page: pagination.page,
      limit: pagination.limit,
      total,
    });
  } catch (err) {
    return next(err);
  }
}

/** Tạo mới nhà cung cấp. */
export async function createSupplier(req, res, next) {
  try {
    return sendCreated(res, await service.createSupplier(req.body));
  } catch (err) {
    return next(err);
  }
}

/** Cập nhật thông tin nhà cung cấp. */
export async function updateSupplier(req, res, next) {
  try {
    return sendSuccess(res, await service.updateSupplier(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách tồn kho theo biến thể, hỗ trợ lọc hàng sắp hết. */
export async function listInventories(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const { rows, total } = await repo.findInventories({
      lowStockOnly: req.query.lowStock === 'true',
      ...pagination,
    });
    return sendSuccess(res, rows, {
      page: pagination.page,
      limit: pagination.limit,
      total,
    });
  } catch (err) {
    return next(err);
  }
}

/** Lấy lịch sử biến động tồn kho, có thể lọc theo variantId. */
export async function listMovements(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const variantId = req.query.variantId ? String(req.query.variantId) : null;
    const { rows, total } = await repo.findMovements({ variantId, ...pagination });
    return sendSuccess(res, rows, {
      page: pagination.page,
      limit: pagination.limit,
      total,
    });
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách phiếu kho có phân trang. */
export async function listStockDocuments(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const { rows, total } = await repo.findStockDocuments(pagination);
    return sendSuccess(res, rows, {
      page: pagination.page,
      limit: pagination.limit,
      total,
    });
  } catch (err) {
    return next(err);
  }
}

/** Lấy chi tiết phiếu kho kèm danh sách dòng hàng. */
export async function getStockDocumentDetail(req, res, next) {
  try {
    return sendSuccess(res, await service.getStockDocumentDetail(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/** Tạo phiếu kho mới ở trạng thái nháp (DRAFT). */
export async function createStockDocument(req, res, next) {
  try {
    return sendCreated(res, await service.createStockDocument(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/** Ghi sổ phiếu kho, cập nhật tồn kho và sinh lịch sử biến động. */
export async function postStockDocument(req, res, next) {
  try {
    return sendSuccess(res, await service.postStockDocument(req.params.id, req.user.id));
  } catch (err) {
    return next(err);
  }
}

