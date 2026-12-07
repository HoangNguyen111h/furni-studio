import { apiRequest } from '../../services/api.js';

export function requestPasswordReset(email) {
  return apiRequest('/auth/forgot-password', { method: 'POST', body: { email } });
}

export function resetPassword(token, newPassword) {
  return apiRequest('/auth/reset-password', { method: 'POST', body: { token, newPassword } });
}
