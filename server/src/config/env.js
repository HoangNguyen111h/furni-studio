import 'dotenv/config';

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const publicHttpsOrigin = (() => {
  try {
    const url = new URL(process.env.PUBLIC_API_URL || '');
    return url.protocol === 'https:' ? url.origin : '';
  } catch { return ''; }
})();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: toInt(process.env.PORT, 3000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',

  db: {
    host: process.env.DB_HOST || '',
    port: toInt(process.env.DB_PORT, 4000),
    user: process.env.DB_USER || '',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'furniture',
    sslCaPath: process.env.DB_SSL_CA_PATH || '',
    poolLimit: toInt(process.env.DB_POOL_LIMIT, 10),
  },

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || '',
    refreshSecret: process.env.JWT_REFRESH_SECRET || '',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '2h',
    refreshExpiresDays: toInt(process.env.JWT_REFRESH_EXPIRES_DAYS, 30),
  },

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    uploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET || '',
  },

  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    chatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite',
  },

  ai: {
    chatDailyLimit: toInt(process.env.AI_CHAT_DAILY_LIMIT, 50),
    guestChatLimit: toInt(process.env.AI_GUEST_CHAT_LIMIT, 10),
    maxImageMb: toInt(process.env.AI_MAX_IMAGE_MB, 10),
  },

  payment: {
    bankDetailsEncryptionKey: process.env.BANK_DETAILS_ENCRYPTION_KEY || '',
    tmnCode: process.env.VNPAY_TMN_CODE || process.env.VNP_TMN_CODE || '',
    hashSecret: process.env.VNPAY_HASH_SECRET || process.env.VNP_HASH_SECRET || '',
    payUrl: process.env.VNPAY_PAY_URL || process.env.VNP_API_URL || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    returnUrl: publicHttpsOrigin ? `${publicHttpsOrigin}/api/v1/payments/vnpay/return` : '',
    ipnUrl: publicHttpsOrigin ? `${publicHttpsOrigin}/api/v1/payments/vnpay/ipn` : '',
    clientResultUrl: process.env.FRONTEND_PAYMENT_RESULT_URL || `${process.env.CLIENT_ORIGIN || 'http://localhost:5173'}/payment/return`,
    expireMinutes: toInt(process.env.ORDER_PAYMENT_EXPIRE_MINUTES, 15),
  },
};
