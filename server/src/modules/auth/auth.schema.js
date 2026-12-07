import { z } from 'zod';
import { normalizeVnPhone, VN_PHONE_REGEX } from '../../shared/phone.js';

export { VN_PHONE_REGEX } from '../../shared/phone.js';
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

export const registerSchema = z.object({
  email: z.string().email().max(254),
  password: strongPassword,
  fullName: z.string().min(2).max(150),
  phone: vnPhone.optional(),
});

export const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email().max(254),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16).max(256),
  newPassword: strongPassword,
});
