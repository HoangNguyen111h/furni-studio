export const VN_PHONE_REGEX = /^(?:\+84|84|0)[35789]\d{8}$/;

export function normalizeVnPhone(phone) {
  const compact = phone.replace(/[\s.-]/g, '');
  return compact.startsWith('+84') ? `0${compact.slice(3)}`
    : compact.startsWith('84') ? `0${compact.slice(2)}` : compact;
}
