// GoArts AI - Structured Logger with Secret Redaction & Correlation IDs
import crypto from 'node:crypto';
import env from '../config/env.js';

const SENSITIVE_PATTERNS = [
  /AIza[a-zA-Z0-9_\-]{20,}/g,
  /Bearer\s+[a-zA-Z0-9\-._~+/]+=*/gi,
  /mongodb(\+srv)?:\/\/[^:\s]+:[^@\s]+@/gi,
  /"password"\s*:\s*"[^"]*"/gi,
];

export function redactSecrets(input) {
  let str = typeof input === 'string' ? input : JSON.stringify(input);
  if (!str) return '';
  for (const rx of SENSITIVE_PATTERNS) {
    str = str.replace(rx, '[REDACTED]');
  }
  return str;
}

const LOG_BUFFER = [];
const MAX_BUFFER = 250;

function writeLog(level, message, meta = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    message: redactSecrets(message),
    ...(meta && Object.keys(meta).length ? { meta: JSON.parse(redactSecrets(meta) || '{}') } : {}),
  };

  LOG_BUFFER.unshift(entry);
  if (LOG_BUFFER.length > MAX_BUFFER) LOG_BUFFER.pop();

  if (env.isTest && level === 'info') return;

  if (env.isProd) {
    const out = JSON.stringify(entry);
    if (level === 'error') console.error(out);
    else if (level === 'warn') console.warn(out);
    else console.log(out);
  } else {
    const tag = `[${entry.ts.slice(11, 19)}] [${level.toUpperCase()}]`;
    const metaStr = entry.meta ? ` ${JSON.stringify(entry.meta)}` : '';
    if (level === 'error') console.error(`${tag} ${entry.message}${metaStr}`);
    else if (level === 'warn') console.warn(`${tag} ${entry.message}${metaStr}`);
    else if (level !== 'debug') console.log(`${tag} ${entry.message}${metaStr}`);
  }
}

export const logger = {
  info: (msg, meta) => writeLog('info', msg, meta),
  warn: (msg, meta) => writeLog('warn', msg, meta),
  error: (msg, meta) => writeLog('error', msg, meta),
  debug: (msg, meta) => writeLog('debug', msg, meta),
  getRecentLogs: (limit = 100) => LOG_BUFFER.slice(0, limit),
};

export function correlationMiddleware(req, res, next) {
  const incoming = req.headers['x-correlation-id'] || req.headers['x-request-id'];
  const correlationId = incoming ? String(incoming).slice(0, 64) : crypto.randomUUID();
  req.correlationId = correlationId;
  res.setHeader('X-Correlation-Id', correlationId);
  next();
}
