import crypto from 'node:crypto';
import { getCloudinary } from '../../config/cloudinary.js';
import { env } from '../../config/env.js';
import { hasValidImageMagicBytes } from '../../middleware/limits.js';
import { Errors } from '../../shared/errors.js';
import { withTransaction } from '../../shared/transaction.js';
import * as repo from './catalog.repository.js';
import { attachReviewImages } from '../media/attachments.repository.js';

/** Lấy danh sách danh mục đang hoạt động cho trang công khai. */
export async function getPublicCategories() {
  return repo.findActiveCategories();
}

/** Lấy danh sách sản phẩm công khai có lọc và phân trang. */
export async function getPublicProducts(query, pagination) {
  return repo.findPublicProducts(query, pagination);
}

/** Lấy chi tiết sản phẩm công khai kèm biến thể, hình ảnh và đánh giá đã duyệt. */
export async function getPublicProductDetail(idOrSlug) {
  const product = await repo.findActiveProductById(idOrSlug);
  if (!product) throw Errors.notFound('Product not found');
  const [variants, images, reviews] = await Promise.all([
    repo.findActiveVariantsByProductId(product.id, { detailed: true }),
    repo.findProductImages(product.id),
    repo.findApprovedReviewsByProductId(product.id),
  ]);
  return { ...product, variants, images, reviews: await attachReviewImages(reviews) };
}

/** Lấy danh sách biến thể đang hoạt động của sản phẩm công khai theo ID hoặc slug. */
export async function getPublicProductVariants(idOrSlug) {
  if (/^\d+$/.test(String(idOrSlug))) {
    return repo.findActiveVariantsByProductId(idOrSlug);
  }
  const product = await repo.findActiveProductById(idOrSlug);
  if (!product) throw Errors.notFound('Product not found');
  return repo.findActiveVariantsByProductId(product.id);
}

/** Lấy toàn bộ bản ghi thuộc tính cho trang quản trị. */
export async function listAttributes(table) {
  return repo.findAttributes(table);
}

/** Lấy danh sách thuộc tính đang hoạt động cho trang công khai. */
export async function listPublicAttributes(table) {
  return repo.findActiveAttributes(table);
}

/** Tạo mới bản ghi thuộc tính. */
export async function createAttribute(table, data, hasHex = false) {
  return { id: await repo.insertAttribute(table, data, hasHex) };
}

/** Cập nhật bản ghi thuộc tính theo ID. */
export async function updateAttribute(table, id, data, hasHex = false) {
  const affected = await repo.updateAttribute(table, id, data, hasHex);
  if (affected === 0) throw Errors.notFound(`${table} item not found`);
  return { updated: true };
}

/** Lấy toàn bộ danh mục cho trang quản trị. */
export async function listAdminCategories() {
  return repo.findAllCategories();
}

/** Tạo mới danh mục sản phẩm. */
export async function createCategory(data) {
  return { id: await repo.insertCategory(data) };
}

/** Cập nhật thông tin danh mục sản phẩm, chặn trường hợp tự làm cha của chính mình. */
export async function updateCategory(id, data) {
  if (data.parentId && String(data.parentId) === String(id)) {
    throw Errors.badRequest('Category cannot be its own parent');
  }
  const affected = await repo.updateCategory(id, data);
  if (affected === 0) throw Errors.notFound('Category not found');
  return { updated: true };
}

/** Lấy danh sách sản phẩm cho trang quản trị. */
export async function listAdminProducts(query, pagination) {
  return repo.findAdminProducts(query, pagination);
}

/** Lấy chi tiết sản phẩm kèm toàn bộ biến thể, ảnh và phong cách cho trang quản trị. */
export async function getAdminProductDetail(id) {
  const product = await repo.findProductById(id);
  if (!product) throw Errors.notFound('Product not found');
  const [variants, images, styleIds] = await Promise.all([
    repo.findAllVariantsByProductId(id),
    repo.findProductImages(id),
    repo.findProductStyleIds(id),
  ]);
  return { ...product, variants, images, styleIds };
}

