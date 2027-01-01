// GoArts AI - Integrations Registry, Outbound Webhooks (HMAC-SHA256), Partner API Keys & OpenAPI Docs
import express from 'express';
import crypto from 'node:crypto';
import { authenticate, requirePermission, requireVerified } from '../../middleware/auth.js';
import { PERMISSIONS, getQuotaForPlan } from '../../config/permissions.js';
import { asyncHandler, sendSuccess, sendCreated } from '../../core/response.js';
import { BadRequestError, ForbiddenError, NotFoundError, QuotaExceededError } from '../../core/errors.js';
import { repos } from '../../core/repository.js';
import { db, newId, now } from '../../db/inMemoryDb.js';
import env from '../../config/env.js';

const router = express.Router();

function hashKey(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

export async function triggerWebhookEvent(eventType, payload, orgId = null) {
  const hooks = (db.webhooks || []).filter(
    (w) => w.isActive && (!orgId || w.orgId === orgId) && (w.events?.includes('*') || w.events?.includes(eventType))
  );

  for (const hook of hooks) {
    const body = JSON.stringify({ event: eventType, timestamp: now(), data: payload });
    const signature = crypto.createHmac('sha256', hook.secret || 'goarts').update(body).digest('hex');
    let status = 'delivered';
    let httpStatus = 200;
    let errorMsg = '';

    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(hook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-GoArts-Event': eventType,
          'X-GoArts-Signature': `sha256=${signature}`,
        },
        body,
        signal: controller.signal,
      });
      clearTimeout(t);
      httpStatus = res.status;
      if (!res.ok) status = 'failed';
    } catch (err) {
      status = 'failed';
      httpStatus = 0;
      errorMsg = err.message;
    }

    await repos.webhookDeliveries.create({
      webhookId: hook.id,
      orgId: hook.orgId,
      eventType,
      status,
      httpStatus,
      errorMsg,
      signaturePrefix: signature.slice(0, 12),
    });
  }
}

// ── Third-Party Integrations Catalog & Status ─────────────────
router.get(
  '/catalog',
  authenticate,
  asyncHandler(async (req, res) => {
    const integrations = [
      {
        id: 'google-gemini',
        name: 'Google Gemini AI',
        category: 'Generative AI',
        configured: env.ai.geminiConfigured,
        status: env.ai.geminiConfigured ? 'connected' : 'not_configured',
        description: 'Writes event plans, show plans, answers, posters, reels and social posts.',
      },
      {
        id: 'azure-openai',
        name: 'Azure OpenAI',
        category: 'Generative AI',
        configured: env.ai.azureOpenAIConfigured,
        status: env.ai.azureOpenAIConfigured ? 'connected' : 'not_configured',
        description: 'Optional second choice for AI writing. Not in use until its key is set.',
      },
      {
        id: 'mongodb-atlas',
        name: 'MongoDB Atlas Cloud',
        category: 'Database',
        configured: Boolean(env.mongo.uri),
        status: 'connected',
        description: 'Multi-collection persistent store with strict unique & compound indexes.',
      },
      {
        id: 'smtp-email',
        name: 'SMTP / Email Dispatch',
        category: 'Messaging',
        configured: Boolean(env.email.smtpHost),
        status: env.email.smtpHost ? 'connected' : 'sandbox_outbox',
        description: 'Automated approval, SLA reminder, and booking milestone email alerts.',
      },
      {
        id: 'razorpay-escrow',
        name: 'Razorpay Payments',
        category: 'Payments',
        configured: env.payments.mode === 'razorpay',
        status:
          env.payments.mode === 'razorpay'
            ? env.payments.testKeys ? 'connected_test_mode' : 'connected'
            : env.payments.mode === 'simulated' ? 'simulated' : 'not_configured',
        description: '50% advance and 50% balance booking payments, plus monthly plans, each verified with Razorpay.',
      },
    ];
    sendSuccess(res, { integrations });
  })
);

// ── Outbound Webhooks CRUD & Test Ping ────────────────────────
router.get(
  '/webhooks',
  authenticate,
  asyncHandler(async (req, res) => {
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    const webhooks = (db.webhooks || []).filter((w) => {
      if (isAdmin) return true;
      if (req.workspaceId && w.orgId === req.workspaceId) return true;
      return w.createdBy === req.user.id;
    });
    const deliveries = (db.webhookDeliveries || [])
      .filter((d) => webhooks.some((w) => w.id === d.webhookId))
      .slice(-30)
      .reverse();
    sendSuccess(res, { webhooks, recentDeliveries: deliveries });
  })
);

router.post(
  '/webhooks',
  authenticate,
  requireVerified,
  requirePermission(PERMISSIONS.WEBHOOKS_MANAGE),
  asyncHandler(async (req, res) => {
    const { name, url, events = ['booking.created', 'booking.completed', 'workflow.approved'] } = req.body;
    if (!name || !url) throw new BadRequestError('Webhook name and target URL are required.');
    try {
      new URL(url);
    } catch {
      throw new BadRequestError('Invalid webhook URL format.');
    }

    const org = req.workspaceId ? await repos.organizations.findById(req.workspaceId) : null;
    const quota = getQuotaForPlan(org?.plan || 'pro');
    const existingCount = (db.webhooks || []).filter((w) => w.orgId === req.workspaceId && w.isActive).length;
    if (existingCount >= quota.maxWebhooks) {
      throw new QuotaExceededError(`Webhook limit (${quota.maxWebhooks}) reached for ${quota.label}.`);
    }

    const secret = `whsec_${crypto.randomBytes(18).toString('hex')}`;
    const webhook = await repos.webhooks.create({
      orgId: req.workspaceId || null,
      createdBy: req.user.id,
      name: String(name).trim(),
      url: String(url).trim(),
      events: Array.isArray(events) ? events : ['*'],
      secret,
      isActive: true,
    });

    sendCreated(res, { webhook });
  })
);

