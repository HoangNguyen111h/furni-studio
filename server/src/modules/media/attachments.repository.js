import { getPool } from '../../config/db.js';

/** Lưu thông tin tệp đính kèm vừa tải lên Cloudinary vào bảng media_assets. */
export async function insertAttachment(conn, { ownerUserId, purpose, uploaded }) {
  const { data, file, sha } = uploaded;
  const [result] = await conn.query(
    `INSERT INTO media_assets (
       owner_user_id, public_id, asset_id, version, delivery_type,
       purpose, mime_type, width, height, bytes, sha256, status
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
    [
      ownerUserId,
      data.public_id,
      data.asset_id,
      String(data.version),
      data.type,
      purpose,
      file.mimetype,
      data.width || 0,
      data.height || 0,
      data.bytes || file.size,
      sha,
    ]
  );
  return String(result.insertId);
}

/** Gắn danh sách ảnh đang hoạt động vào từng đánh giá sản phẩm. */
export async function attachReviewImages(reviews) {
  if (!reviews.length) return reviews;
  const [images] = await getPool().query(
    `SELECT ri.review_id, ma.id, ma.public_id, ma.version
     FROM review_images ri
     JOIN media_assets ma
       ON ma.id = ri.media_id
      AND ma.status = 'ACTIVE'
     WHERE ri.review_id IN (?)
     ORDER BY ri.id`,
    [reviews.map((review) => review.id)]
  );
  const grouped = new Map();
  for (const image of images) {
    const key = String(image.review_id);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push({
      id: String(image.id),
      public_id: image.public_id,
      version: image.version,
    });
  }
  return reviews.map((review) => ({
    ...review,
    images: grouped.get(String(review.id)) || [],
  }));
}
