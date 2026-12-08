import { Router } from 'express';
import { getPool } from '../../config/db.js';
import { getCloudinary } from '../../config/cloudinary.js';
import { authenticate } from '../../middleware/auth.js';
import { isInternalRole } from '../../middleware/permission.js';
import { Errors } from '../../shared/errors.js';

const router = Router();
const RETURN_EVIDENCE_PERMISSIONS = [
  'orders.manage',
  'returns.manage',
  'returns.view',
  'returns.review',
  'returns.pickup',
  'returns.receive',
];

/** Kiểm tra quyền truy cập tệp media riêng tư (chủ sở hữu, ADMIN hoặc nhân sự có quyền tương ứng). */
export function canAccessPrivateMedia(user, asset) {
  if (!user) return false;
  if (asset.owner_user_id && String(asset.owner_user_id) === String(user.id)) return true;
  if (user.role === 'ADMIN') return true;
  if (!isInternalRole(user.role)) return false;

  const perms = user.permissions || [];
  if (asset.purpose === 'RETURN_EVIDENCE') {
    return RETURN_EVIDENCE_PERMISSIONS.some((code) => perms.includes(code));
  }
  if (asset.purpose === 'REVIEW_IMAGE') {
    return perms.includes('support.manage');
  }
  return false;
}

/** Route proxy tải nội dung media có xác thực và ký URL tạm thời từ Cloudinary. */
router.get('/:id/content', authenticate, async (req, res, next) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query(
      'SELECT * FROM media_assets WHERE id = ? AND (expires_at IS NULL OR expires_at > NOW(3)) LIMIT 1',
      [req.params.id]
    );
    if (rows.length === 0) throw Errors.notFound('Media not found');
    const asset = rows[0];

    if (asset.status !== 'ACTIVE') {
      throw Errors.notFound('Media is no longer available');
    }

    if (asset.delivery_type === 'authenticated' && !canAccessPrivateMedia(req.user, asset)) {
      throw Errors.forbidden('Access denied to private media');
    }

    const cloudinary = getCloudinary();
    const signedUrl = cloudinary.url(asset.public_id, {
      type: asset.delivery_type,
      sign_url: true,
      secure: true,
      version: asset.version,
    });

    const upstream = await fetch(signedUrl);
    if (!upstream.ok) {
      throw Errors.internal('Failed to fetch media from storage');
    }

    const arrayBuf = await upstream.arrayBuffer();
    res.setHeader('Content-Type', asset.mime_type);
    // Không cho trình duyệt/proxy lưu cache nội dung media riêng tư
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(Buffer.from(arrayBuf));
  } catch (err) {
    return next(err);
  }
});

export default router;
