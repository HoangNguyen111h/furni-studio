import { parsePagination, sendCreated, sendSuccess } from '../../shared/response.js';
import * as service from './inventory.service.js';
import * as repo from './inventory.repository.js';

export async function listSuppliers(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const { rows, total } = await repo.findSuppliers(pagination);
    return sendSuccess(res, rows, { page: pagination.page, limit: pagination.limit, total });
  } catch (err) {
    return next(err);
  }
}

export async function createSupplier(req, res, next) {
  try {
    return sendCreated(res, await service.createSupplier(req.body));
  } catch (err) {
    return next(err);
  }
}

export async function updateSupplier(req, res, next) {
  try {
    return sendSuccess(res, await service.updateSupplier(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function listInventories(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const { rows, total } = await repo.findInventories({ lowStockOnly: req.query.lowStock === 'true', ...pagination });
    return sendSuccess(res, rows, { page: pagination.page, limit: pagination.limit, total });
  } catch (err) {
    return next(err);
  }
}

export async function listMovements(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const variantId = req.query.variantId ? String(req.query.variantId) : null;
    const { rows, total } = await repo.findMovements({ variantId, ...pagination });
    return sendSuccess(res, rows, { page: pagination.page, limit: pagination.limit, total });
  } catch (err) {
    return next(err);
  }
}

export async function listStockDocuments(req, res, next) {
  try {
    const pagination = parsePagination(req.query);
    const { rows, total } = await repo.findStockDocuments(pagination);
    return sendSuccess(res, rows, { page: pagination.page, limit: pagination.limit, total });
  } catch (err) {
    return next(err);
  }
}

export async function getStockDocumentDetail(req, res, next) {
  try {
    return sendSuccess(res, await service.getStockDocumentDetail(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function createStockDocument(req, res, next) {
  try {
    return sendCreated(res, await service.createStockDocument(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function postStockDocument(req, res, next) {
  try {
    return sendSuccess(res, await service.postStockDocument(req.params.id, req.user.id));
  } catch (err) {
    return next(err);
  }
}

