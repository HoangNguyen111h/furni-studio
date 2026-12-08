const REDACTED_KEYS = new Set([
  'password',
  'password_hash',
  'token',
  'refreshToken',
  'accessToken',
  'secret',
  'authorization',
  'cookie',
  'base64',
  'imageBytes',
  'apiKey',
]);

const IS_TEST_RUNNER = process.argv.some((arg) => arg.includes('tests'));

/**
 * Ẩn các trường nhạy cảm (mật khẩu, token, secret...) trước khi ghi log.
 */
export function redactObject(value) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactObject);
  if (typeof value !== 'object') return value;

  const result = {};
  for (const [k, v] of Object.entries(value)) {
    if (REDACTED_KEYS.has(k) || k.toLowerCase().includes('secret') || k.toLowerCase().includes('password')) {
      result[k] = '[REDACTED]';
    } else {
      result[k] = redactObject(v);
    }
  }
  return result;
}

function formatReadable(level, message, safeMeta) {
  const time = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const tag = level.toUpperCase().padEnd(5, ' ');
  const entries = Object.entries(safeMeta).filter(([, v]) => v !== undefined);
  if (entries.length === 0) {
    return `[${time}] [${tag}] ${message}`;
  }

  const lines = entries.map(([k, v]) => {
    const formattedVal = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v);
    return `  ${k}: ${formattedVal}`;
  });
  const suffix = level === 'error' || level === 'warn' ? '\n' : '';
  return `[${time}] [${tag}] ${message}\n${lines.join('\n')}${suffix}`;
}

function writeLog(level, message, meta = {}) {
  const safeMeta = redactObject(meta);
  // Dùng log dạng đọc dễ ở dev; chuyển sang JSON có cấu trúc ở production hoặc test
  const usePretty = process.env.NODE_ENV !== 'production' && !IS_TEST_RUNNER;
  const output = usePretty
    ? formatReadable(level, message, safeMeta)
    : JSON.stringify({
        timestamp: new Date().toISOString(),
        level,
        message,
        ...safeMeta,
      });

  if (level === 'error') {
    console.error(output);
  } else {
    console.log(output);
  }
}

/**
 * Logger ứng dụng tự động che dữ liệu nhạy cảm cho info, warn và error.
 */
export const logger = {
  info: (message, meta) => writeLog('info', message, meta),
  warn: (message, meta) => writeLog('warn', message, meta),
  error: (message, meta) => writeLog('error', message, meta),
};
