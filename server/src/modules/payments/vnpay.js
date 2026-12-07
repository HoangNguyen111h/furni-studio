import crypto from 'node:crypto';

// Sign the same encoded bytes that are sent in the URL.
export function signedFields(fields) {
  const params = new URLSearchParams();
  for (const key of Object.keys(fields).filter((key) => key.startsWith('vnp_') && key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType').sort()) {
    if (fields[key] !== undefined && fields[key] !== null && fields[key] !== '') params.set(key, String(fields[key]));
  }
  return params.toString();
}

export function signature(fields, secret) {
  return crypto.createHmac('sha512', secret).update(signedFields(fields), 'utf8').digest('hex');
}

export function verifySignature(fields, secret) {
  const provided = fields.vnp_SecureHash;
  if (typeof provided !== 'string' || !/^[a-f0-9]{128}$/i.test(provided) || !secret) return false;
  return crypto.timingSafeEqual(Buffer.from(provided, 'hex'), Buffer.from(signature(fields, secret), 'hex'));
}

export function vnpDate(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${value.year}${value.month}${value.day}${value.hour}${value.minute}${value.second}`;
}

export function createPaymentUrl({ amount, txnRef, ip, expiresAt, config, now = new Date() }) {
  if (!Number.isSafeInteger(Number(amount)) || Number(amount) <= 0) throw new Error('Invalid VND amount');
  if (!config.tmnCode || !config.hashSecret || !config.returnUrl) throw new Error('VNPay credentials and return URL are required');
  const fields = {
    vnp_Version: '2.1.0', vnp_Command: 'pay', vnp_TmnCode: config.tmnCode,
    vnp_Amount: String(BigInt(amount) * 100n), vnp_CurrCode: 'VND',
    vnp_TxnRef: txnRef, vnp_OrderInfo: `Thanh toan don hang ${txnRef}`,
    vnp_OrderType: 'other', vnp_Locale: 'vn', vnp_ReturnUrl: config.returnUrl,
    vnp_IpAddr: ip || '127.0.0.1', vnp_CreateDate: vnpDate(now),
    vnp_ExpireDate: vnpDate(new Date(expiresAt)),
  };
  const url = new URL(config.payUrl);
  url.search = signedFields(fields);
  url.searchParams.set('vnp_SecureHash', signature(fields, config.hashSecret));
  return url.toString();
}
