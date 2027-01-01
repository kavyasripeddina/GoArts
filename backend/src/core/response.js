// GoArts AI - Standardized API Response Envelope & Async Error Middleware
import env from '../config/env.js';
import { logger } from './logger.js';

export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export function sendSuccess(res, data = {}, meta = {}, statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    data,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta,
    },
  });
}

export function sendCreated(res, data = {}, meta = {}) {
  return sendSuccess(res, data, meta, 201);
}

export function sendPaginated(res, items, pagination, meta = {}) {
  return res.status(200).json({
    success: true,
    data: items,
    pagination,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta,
    },
  });
}

export function globalErrorHandler(err, req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const code = err.code || (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');

  logger.error(err.message || 'Unhandled server error', {
    correlationId: req.correlationId,
    method: req.method,
    path: req.originalUrl,
    status,
    code,
    userId: req.user?.id,
  });

  // Preserve `{ error: string }` for backwards-compatible frontend clients AND include enterprise envelope fields
  const isServerErr = status >= 500;
  const safeMessage =
    env.isProd && isServerErr && !err.expose ? 'Internal server error.' : err.message || 'Internal server error.';

  res.status(status).json({
    success: false,
    error: safeMessage,
    code,
    correlationId: req.correlationId,
    ...(err.details ? { details: err.details } : {}),
  });
}
