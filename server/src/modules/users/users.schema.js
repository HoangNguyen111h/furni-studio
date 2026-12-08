import { z } from 'zod';
import { normalizeVnPhone, VN_PHONE_REGEX } from '../../shared/phone.js';

const vnPhone = z
  .string()
  .transform((v) => v.replace(/[\s.-]/g, ''))
  .refine((v) => VN_PHONE_REGEX.test(v), 'Invalid Vietnamese phone number')
  .transform(normalizeVnPhone);

/** Schema cập nhật họ tên và số điện thoại cá nhân. */
export const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(150).optional(),
  phone: z.union([vnPhone, z.literal('')]).optional(),
});

/** Schema đổi mật khẩu cá nhân. */
export const changePasswordSchema = z.object({
  currentPassword: z.string(),
  newPassword: z.string().min(8).max(128),
});

/** Schema tạo mới địa chỉ giao hàng. */
export const addressSchema = z.object({
  recipientName: z.string().min(2).max(150),
  phone: z.string().min(8).max(20),
  province: z.string().min(1).max(150),
  district: z.string().max(150).optional(),
  ward: z.string().min(1).max(150),
  streetAddress: z.string().min(1).max(500),
  isDefault: z.boolean().optional(),
});

/** Schema cập nhật từng phần địa chỉ giao hàng. */
export const addressPatchSchema = addressSchema.partial();

/** Schema quản trị viên cập nhật trạng thái hoặc vai trò người dùng. */
export const adminUpdateUserSchema = z.object({
  status: z.enum(['ACTIVE', 'LOCKED']).optional(),
  roleId: z.string().optional(),
});

/** Schema quản trị viên tạo tài khoản nhân sự nội bộ. */
export const adminCreateUserSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ').max(255),
  password: z
    .string()
    .min(8, 'Mật khẩu tối thiểu 8 ký tự')
    .max(128)
    .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), 'Mật khẩu phải gồm cả chữ và số'),
  fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự').max(150),
  phone: z.union([vnPhone, z.literal('')]).optional(),
  roleId: z.string(),
});

/** Schema cập nhật danh sách quyền của vai trò. */
export const updateRolePermissionsSchema = z.object({
  permissionIds: z.array(z.string()).max(30),
});

/** Schema tạo mới vai trò nhân sự. */
export const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{1,31}$/, 'Mã vai trò gồm chữ in hoa, số hoặc dấu gạch dưới (2-32 ký tự)'),
  name: z.string().trim().min(2).max(100),
  permissionIds: z.array(z.string()).max(30).default([]),
});
