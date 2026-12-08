import { ZodError } from 'zod';
import { AppError, Errors } from '../shared/errors.js';
import { logger } from '../shared/logger.js';

// Ẩn log lỗi 4xx/validation khi chạy bộ test để giữ output test sạch sẽ
const IS_TEST_RUNNER = process.argv.some((arg) => arg.includes('tests'));

/**
 * Middleware xử lý route không tồn tại, chuyển tiếp lỗi 404 về errorHandler.
 */
export function notFoundHandler(_req, _res, next) {
  next(Errors.notFound('Không tìm thấy đường dẫn API'));
}

/**
 * Middleware xử lý lỗi tập trung cho toàn bộ ứng dụng Express.
 */
export function errorHandler(err, req, res, _next) {
  const requestId = req.requestId || 'unknown';

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error('Application error', {
        requestId,
        method: req.method,
        path: req.originalUrl,
        code: err.code,
        message: err.message,
      });
    } else if (!IS_TEST_RUNNER) {
      logger.warn('Request rejected', {
        requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode: err.statusCode,
        code: err.code,
        message: err.message,
      });
    }
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
      requestId,
    });
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    if (!IS_TEST_RUNNER) {
      logger.warn('Validation failed', { requestId, method: req.method, path: req.originalUrl, details });
    }
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dữ liệu gửi lên không hợp lệ',
        details,
      },
      requestId,
    });
  }

  if (err?.name === 'MulterError') {
    return res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message: err.message,
      },
      requestId,
    });
  }

  // Ánh xạ lỗi trùng khóa duy nhất MySQL sang HTTP 409 kèm thông báo rõ ràng
  if (err?.code === 'ER_DUP_ENTRY') {
    const duplicate = /uq_users_phone/.test(err.sqlMessage || err.message || '')
      ? 'Phone number is already registered'
      : /uq_users_email/.test(err.sqlMessage || err.message || '')
        ? 'Email is already registered'
        : null;
    return res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: duplicate || 'Dữ liệu đã tồn tại trong hệ thống',
      },
      requestId,
    });
  }

  if (err?.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Dữ liệu tham chiếu không tồn tại',
      },
      requestId,
    });
  }

  logger.error('Unhandled error', {
    requestId,
    name: err?.name,
    message: err?.message,
  });

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Lỗi hệ thống, vui lòng thử lại sau',
    },
    requestId,
  });
}
