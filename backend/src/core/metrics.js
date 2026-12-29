// GoArts AI - Real-Time System Health & API Performance Telemetry
const MAX_SAMPLES = 500;

const state = {
  startedAt: Date.now(),
  totalRequests: 0,
  totalErrors: 0,
  statusBuckets: { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 },
  latenciesMs: [],
  routeStats: new Map(),
  recentErrors: [],
  activeSseClients: 0,
};

export function metricsMiddleware(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
    state.totalRequests += 1;

    const status = res.statusCode;
    if (status >= 500) {
      state.statusBuckets['5xx'] += 1;
      state.totalErrors += 1;
      state.recentErrors.unshift({
        ts: new Date().toISOString(),
        method: req.method,
        path: req.originalUrl,
        status,
        correlationId: req.correlationId,
      });
      if (state.recentErrors.length > 50) state.recentErrors.pop();
    } else if (status >= 400) {
      state.statusBuckets['4xx'] += 1;
    } else if (status >= 300) {
      state.statusBuckets['3xx'] += 1;
    } else {
      state.statusBuckets['2xx'] += 1;
    }

    state.latenciesMs.push(elapsedMs);
    if (state.latenciesMs.length > MAX_SAMPLES) state.latenciesMs.shift();

    const routeKey = `${req.method} ${req.baseUrl || ''}${req.route?.path || req.path}`;
    const existing = state.routeStats.get(routeKey) || { count: 0, totalMs: 0, errors: 0 };
    existing.count += 1;
    existing.totalMs += elapsedMs;
    if (status >= 500) existing.errors += 1;
    state.routeStats.set(routeKey, existing);
  });
  next();
}

export function incrementSseClients(delta) {
  state.activeSseClients = Math.max(0, state.activeSseClients + delta);
}

export function getMetricsSnapshot() {
  const sorted = [...state.latenciesMs].sort((a, b) => a - b);
  const avgMs = sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0;
  const p95Ms = sorted.length ? sorted[Math.floor(sorted.length * 0.95)] || sorted[sorted.length - 1] : 0;

  const topRoutes = Array.from(state.routeStats.entries())
    .map(([route, s]) => ({
      route,
      count: s.count,
      avgMs: Number((s.totalMs / s.count).toFixed(2)),
      errors: s.errors,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);

  const mem = process.memoryUsage();

  return {
    uptimeSeconds: Math.floor((Date.now() - state.startedAt) / 1000),
    totalRequests: state.totalRequests,
    totalErrors: state.totalErrors,
    errorRatePercent: state.totalRequests
      ? Number(((state.totalErrors / state.totalRequests) * 100).toFixed(2))
      : 0,
    statusBuckets: { ...state.statusBuckets },
    latency: {
      avgMs: Number(avgMs.toFixed(2)),
      p95Ms: Number(p95Ms.toFixed(2)),
      sampleSize: sorted.length,
    },
    activeSseClients: state.activeSseClients,
    memoryMb: {
      rss: Math.round(mem.rss / 1048576),
      heapUsed: Math.round(mem.heapUsed / 1048576),
      heapTotal: Math.round(mem.heapTotal / 1048576),
    },
    topRoutes,
    recentErrors: state.recentErrors.slice(0, 20),
  };
}
