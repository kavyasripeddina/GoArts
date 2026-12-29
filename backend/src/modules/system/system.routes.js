// GoArts AI - Enterprise System Health, Telemetry & Settings Routes
import express from 'express';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { PERMISSIONS } from '../../config/permissions.js';
import { asyncHandler, sendSuccess } from '../../core/response.js';
import { getMetricsSnapshot } from '../../core/metrics.js';
import { logger } from '../../core/logger.js';
import { repos } from '../../core/repository.js';
import { isMongoConnected } from '../../db/mongo.js';
import { db } from '../../db/inMemoryDb.js';
import env from '../../config/env.js';

const router = express.Router();

const DEFAULT_MODULES = {
  aiEcosystem: true,
  aiPosterCreator: true,
  aiVideoReel: true,
  aiSocialManager: true,
  workflowsEngine: true,
  documentVault: true,
  shareCollaboration: true,
  webhooksAndApi: true,
  openGigsBoard: true,
  escrowMilestones: true,
};

async function getSettingsDoc() {
  let doc = await repos.systemSettings.findById('global_system_settings');
  if (!doc) {
    doc = await repos.systemSettings.create({
      id: 'global_system_settings',
      platformName: 'GoArts AI',
      maintenanceMode: false,
      escrowAdvancePercent: 50,
      requireAdminKycApproval: true,
      enforceMutualChatConsent: true,
      modules: { ...DEFAULT_MODULES },
      updatedBy: 'system',
    });
  }
  return doc;
}

// Public Enterprise Health Check
router.get(
  '/health',
  asyncHandler(async (req, res) => {
    const mongoOk = isMongoConnected();
    const settings = await getSettingsDoc();
    sendSuccess(res, {
      status: settings.maintenanceMode ? 'maintenance' : 'healthy',
      service: 'GoArts AI Enterprise API',
      version: '2.0.0',
      environment: env.nodeEnv,
      database: {
        provider: 'MongoDB Atlas',
        connected: mongoOk,
        mode: mongoOk ? 'persistent' : 'in-memory-fallback',
      },
      aiProviders: {
        gemini: env.ai.geminiConfigured,
        azureOpenAI: env.ai.azureOpenAIConfigured,
      },
      modules: settings.modules,
    });
  })
);

// System Metrics & Performance Telemetry (Admin / Monitor permission)
router.get(
  '/metrics',
  authenticate,
  requirePermission(PERMISSIONS.SYSTEM_MONITOR),
  asyncHandler(async (req, res) => {
    const metrics = getMetricsSnapshot();
    const collectionCounts = {};
    for (const key of Object.keys(db)) {
      collectionCounts[key] = Array.isArray(db[key]) ? db[key].length : 0;
    }
    sendSuccess(res, {
      ...metrics,
      databaseConnected: isMongoConnected(),
      collectionCounts,
    });
  })
);

// Recent Structured Application Logs (Admin / Monitor)
router.get(
  '/logs',
  authenticate,
  requirePermission(PERMISSIONS.SYSTEM_MONITOR),
  asyncHandler(async (req, res) => {
    const limit = Math.min(200, Number(req.query.limit) || 100);
    sendSuccess(res, { logs: logger.getRecentLogs(limit) });
  })
);

// Get & Update Global System Settings & Module Toggles
router.get(
  '/settings',
  authenticate,
  asyncHandler(async (req, res) => {
    const settings = await getSettingsDoc();
    sendSuccess(res, { settings });
  })
);

router.put(
  '/settings',
  authenticate,
  requirePermission(PERMISSIONS.SYSTEM_SETTINGS),
  asyncHandler(async (req, res) => {
    const current = await getSettingsDoc();
    const {
      platformName,
      maintenanceMode,
      escrowAdvancePercent,
      requireAdminKycApproval,
      enforceMutualChatConsent,
      modules,
    } = req.body;

    const updated = await repos.systemSettings.update('global_system_settings', {
      platformName: platformName || current.platformName,
      maintenanceMode:
        typeof maintenanceMode === 'boolean' ? maintenanceMode : current.maintenanceMode,
      escrowAdvancePercent:
        escrowAdvancePercent !== undefined
          ? Math.min(90, Math.max(10, Number(escrowAdvancePercent)))
          : current.escrowAdvancePercent,
      requireAdminKycApproval:
        typeof requireAdminKycApproval === 'boolean'
          ? requireAdminKycApproval
          : current.requireAdminKycApproval,
      enforceMutualChatConsent:
        typeof enforceMutualChatConsent === 'boolean'
          ? enforceMutualChatConsent
          : current.enforceMutualChatConsent,
      modules: modules ? { ...current.modules, ...modules } : current.modules,
      updatedBy: req.user.id,
    });

    await repos.auditLogs.create({
      adminId: req.user.id,
      action: 'system_settings_updated',
      targetType: 'system',
      targetId: 'global_system_settings',
      details: { updatedFields: Object.keys(req.body || {}) },
    });

    sendSuccess(res, { settings: updated });
  })
);

export default router;
