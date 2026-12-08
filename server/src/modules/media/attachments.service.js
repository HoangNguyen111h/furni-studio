import crypto from 'node:crypto';
import multer from 'multer';
import { getCloudinary } from '../../config/cloudinary.js';
import { hasValidImageMagicBytes } from '../../middleware/limits.js';
import { Errors } from '../../shared/errors.js';
import { withTransaction } from '../../shared/transaction.js';

const MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Giải mã trường `payload` JSON khi gửi multipart/form-data kèm tệp ảnh. */
export function parseImagePayload(body) {
  if (body?.payload === undefined) return body;
  if (typeof body.payload !== 'string') throw Errors.badRequest('Dữ liệu gửi lên không hợp lệ');
  try {
    return JSON.parse(body.payload);
  } catch {
    throw Errors.badRequest('Dữ liệu gửi lên không phải JSON hợp lệ');
  }
}

function matchesImageType(file) {
  // Đối chiếu chữ ký magic bytes khớp với MIME type khai báo để chống giả mạo đuôi tệp
  if (!MIME_TYPES.has(file.mimetype) || !hasValidImageMagicBytes(file.buffer)) return false;
  const buffer = file.buffer;
  if (file.mimetype === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (file.mimetype === 'image/png') {
    return buffer
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  return (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

/** Middleware Multer nhận tối đa 5 ảnh đính kèm (tối đa 5MB/ảnh, lưu trên bộ nhớ). */
export const imageAttachments = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5, fields: 1 },
  fileFilter: (_req, file, cb) =>
    MIME_TYPES.has(file.mimetype)
      ? cb(null, true)
      : cb(Errors.badRequest('Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP')),
}).array('images', 5);

/**
 * Tải danh sách ảnh lên Cloudinary rồi chạy hàm `persist` trong một transaction.
 * Nếu lưu DB thất bại, tự động xóa các ảnh vừa tải lên để tránh rác trên Cloudinary.
 */
export async function saveWithImages({
  files,
  ownerUserId,
  purpose,
  folder,
  privateImages = false,
  persist,
}) {
  if (files.some((file) => !matchesImageType(file))) {
    throw Errors.badRequest('Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP hợp lệ');
  }
  const cloudinary = files.length ? getCloudinary() : null;
  const uploaded = [];
  try {
    for (const file of files) {
      const data = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder,
            type: privateImages ? 'authenticated' : 'upload',
            resource_type: 'image',
          },
          (err, result) => (err ? reject(err) : resolve(result))
        );
        stream.end(file.buffer);
      });
      uploaded.push({
        data,
        file,
        sha: crypto.createHash('sha256').update(file.buffer).digest('hex'),
      });
    }
    return await withTransaction((conn) => persist(conn, uploaded, { ownerUserId, purpose }));
  } catch (err) {
    // Dọn dẹp toàn bộ ảnh đã upload nếu giao dịch DB gặp lỗi
    await Promise.allSettled(
      uploaded.map(({ data }) =>
        cloudinary.uploader.destroy(data.public_id, {
          type: privateImages ? 'authenticated' : 'upload',
          resource_type: 'image',
          invalidate: true,
        })
      )
    );
    throw err;
  }
}
