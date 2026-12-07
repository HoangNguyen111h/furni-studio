function normalizeText(value) {
  return String(value ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('vi');
}

function normalizePhone(value) {
  const digits = String(value ?? '').replace(/\D/gu, '');
  return digits.startsWith('84') && digits.length === 11 ? `0${digits.slice(2)}` : digits;
}

export function sameDeliveryAddress(saved, input) {
  return normalizeText(saved.recipient_name) === normalizeText(input.recipientName)
    && normalizePhone(saved.phone) === normalizePhone(input.phone)
    && normalizeText(saved.province) === normalizeText(input.province)
    && normalizeText(saved.district) === normalizeText(input.district)
    && normalizeText(saved.ward) === normalizeText(input.ward)
    && normalizeText(saved.street_address) === normalizeText(input.streetAddress);
}
