import { z } from 'zod';
import { normalizeVnPhone, VN_PHONE_REGEX } from '../../shared/phone.js';

export { VN_PHONE_REGEX } from '../../shared/phone.js';

/** Regex mật khẩu mạnh: 8–128 ký tự, chứa ít nhất một chữ cái và một chữ số. */
export const STRONG_PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;

const strongPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(STRONG_PASSWORD_REGEX, 'Password must include both letters and numbers');

const vnPhone = z
  .string()
  .transform((v) => v.replace(/[\s.-]/g, ''))
  .refine((v) => VN_PHONE_REGEX.test(v), 'Invalid Vietnamese phone number')
  .transform(normalizeVnPhone);

/** Schema kiểm tra dữ liệu đăng ký tài khoản. */
export const registerSchema = z.object({
  email: z.string().email().max(254),
  password: strongPassword,
  fullName: z.string().min(2).max(150),
  phone: vnPhone.optional(),
});

/** Schema kiểm tra dữ liệu đăng nhập. */
export const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

/** Schema yêu cầu gửi token đặt lại mật khẩu. */
export const forgotPasswordSchema = z.object({
  email: z.string().email().max(254),
});

/** Schema xác nhận đặt lại mật khẩu bằng token. */
export const resetPasswordSchema = z.object({
  token: z.string().min(16).max(256),
  newPassword: strongPassword,
});