/** Tạo sản phẩm mới (tự động tìm hoặc tạo thương hiệu theo tên nếu cần). */
export async function createProduct(data) {
  const id = await withTransaction(async (conn) => {
    const payload = { ...data };
    if (!payload.brandId && payload.brandName) {
      payload.brandId = await repo.findOrCreateBrandByName(conn, payload.brandName);
    }
    delete payload.brandName;
    const productId = await repo.insertProduct(conn, payload);
    if (payload.styleIds?.length) {
      await repo.replaceProductStyles(conn, productId, payload.styleIds);
    }
    return productId;
  });
  return { id };
}

/** Cập nhật thông tin sản phẩm, bắt buộc có ít nhất 1 biến thể ACTIVE trước khi phát hành. */
export async function updateProduct(id, data) {
  await withTransaction(async (conn) => {
    const payload = { ...data };
    if (!payload.brandId && payload.brandName) {
      payload.brandId = await repo.findOrCreateBrandByName(conn, payload.brandName);
    }
    delete payload.brandName;
    // Không cho phép phát hành sản phẩm khi chưa có biến thể đang bán
    if (payload.status === 'ACTIVE') {
      const activeCount = await repo.countActiveVariants(conn, id);
      if (activeCount === 0) {
        throw Errors.conflict('Cannot publish product without at least one ACTIVE variant');
      }
    }
    const affected = await repo.updateProduct(conn, id, payload);
    if (affected === 0) throw Errors.notFound('Product not found');
    if (payload.styleIds) {
      await repo.replaceProductStyles(conn, id, payload.styleIds);
    }
  });
  return { updated: true };
}

/** Cập nhật trạng thái hàng loạt cho danh sách sản phẩm trong một transaction. */
export async function bulkUpdateProductStatus({ ids, status }) {
  // Khử trùng lặp và sắp xếp theo thứ tự tăng dần để tránh deadlock khi khóa nhiều dòng
  const uniqueIds = [...new Set(ids)].sort((a, b) =>
    BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0
  );
  return withTransaction(async (conn) => {
    const [locked] = await conn.query(
      'SELECT id FROM products WHERE id IN (?) ORDER BY id FOR UPDATE',
      [uniqueIds]
    );
    if (locked.length !== uniqueIds.length) {
      throw Errors.notFound('Một số sản phẩm đã chọn không còn tồn tại. Hãy tải lại danh sách.');
    }
    if (status === 'ACTIVE') {
      const [ready] = await conn.query(
        "SELECT DISTINCT product_id FROM product_variants WHERE product_id IN (?) AND status = 'ACTIVE'",
        [uniqueIds]
      );
      const readyIds = new Set(ready.map((row) => String(row.product_id)));
      const missing = uniqueIds.filter((id) => !readyIds.has(id));
      if (missing.length) {
        throw Errors.conflict(
          `Sản phẩm #${missing.join(', #')} chưa có SKU đang hoạt động; chưa cập nhật sản phẩm nào.`
        );
      }
    }
    await conn.query('UPDATE products SET status = ? WHERE id IN (?)', [status, uniqueIds]);
    return { updated: uniqueIds.length };
  });
}

/** Cập nhật trạng thái hàng loạt cho danh mục hoặc thuộc tính trong một transaction. */
export async function bulkUpdateAttributeStatus({ type, ids, status }) {
  // Khử trùng lặp và sắp xếp ID tăng dần để khóa dòng nhất quán, tránh deadlock
  const uniqueIds = [...new Set(ids)].sort((a, b) =>
    BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0
  );
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      `SELECT id FROM ${type} WHERE id IN (?) ORDER BY id FOR UPDATE`,
      [uniqueIds]
    );
    if (rows.length !== uniqueIds.length) {
      throw Errors.notFound('Một số mục đã chọn không còn tồn tại. Hãy tải lại danh sách.');
    }
    await conn.query(`UPDATE ${type} SET status = ? WHERE id IN (?)`, [status, uniqueIds]);
    return { updated: uniqueIds.length };
  });
}

