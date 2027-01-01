// GoArts AI - Send errors from async route handlers to the error middleware
import Layer from 'express/lib/router/layer.js';

// Express 4 ignores the promise an async handler returns, so one failed request became an
// unhandled rejection and stopped the whole server for everyone.
Layer.prototype.handle_request = function handleRequest(req, res, next) {
  const fn = this.handle;
  if (fn.length > 3) return next(); // error middleware, not a request handler
  try {
    const result = fn(req, res, next);
    if (result && typeof result.catch === 'function') {
      result.catch((err) => (res.headersSent ? res.destroy(err) : next(err || new Error('Request failed.'))));
    }
  } catch (err) {
    next(err);
  }
};
