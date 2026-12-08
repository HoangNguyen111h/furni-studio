import { apiRequest } from '../../services/api.js';

/**
 * Gửi yêu cầu gửi email khôi phục mật khẩu cho tài khoản.
 * @param {string} email
 */
export function requestPasswordReset(email) {
  return apiRequest('/auth/forgot-password', { method: 'POST', body: { email } });
}

/**
 * Đặt lại mật khẩu mới bằng token khôi phục từ email.
 * @param {string} token
 * @param {string} newPassword
 */
export function resetPassword(token, newPassword) {
  return apiRequest('/auth/reset-password', { method: 'POST', body: { token, newPassword } });
}
