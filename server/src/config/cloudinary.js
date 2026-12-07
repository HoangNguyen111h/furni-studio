import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';
import { AppError } from '../shared/errors.js';

let configured = false;

export function getCloudinary() {
  if (!env.cloudinary.cloudName || !env.cloudinary.apiKey || !env.cloudinary.apiSecret) {
    throw new AppError(503, 'CLOUDINARY_NOT_CONFIGURED', 'Cloudinary credentials are not configured');
  }

  if (!configured) {
    cloudinary.config({
      cloud_name: env.cloudinary.cloudName,
      api_key: env.cloudinary.apiKey,
      api_secret: env.cloudinary.apiSecret,
      secure: true,
    });
    configured = true;
  }

  return cloudinary;
}
