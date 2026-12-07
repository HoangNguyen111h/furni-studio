import crypto from 'node:crypto';
import { getCloudinary } from '../../config/cloudinary.js';
import { env } from '../../config/env.js';
import { hasValidImageMagicBytes } from '../../middleware/limits.js';
import { Errors } from '../../shared/errors.js';
import { withTransaction } from '../../shared/transaction.js';
import * as repo from './catalog.repository.js';
import { attachReviewImages } from '../media/attachments.repository.js';

export async function getPublicCategories() {
  return repo.findActiveCategories();
}

export async function getPublicProducts(query, pagination) {
  return repo.findPublicProducts(query, pagination);
}

export async function getPublicProductDetail(id) {
  const product = await repo.findActiveProductById(id);
  if (!product) throw Errors.notFound('Product not found');
  const [variants, images, reviews] = await Promise.all([
    repo.findActiveVariantsByProductId(id, { detailed: true }),
    repo.findProductImages(id),
    repo.findApprovedReviewsByProductId(id),
  ]);
  return { ...product, variants, images, reviews: await attachReviewImages(reviews) };
}

export async function getPublicProductVariants(id) {
  return repo.findActiveVariantsByProductId(id);
}

export async function listAttributes(table) {
  return repo.findAttributes(table);
}

export async function listPublicAttributes(table) {
  return repo.findActiveAttributes(table);
}

export async function createAttribute(table, data, hasHex = false) {
  return { id: await repo.insertAttribute(table, data, hasHex) };
}

export async function updateAttribute(table, id, data, hasHex = false) {
  const affected = await repo.updateAttribute(table, id, data, hasHex);
  if (affected === 0) throw Errors.notFound(`${table} item not found`);
  return { updated: true };
}

export async function listAdminCategories() {
  return repo.findAllCategories();
}

export async function createCategory(data) {
  return { id: await repo.insertCategory(data) };
}

export async function updateCategory(id, data) {
  if (data.parentId && String(data.parentId) === String(id)) {
    throw Errors.badRequest('Category cannot be its own parent');
  }
  const affected = await repo.updateCategory(id, data);
  if (affected === 0) throw Errors.notFound('Category not found');
  return { updated: true };
}

export async function listAdminProducts(query, pagination) {
  return repo.findAdminProducts(query, pagination);
}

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

export async function updateProduct(id, data) {
  await withTransaction(async (conn) => {
    const payload = { ...data };
    if (!payload.brandId && payload.brandName) {
      payload.brandId = await repo.findOrCreateBrandByName(conn, payload.brandName);
    }
    delete payload.brandName;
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

export async function bulkUpdateProductStatus({ ids, status }) {
  const uniqueIds = [...new Set(ids)].sort((a, b) => BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0);
  return withTransaction(async (conn) => {
    const [locked] = await conn.query('SELECT id FROM products WHERE id IN (?) ORDER BY id FOR UPDATE', [uniqueIds]);
    if (locked.length !== uniqueIds.length) throw Errors.notFound('Một số sản phẩm đã chọn không còn tồn tại. Hãy tải lại danh sách.');
    if (status === 'ACTIVE') {
      const [ready] = await conn.query("SELECT DISTINCT product_id FROM product_variants WHERE product_id IN (?) AND status = 'ACTIVE'", [uniqueIds]);
      const readyIds = new Set(ready.map((row) => String(row.product_id)));
      const missing = uniqueIds.filter((id) => !readyIds.has(id));
      if (missing.length) throw Errors.conflict(`Sản phẩm #${missing.join(', #')} chưa có SKU đang hoạt động; chưa cập nhật sản phẩm nào.`);
    }
    await conn.query('UPDATE products SET status = ? WHERE id IN (?)', [status, uniqueIds]);
    return { updated: uniqueIds.length };
  });
}

export async function bulkUpdateAttributeStatus({ type, ids, status }) {
  const uniqueIds = [...new Set(ids)].sort((a, b) => BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0);
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(`SELECT id FROM ${type} WHERE id IN (?) ORDER BY id FOR UPDATE`, [uniqueIds]);
    if (rows.length !== uniqueIds.length) throw Errors.notFound('Một số mục đã chọn không còn tồn tại. Hãy tải lại danh sách.');
    await conn.query(`UPDATE ${type} SET status = ? WHERE id IN (?)`, [status, uniqueIds]);
    return { updated: uniqueIds.length };
  });
}

export async function createVariant(productId, data) {
  const sku = data.sku?.trim() || `FS-${productId}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const id = await withTransaction((conn) => repo.insertVariant(conn, productId, { ...data, sku }));
  return { id, sku };
}

export async function updateVariant(id, data) {
  const affected = await repo.updateVariant(id, data);
  if (affected === 0) throw Errors.notFound('Variant not found');
  return { updated: true };
}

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
    const stream = cloudinary.uploader.upload_stream(
      uploadOptions,
      (err, out) => (err ? reject(err) : resolve(out))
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
    await cloudinary.uploader.destroy(uploadResult.public_id, { type: 'upload' }).catch(() => {});
    throw err;
  }

  return { id, publicId: uploadResult.public_id };
}

export async function setPrimaryProductImage(id) {
  const image = await repo.findProductImageById(id);
  if (!image) throw Errors.notFound('Product image not found');

  await withTransaction((conn) => repo.setPrimaryProductImage(conn, id, image.product_id));
  return { id: String(id), isPrimary: true };
}

export async function deleteProductImage(id) {
  const image = await repo.findProductImageById(id);
  if (!image) throw Errors.notFound('Product image not found');

  const shouldDestroy = await withTransaction((conn) => repo.deleteProductImage(conn, id, image.media_id));
  if (shouldDestroy && image.delivery_type === 'upload') {
    await getCloudinary()
      .uploader.destroy(image.public_id, { type: 'upload' })
      .catch(() => {});
  }

  return { deleted: true };
}

