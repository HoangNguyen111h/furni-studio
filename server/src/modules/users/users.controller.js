import { sendCreated, sendSuccess } from '../../shared/response.js';
import * as service from './users.service.js';

export async function getMe(req, res, next) {
  try {
    return sendSuccess(res, await service.getProfile(req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    return sendSuccess(res, await service.updateProfile(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    return sendSuccess(res, await service.changePassword(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function listAddresses(req, res, next) {
  try {
    return sendSuccess(res, await service.listAddresses(req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function createAddress(req, res, next) {
  try {
    const result = await service.createAddress(req.user.id, req.body);
    return result.reused ? sendSuccess(res, result) : sendCreated(res, result);
  } catch (err) {
    return next(err);
  }
}

export async function updateAddress(req, res, next) {
  try {
    return sendSuccess(res, await service.updateAddress(req.user.id, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function deleteAddress(req, res, next) {
  try {
    return sendSuccess(res, await service.deleteAddress(req.user.id, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function listAdminUsers(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminUsers(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

export async function createAdminUser(req, res, next) {
  try {
    return sendCreated(res, await service.createAdminUser(req, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminUser(req, res, next) {
  try {
    return sendSuccess(res, await service.updateAdminUser(req, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function listRoles(_req, res, next) {
  try {
    return sendSuccess(res, await service.listRoles());
  } catch (err) {
    return next(err);
  }
}

export async function createRole(req, res, next) {
  try {
    return sendCreated(res, await service.createRole(req, req.body));
  } catch (err) {
    return next(err);
  }
}

export async function listPermissions(_req, res, next) {
  try {
    return sendSuccess(res, await service.listPermissions());
  } catch (err) {
    return next(err);
  }
}

export async function listRolePermissions(req, res, next) {
  try {
    return sendSuccess(res, await service.listRolePermissions(req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function updateRolePermissions(req, res, next) {
  try {
    return sendSuccess(res, await service.updateRolePermissions(req, req.params.id, req.body.permissionIds));
  } catch (err) {
    return next(err);
  }
}