/** Tạo mới biến thể (SKU) cho sản phẩm, tự sinh mã SKU nếu không truyền. */
export async function createVariant(productId, data) {
  const sku =
    data.sku?.trim() || `FS-${productId}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const id = await withTransaction((conn) => repo.insertVariant(conn, productId, { ...data, sku }));
  return { id, sku };
}

/** Cập nhật thông tin biến thể theo ID. */
export async function updateVariant(id, data) {
  const affected = await repo.updateVariant(id, data);
  if (affected === 0) throw Errors.notFound('Variant not found');
  return { updated: true };
}

/** Tải lên ảnh sản phẩm qua URL ngoài hoặc file upload lên Cloudinary. */
export async function uploadProductImage({ productId, userId, file, body }) {
  const imageUrl = String(body?.imageUrl || '').trim();
  const variantId = body?.variantId ? String(body.variantId) : null;
  const isPrimary = body?.isPrimary === 'true' || body?.isPrimary === true;
  const sortOrder = Number.parseInt(body?.sortOrder, 10) || 0;

  if (imageUrl) {
    if (!/^https?:\/\/\S+$/i.test(imageUrl) || imageUrl.length > 255) {
      throw Errors.badRequest('Đường dẫn ảnh phải là URL http/https hợp lệ (tối đa 255 ký tự)');
    }
    if (variantId && !(await repo.variantBelongsToProduct(variantId, productId))) {
      throw Errors.badRequest('Variant does not belong to this product');
    }
    const id = await withTransaction((conn) =>
      repo.insertExternalProductImage(conn, {
        userId,
        productId,
        variantId,
        isPrimary,
        sortOrder,
        imageUrl,
        assetId: `ext:${crypto.randomUUID()}`,
      })
    );
    return { id, publicId: imageUrl };
  }

  if (!file || !hasValidImageMagicBytes(file.buffer)) {
    throw Errors.badRequest('Invalid image file (JPEG, PNG, or WebP required)');
  }

  if (variantId && !(await repo.variantBelongsToProduct(variantId, productId))) {
    throw Errors.badRequest('Variant does not belong to this product');
  }

  const cloudinary = getCloudinary();
  const uploadOptions = {
    folder: `honloang/products/${productId}`,
    type: 'upload',
    resource_type: 'image',
    ...(env.cloudinary.uploadPreset ? { upload_preset: env.cloudinary.uploadPreset } : {}),
  };
  const uploadResult = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(uploadOptions, (err, out) =>
      err ? reject(err) : resolve(out)
    );
    stream.end(file.buffer);
  });

  const sha = crypto.createHash('sha256').update(file.buffer).digest('hex');

  let id;
  try {
    id = await withTransaction((conn) =>
      repo.insertProductImage(conn, {
        userId,
        productId,
        variantId,
        isPrimary,
        sortOrder,
        file,
        uploadResult,
        sha,
      })
    );
  } catch (err) {
    // Dọn tài nguyên trên Cloudinary nếu lưu DB thất bại để tránh ảnh mồ côi
    await cloudinary.uploader.destroy(uploadResult.public_id, { type: 'upload' }).catch(() => {});
    throw err;
  }

  return { id, publicId: uploadResult.public_id };
}

/** Đặt một ảnh làm ảnh đại diện chính của sản phẩm. */
export async function setPrimaryProductImage(id) {
  const image = await repo.findProductImageById(id);
  if (!image) throw Errors.notFound('Product image not found');

  await withTransaction((conn) => repo.setPrimaryProductImage(conn, id, image.product_id));
  return { id: String(id), isPrimary: true };
}

/** Xóa ảnh sản phẩm khỏi DB và xóa trên Cloudinary nếu là ảnh upload không còn tham chiếu. */
export async function deleteProductImage(id) {
  const image = await repo.findProductImageById(id);
  if (!image) throw Errors.notFound('Product image not found');

  const shouldDestroy = await withTransaction((conn) =>
    repo.deleteProductImage(conn, id, image.media_id)
  );
  if (shouldDestroy && image.delivery_type === 'upload') {
    await getCloudinary()
      .uploader.destroy(image.public_id, { type: 'upload' })
      .catch(() => {});
  }

  return { deleted: true };
}

