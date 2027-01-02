// GoArts AI - Main Server Entry Point
import env, { validateConfig } from './config/env.js';
import dns from 'node:dns';
dns.setServers(['8.8.8.8', '8.8.4.4']);
import express from 'express';
import './core/asyncErrors.js';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { seedDatabase } from './seed/seedData.js';
import { connectMongo } from './db/mongo.js';
import { moveInlineDocuments } from './core/verification.js';
import { loadAllFromMongo, syncAllToMongo } from './db/inMemoryDb.js';
import { correlationMiddleware, logger } from './core/logger.js';
import { metricsMiddleware } from './core/metrics.js';
import { globalErrorHandler } from './core/response.js';
import authRoutes from './routes/auth.js';
import artistRoutes from './routes/artists.js';
import bookingRoutes from './routes/bookings.js';
import adminRoutes from './routes/admin.js';
import aiRoutes from './routes/ai.js';
import aiToolsRoutes from './routes/aiTools.js';
import aiStudioRoutes from './routes/aiStudio.js';
import studioTemplatesRoutes from './routes/studioTemplates.js';
import eventPhotosRoutes from './routes/eventPhotos.js';
import postsRoutes from './routes/posts.js';
import miscRoutes from './routes/misc.js';
import eventRoutes from './routes/events.js';
import revenueRoutes from './routes/revenue.js';
import paymentRoutes, { paymentWebhook } from './routes/payments.js';
import planServicesRoutes from './routes/planServices.js';
import supportRoutes from './routes/support.js';
import { hideCelebritySamples } from './core/sampleArtists.js';
import { startPaymentJobs } from './core/paymentJobs.js';
import systemV1Routes from './modules/system/system.routes.js';
import orgsV1Routes from './modules/orgs/orgs.routes.js';
import workflowsV1Routes from './modules/workflows/workflows.routes.js';
import documentsV1Routes from './modules/documents/documents.routes.js';
import sharingV1Routes from './modules/sharing/sharing.routes.js';
import aiAgentsV1Routes from './modules/ai-agents/aiAgents.routes.js';
import notificationsV1Routes from './modules/notifications/notifications.routes.js';
import integrationsV1Routes from './modules/integrations/integrations.routes.js';
import searchV1Routes from './modules/search/search.routes.js';

validateConfig();

const app = express();
const PORT = env.port;
const allowedOrigins = env.allowedOrigins;

// ── Security & Proxy ────────────────────────────────────────
// Required for Render and reverse proxies to correctly forward client IPs
app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// Parse allowed origins dynamically (handles trailing slashes, comma-separated URLs, and *.vercel.app)
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);

    const cleanOrigin = origin.replace(/\/+$/, '');

    if (allowedOrigins.includes(cleanOrigin)) {
      return callback(null, true);
    }

    return callback(new Error('Origin not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Workspace-Id', 'X-Correlation-Id'],
  credentials: true,
}));

// Rate limiting (generous for active dashboard polling and interactive pilot use)
const generalLimiter = rateLimit({ 
  windowMs: 15 * 60 * 1000, 
  max: 50000, 
  skip: () => process.env.NODE_ENV !== 'production',
  message: { error: 'Too many requests. Please try again later.' } 
});
const authLimiter = rateLimit({ 
  windowMs: 15 * 60 * 1000, 
  max: 5000, 
  skip: () => process.env.NODE_ENV !== 'production',
  message: { error: 'Too many authentication attempts. Please try again later.' } 
});

app.use('/api/', generalLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// ── Middleware ─────────────────────────────────────────────
app.use(correlationMiddleware);
app.use(metricsMiddleware);
// Must come before express.json(): the webhook signature covers the exact raw bytes.
app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), paymentWebhook);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan(env.isProd ? 'combined' : 'dev'));

// Never serve the uploads folder directly. Vault files are private and are only sent by
// /api/v1/documents/:id/download, which checks sign-in and permission.

// ── Legacy Routes (Preserved 100% Backwards-Compatible) ────
app.use('/api/auth', authRoutes);
app.use('/api/artists', artistRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes, aiToolsRoutes, aiStudioRoutes, studioTemplatesRoutes, eventPhotosRoutes);
app.use('/api/posts', postsRoutes);
app.use('/api/revenue', revenueRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/plan-services', planServicesRoutes);
app.use('/api/support', supportRoutes);
app.use('/api', miscRoutes);

// ── Enterprise v1 Modular API Routes ───────────────────────
app.use('/api/v1/system', systemV1Routes);
app.use('/api/v1', orgsV1Routes);
app.use('/api/v1/workflows', workflowsV1Routes);
app.use('/api/v1/documents', documentsV1Routes);
app.use('/api/v1/shares', sharingV1Routes);
app.use('/api/v1/ai-agents', aiAgentsV1Routes);
app.use('/api/v1/notifications', notificationsV1Routes);
app.use('/api/v1/integrations', integrationsV1Routes);
app.use('/api/v1/search', searchV1Routes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'GoArts AI API', version: '2.0.0', timestamp: new Date().toISOString() });
});

// ── Error Handler ──────────────────────────────────────────
app.use(globalErrorHandler);

// 404
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found.' });
});

// ── Start ──────────────────────────────────────────────────

async function start() {
  const mongo = await connectMongo();

  // Production must always use MongoDB Atlas
  if (!mongo && process.env.NODE_ENV === 'production') {
    throw new Error('MongoDB connection is required in production. Server startup stopped.');
  }

  const loadedCount = mongo ? await loadAllFromMongo() : 0;
  await moveInlineDocuments();

  if (mongo && loadedCount === 0) {
    // Never seed an empty production database automatically
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Production database is empty. Automatic demo seeding is disabled.');
    }

    console.log('🌱 No existing data found. Initializing development seed data...');
    await seedDatabase(false);
    await syncAllToMongo();
  } else if (!mongo) {
    // Development-only in-memory fallback
    console.log('⚠️ MongoDB unavailable. Using development in-memory data.');
    await seedDatabase(false);
  } else {
    console.log(`📦 Loaded ${loadedCount} documents from MongoDB.`);
    console.log('🔒 Existing database records are preserved.');
  }

  await hideCelebritySamples();
  startPaymentJobs();

  app.listen(PORT, () => {
    console.log(`\n🚀 GoArts AI API running on port ${PORT}`);
    console.log(`📊 Health Check: http://localhost:${PORT}/api/health`);
    console.log(`🍃 Database Status: ${mongo ? 'Connected to MongoDB Atlas' : 'Development In-Memory Mode'}`);
    console.log(`\n🌍 Allowed Frontend Origin(s): ${allowedOrigins.join(', ')}\n`);
  });
}


export { app, start };
export default app;

if (process.env.NODE_ENV !== 'test') {
  start();
}
