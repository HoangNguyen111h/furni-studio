const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '';

export function resolveMediaUrl(publicId, version = '1', { transform = '', fallback = null } = {}) {
  const id = String(publicId || '').trim();
  if (!id) return fallback;
  if (/^(https?:\/\/|\/)/i.test(id)) return id;
  if (!CLOUD_NAME) return fallback;
  const prefix = transform ? `${transform}/` : '';
  return `https://res.cloudinary.com/${CLOUD_NAME}/image/upload/${prefix}v${version || '1'}/${id}`;
}
