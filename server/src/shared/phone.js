/** Biểu thức chính quy kiểm tra số điện thoại di động Việt Nam (+84, 84 hoặc 0). */
export const VN_PHONE_REGEX = /^(?:\+84|84|0)[35789]\d{8}$/;

/**
 * Chuẩn hóa số điện thoại Việt Nam về đầu số 0 và loại bỏ ký tự phân cách.
 */
export function normalizeVnPhone(phone) {
  const compact = phone.replace(/[\s.-]/g, '');
  if (compact.startsWith('+84')) return `0${compact.slice(3)}`;
  if (compact.startsWith('84')) return `0${compact.slice(2)}`;
  return compact;
}
