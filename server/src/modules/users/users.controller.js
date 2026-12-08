import { sendCreated, sendSuccess } from '../../shared/response.js';
import * as service from './users.service.js';

/**
 * Lấy thông tin hồ sơ và quyền hạn của người dùng đang đăng nhập.
 */
export async function getMe(req, res, next) {
  try {
    return sendSuccess(res, await service.getProfile(req.user.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Cập nhật thông tin hồ sơ cá nhân của người dùng hiện tại.
 */
export async function updateMe(req, res, next) {
  try {
    return sendSuccess(res, await service.updateProfile(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/**
 * Đổi mật khẩu của người dùng hiện tại sau khi xác minh mật khẩu cũ.
 */
export async function changePassword(req, res, next) {
  try {
    return sendSuccess(res, await service.changePassword(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/**
 * Liệt kê danh sách địa chỉ giao hàng của người dùng hiện tại.
 */
export async function listAddresses(req, res, next) {
  try {
    return sendSuccess(res, await service.listAddresses(req.user.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Tạo địa chỉ giao hàng mới (hoặc tái sử dụng địa chỉ trùng khớp đã lưu).
 */
export async function createAddress(req, res, next) {
  try {
    const result = await service.createAddress(req.user.id, req.body);
    return result.reused ? sendSuccess(res, result) : sendCreated(res, result);
  } catch (err) {
    return next(err);
  }
}

/**
 * Cập nhật một địa chỉ giao hàng thuộc sở hữu người dùng.
 */
export async function updateAddress(req, res, next) {
  try {
    return sendSuccess(res, await service.updateAddress(req.user.id, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/**
 * Xóa một địa chỉ giao hàng của người dùng.
 */
export async function deleteAddress(req, res, next) {
  try {
    return sendSuccess(res, await service.deleteAddress(req.user.id, req.params.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Liệt kê danh sách người dùng phục vụ trang quản trị (có lọc và phân trang).
 */
export async function listAdminUsers(req, res, next) {
  try {
    const { rows, meta } = await service.listAdminUsers(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/**
 * Tạo tài khoản nhân sự nội bộ mới từ trang quản trị.
 */
export async function createAdminUser(req, res, next) {
  try {
    return sendCreated(res, await service.createAdminUser(req, req.body));
  } catch (err) {
    return next(err);
  }
}

/**
 * Cập nhật trạng thái hoặc vai trò của tài khoản người dùng từ trang quản trị.
 */
export async function updateAdminUser(req, res, next) {
  try {
    return sendSuccess(res, await service.updateAdminUser(req, req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/**
 * Liệt kê tất cả vai trò trong hệ thống.
 */
export async function listRoles(_req, res, next) {
  try {
    return sendSuccess(res, await service.listRoles());
  } catch (err) {
    return next(err);
  }
}

/**
 * Tạo vai trò nhân sự mới.
 */
export async function createRole(req, res, next) {
  try {
    return sendCreated(res, await service.createRole(req, req.body));
  } catch (err) {
    return next(err);
  }
}

/**
 * Liệt kê toàn bộ danh mục quyền hạn trong hệ thống.
 */
export async function listPermissions(_req, res, next) {
  try {
    return sendSuccess(res, await service.listPermissions());
  } catch (err) {
    return next(err);
  }
}

/**
 * Liệt kê các quyền đang được gán cho một vai trò.
 */
export async function listRolePermissions(req, res, next) {
  try {
    return sendSuccess(res, await service.listRolePermissions(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/**
 * Cập nhật lại tập quyền gán cho một vai trò.
 */
export async function updateRolePermissions(req, res, next) {
  try {
    return sendSuccess(res, await service.updateRolePermissions(req, req.params.id, req.body.permissionIds));
  } catch (err) {
    return next(err);
  }
}