router.post(
  '/webhooks/:id/test',
  authenticate,
  requireVerified,
  requirePermission(PERMISSIONS.WEBHOOKS_MANAGE),
  asyncHandler(async (req, res) => {
    const hook = await repos.webhooks.findById(req.params.id);
    if (!hook) throw new NotFoundError('Webhook not found.');
    await triggerWebhookEvent('webhook.ping', { message: 'GoArts Enterprise test delivery', triggeredBy: req.user.email }, hook.orgId);
    sendSuccess(res, { tested: true });
  })
);

router.delete(
  '/webhooks/:id',
  authenticate,
  requirePermission(PERMISSIONS.WEBHOOKS_MANAGE),
  asyncHandler(async (req, res) => {
    const hook = await repos.webhooks.findById(req.params.id);
    if (!hook) throw new NotFoundError('Webhook not found.');
    if (hook.createdBy !== req.user.id && req.user.role !== 'admin') {
      throw new ForbiddenError('Insufficient permissions to delete webhook.');
    }
    await repos.webhooks.delete(hook.id);
    sendSuccess(res, { deletedId: hook.id });
  })
);

// ── Partner API Keys ──────────────────────────────────────────
router.get(
  '/api-keys',
  authenticate,
  asyncHandler(async (req, res) => {
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    const keys = (db.apiKeys || [])
      .filter((k) => (isAdmin ? true : k.userId === req.user.id || (req.workspaceId && k.orgId === req.workspaceId)))
      .map(({ keyHash, ...safe }) => safe);
    sendSuccess(res, { apiKeys: keys });
  })
);

router.post(
  '/api-keys',
  authenticate,
  requireVerified,
  requirePermission(PERMISSIONS.INTEGRATIONS_MANAGE),
  asyncHandler(async (req, res) => {
    const { name, scopes = ['read:artists', 'read:bookings', 'write:events'] } = req.body;
    if (!name || !String(name).trim()) throw new BadRequestError('API key name is required.');

    const rawKey = `ga_live_${crypto.randomBytes(20).toString('hex')}`;
    const record = await repos.apiKeys.create({
      orgId: req.workspaceId || null,
      userId: req.user.id,
      name: String(name).trim(),
      prefix: rawKey.slice(0, 14),
      keyHash: hashKey(rawKey),
      scopes,
      revokedAt: null,
      lastUsedAt: null,
    });

    await repos.auditLogs.create({
      adminId: req.user.id,
      action: 'api_key_issued',
      targetType: 'api_key',
      targetId: record.id,
      details: { name: record.name, scopes },
    });

    sendCreated(res, { apiKey: { ...record, keyHash: undefined, secretKey: rawKey } });
  })
);

router.delete(
  '/api-keys/:id',
  authenticate,
  requirePermission(PERMISSIONS.INTEGRATIONS_MANAGE),
  asyncHandler(async (req, res) => {
    const key = await repos.apiKeys.findById(req.params.id);
    if (!key) throw new NotFoundError('API key not found.');
    if (key.userId !== req.user.id && req.user.role !== 'admin') {
      throw new ForbiddenError('Cannot revoke another user API key.');
    }
    const updated = await repos.apiKeys.update(key.id, { revokedAt: now() });
    sendSuccess(res, { apiKey: updated });
  })
);

// ── OpenAPI 3.1 Specification ─────────────────────────────────
router.get('/openapi.json', (req, res) => {
  res.json({
    openapi: '3.1.0',
    info: {
      title: 'GoArts AI Enterprise Platform API',
      version: '2.0.0',
      description: 'Enterprise live entertainment marketplace, multi-tenant RBAC, workflow engine, DMS, sharing ACLs, AI agent orchestration, and escrow APIs.',
    },
    servers: [{ url: '/api/v1', description: 'Enterprise v1 API' }, { url: '/api', description: 'Core Compatibility API' }],
    paths: {
      '/v1/system/health': { get: { summary: 'System health & active module toggles' } },
      '/v1/system/metrics': { get: { summary: 'Real-time API latency, memory & status telemetry' } },
      '/v1/orgs': { get: { summary: 'List workspaces' }, post: { summary: 'Create workspace' } },
      '/v1/workflows': { get: { summary: 'List workflows & tasks' }, post: { summary: 'Create workflow' } },
      '/v1/documents': { get: { summary: 'List vault documents' }, post: { summary: 'Upload versioned document' } },
      '/v1/shares': { post: { summary: 'Share resource with user/team or expiring link' } },
      '/v1/ai-agents/execute': { post: { summary: 'Execute AI Agent with quota & HITL approval gate' } },
      '/v1/integrations/webhooks': { get: { summary: 'List webhooks' }, post: { summary: 'Register HMAC webhook' } },
      '/v1/search': { get: { summary: 'Global cross-entity search' } },
    },
  });
});

export default router;
