function normalizeText(value) {
  return String(value ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('vi');
}

function normalizePhone(value) {
  const digits = String(value ?? '').replace(/\D/gu, '');
  // Quy đổi đầu số 84 (11 chữ số) về dạng 0xxxxxxxxx để so khớp nhất quán
  return digits.startsWith('84') && digits.length === 11 ? `0${digits.slice(2)}` : digits;
}

/**
 * So sánh địa chỉ giao hàng đã lưu và địa chỉ mới nhập (bỏ qua khác biệt hoa/thường và khoảng trắng).
 */
export function sameDeliveryAddress(saved, input) {
  return (
    normalizeText(saved.recipient_name) === normalizeText(input.recipientName) &&
    normalizePhone(saved.phone) === normalizePhone(input.phone) &&
    normalizeText(saved.province) === normalizeText(input.province) &&
    normalizeText(saved.district) === normalizeText(input.district) &&
    normalizeText(saved.ward) === normalizeText(input.ward) &&
    normalizeText(saved.street_address) === normalizeText(input.streetAddress)
  );
}
