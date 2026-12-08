import { Errors } from '../../shared/errors.js';
import { parsePagination } from '../../shared/response.js';
import { insertAttachment } from '../media/attachments.repository.js';
import { saveWithImages } from '../media/attachments.service.js';
import * as repo from './marketing.repository.js';

/** Lấy danh sách mã giảm giá cho trang quản trị kèm phân trang và bộ lọc. */
export async function listCoupons(query) {
  const { page, limit, offset } = parsePagination(query);
  const q = typeof query.q === 'string' && query.q.trim() ? query.q.trim() : null;
  const status =
    typeof query.status === 'string' && ['ACTIVE', 'INACTIVE'].includes(query.status)
      ? query.status
      : null;
  const { rows, total } = await repo.findAdminCoupons({ limit, offset, q, status });
  return { rows, meta: { page, limit, total } };
}

/** Tạo mới mã giảm giá. */
export async function createCoupon(body) {
  return { id: await repo.insertCoupon(body) };
}

/** Cập nhật trạng thái mã giảm giá theo ID. */
export async function updateCouponStatus(id, status) {
  const affected = await repo.updateCouponStatus(id, status);
  if (!affected) throw Errors.notFound('Voucher not found');
  return { updated: true };
}

/** Lấy danh sách banner cho trang quản trị kèm phân trang. */
export async function listBanners(query = {}) {
  const { page, limit, offset } = parsePagination(query);
  const { rows, total } = await repo.findAdminBanners({ limit, offset });
  return { rows, meta: { page, limit, total } };
}

/** Tạo mới banner từ tệp ảnh tải lên Cloudinary hoặc liên kết mediaId upload có sẵn. */
export async function createBanner(body, file = null, userId = null) {
  if (file) {
    const id = await saveWithImages({
      files: [file],
      ownerUserId: userId,
      purpose: 'BANNER',
      folder: 'honloang/banners',
      persist: async (conn, uploads) => {
        const mediaId = await insertAttachment(conn, {
          ownerUserId: userId,
          purpose: 'BANNER',
          uploaded: uploads[0],
        });
        return repo.insertBanner({ ...body, mediaId }, conn);
      },
    });
    return { id };
  }
  if (!body.mediaId) throw Errors.badRequest('Banner image or mediaId is required');
  // Banner công khai yêu cầu asset upload đang hoạt động để dựng URL ảnh an toàn
  const media = await repo.findActiveUploadMediaById(body.mediaId);
  if (!media) throw Errors.badRequest('Banner image must be an active public media asset');
  return { id: await repo.insertBanner(body) };
}

/** Cập nhật thông tin banner theo ID. */
export async function updateBanner(id, body) {
  const affected = await repo.updateBanner(id, body);
  if (!affected) throw Errors.notFound('Banner not found');
  return { updated: true };
}

/** Lấy danh sách bộ sưu tập cho trang quản trị kèm phân trang. */
export async function listCollections(query = {}) {
  const { page, limit, offset } = parsePagination(query);
  const { rows, total } = await repo.findAdminCollections({ limit, offset });
  return { rows, meta: { page, limit, total } };
}

/** Tạo mới bộ sưu tập sản phẩm. */
export async function createCollection(body) {
  return { id: await repo.insertCollection(body) };
}

/** Cập nhật thông tin bộ sưu tập theo ID. */
export async function updateCollection(id, body) {
  const affected = await repo.updateCollection(id, body);
  if (!affected) throw Errors.notFound('Collection not found');
  return { updated: true };
}

/** Lấy danh sách sản phẩm thuộc bộ sưu tập. */
export async function listCollectionProducts(collectionId) {
  return repo.findCollectionProducts(collectionId);
}

/** Thêm sản phẩm vào bộ sưu tập. */
export async function addCollectionProduct(collectionId, productId) {
  await repo.addCollectionProduct(collectionId, productId);
  return { added: true };
}

/** Gỡ sản phẩm khỏi bộ sưu tập. */
export async function removeCollectionProduct(collectionId, productId) {
  const affected = await repo.removeCollectionProduct(collectionId, productId);
  if (!affected) throw Errors.notFound('Collection product not found');
  return { removed: true };
}
