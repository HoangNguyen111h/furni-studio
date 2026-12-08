/**
 * Lớp lỗi nghiệp vụ chuẩn hóa kèm HTTP statusCode và mã lỗi ứng dụng.
 */
export class AppError extends Error {
  constructor(statusCode, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/**
 * Factory tạo nhanh các lỗi HTTP phổ biến trong ứng dụng.
 */
export const Errors = {
  badRequest: (message, details) => new AppError(400, 'BAD_REQUEST', message, details),
  unauthorized: (message = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', message),
  forbidden: (message = 'Insufficient permissions') => new AppError(403, 'FORBIDDEN', message),
  notFound: (message = 'Resource not found') => new AppError(404, 'NOT_FOUND', message),
  conflict: (message, details) => new AppError(409, 'CONFLICT', message, details),
  tooManyRequests: (message = 'Rate limit or quota exceeded') => new AppError(429, 'RATE_LIMIT_EXCEEDED', message),
  internal: (message = 'Internal server error') => new AppError(500, 'INTERNAL_ERROR', message),
};
