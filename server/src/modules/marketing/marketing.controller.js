import { sendCreated, sendSuccess } from '../../shared/response.js';
import { createBannerSchema } from './marketing.schema.js';
import * as service from './marketing.service.js';
import * as repo from './marketing.repository.js';

/** Lấy danh sách banner đang hoạt động cho trang công khai. */
export async function getPublicBanners(_req, res, next) {
  try {
    return sendSuccess(res, await repo.findActiveBanners());
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách bộ sưu tập đang hoạt động cho trang công khai. */
export async function getPublicCollections(_req, res, next) {
  try {
    return sendSuccess(res, await repo.findActiveCollections());
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách mã giảm giá khả dụng cho người dùng hiện tại. */
export async function getPublicCoupons(req, res, next) {
  try {
    return sendSuccess(res, await repo.findActiveCoupons(req.user.id));
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách mã giảm giá cho trang quản trị. */
export async function listCoupons(req, res, next) {
  try {
    const { rows, meta } = await service.listCoupons(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/** Tạo mới mã giảm giá. */
export async function createCoupon(req, res, next) {
  try {
    return sendCreated(res, await service.createCoupon(req.body));
  } catch (err) {
    return next(err);
  }
}

/** Cập nhật trạng thái mã giảm giá. */
export async function updateCoupon(req, res, next) {
  try {
    return sendSuccess(res, await service.updateCouponStatus(req.params.id, req.body.status));
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách banner cho trang quản trị. */
export async function listBanners(req, res, next) {
  try {
    const { rows, meta } = await service.listBanners(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/** Tạo mới banner từ tệp ảnh tải lên hoặc mediaId có sẵn. */
export async function createBanner(req, res, next) {
  try {
    const raw = { ...req.body };
    // Loại bỏ chuỗi rỗng để Zod không báo lỗi URL không hợp lệ khi trường tùy chọn bị bỏ trống
    if (raw.targetUrl === '') delete raw.targetUrl;
    const body = createBannerSchema.parse(raw);
    return sendCreated(res, await service.createBanner(body, req.file || null, req.user.id));
  } catch (err) {
    return next(err);
  }
}

/** Cập nhật thông tin banner. */
export async function updateBanner(req, res, next) {
  try {
    return sendSuccess(res, await service.updateBanner(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách bộ sưu tập cho trang quản trị. */
export async function listCollections(req, res, next) {
  try {
    const { rows, meta } = await service.listCollections(req.query);
    return sendSuccess(res, rows, meta);
  } catch (err) {
    return next(err);
  }
}

/** Tạo mới bộ sưu tập sản phẩm. */
export async function createCollection(req, res, next) {
  try {
    return sendCreated(res, await service.createCollection(req.body));
  } catch (err) {
    return next(err);
  }
}

/** Cập nhật thông tin bộ sưu tập sản phẩm. */
export async function updateCollection(req, res, next) {
  try {
    return sendSuccess(res, await service.updateCollection(req.params.id, req.body));
  } catch (err) {
    return next(err);
  }
}

/** Lấy danh sách sản phẩm thuộc bộ sưu tập. */
export async function listCollectionProducts(req, res, next) {
  try {
    return sendSuccess(res, await service.listCollectionProducts(req.params.id));
  } catch (err) {
    return next(err);
  }
}

/** Thêm sản phẩm vào bộ sưu tập. */
export async function addCollectionProduct(req, res, next) {
  try {
    return sendCreated(res, await service.addCollectionProduct(req.params.id, req.body.productId));
  } catch (err) {
    return next(err);
  }
}

/** Gỡ sản phẩm khỏi bộ sưu tập. */
export async function removeCollectionProduct(req, res, next) {
  try {
    return sendSuccess(
      res,
      await service.removeCollectionProduct(req.params.id, req.params.productId)
    );
  } catch (err) {
    return next(err);
  }
}
