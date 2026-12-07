import crypto from 'node:crypto';
import { logger } from '../shared/logger.js';

const IS_TEST_RUNNER = process.argv.some((arg) => arg.includes('tests'));

export function requestIdMiddleware(req, res, next) {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && incoming.trim() && incoming.length <= 100
      ? incoming.trim()
      : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  if (!IS_TEST_RUNNER) {
    const start = Date.now();
    res.on('finish', () => {
      if (req.originalUrl === '/health') return;
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
      logger[level]('HTTP request', {
        requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
  }

  next();
}
