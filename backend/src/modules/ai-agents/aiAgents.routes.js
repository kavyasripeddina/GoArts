// GoArts AI - Enterprise AI Agent Orchestrator, Context, Quotas, Execution History & HITL Approvals
import express from 'express';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { PERMISSIONS, getQuotaForPlan } from '../../config/permissions.js';
import { asyncHandler, sendSuccess, sendCreated } from '../../core/response.js';
import { BadRequestError, ForbiddenError, NotFoundError, QuotaExceededError } from '../../core/errors.js';
import { repos } from '../../core/repository.js';
import { db, newId, now } from '../../db/inMemoryDb.js';
import { planEventWithGemini, chatWithGemini } from '../../services/geminiService.js';
import { createWorkflowInstance } from '../workflows/workflows.routes.js';
import { dispatchEnterpriseNotification } from '../notifications/notifications.routes.js';
import env from '../../config/env.js';

const router = express.Router();

const AGENT_CATALOG = [
  {
    id: 'event-architect',
    name: 'AI Event Production Architect',
    category: 'Planning',
    provider: env.ai.geminiConfigured ? 'Google Gemini' : 'Rule-Based Engine',
    requiresHumanApprovalByDefault: false,
    description: 'Synthesizes full event blueprints, budget splits, artist lineups, and technical stage riders.',
  },
  {
    id: 'talent-matcher',
    name: 'AI Talent Curation & Matching Agent',
    category: 'Discovery',
    provider: 'GoArts Matching Engine + Gemini',
    requiresHumanApprovalByDefault: false,
    description: 'Ranks verified performers by venue fit, budget headroom, language, and responsiveness.',
  },
  {
    id: 'booking-concierge',
    name: 'AI Booking & Proposal Concierge',
    category: 'Operations',
    provider: env.ai.geminiConfigured ? 'Google Gemini' : 'GoArts Concierge',
    requiresHumanApprovalByDefault: true,
    description: 'Drafts customized booking proposals or event gig briefs and queues for human approval before dispatch.',
  },
  {
    id: 'creative-director',
    name: 'AI Creative Poster & Reel Director',
    category: 'Marketing',
    provider: 'GoArts Creative Canvas + Gemini',
    requiresHumanApprovalByDefault: true,
    description: 'Generates 300 DPI concert posters and 9:16 vertical promotional video reel scripts.',
  },
  {
    id: 'gig-showrunner',
    name: 'AI Live Gig Showrunner',
    category: 'Artist Ops',
    provider: 'GoArts Showrunner Engine',
    requiresHumanApprovalByDefault: false,
    description: 'Builds BPM-paced setlists, audio channel patch lists, and soundcheck runsheets.',
  },
];

// Agent Catalog & Live Telemetry Summary
router.get(
  '/catalog',
  authenticate,
  asyncHandler(async (req, res) => {
    const executions = db.aiExecutions || [];
    const approvals = db.aiApprovals || [];
    const enriched = AGENT_CATALOG.map((agent) => {
      const runs = executions.filter((e) => e.agentId === agent.id);
      const pendingApprovals = approvals.filter((a) => a.agentId === agent.id && a.status === 'pending').length;
      const avgLatencyMs = runs.length
        ? Math.round(runs.reduce((s, r) => s + (r.latencyMs || 0), 0) / runs.length)
        : 0;
      return {
        ...agent,
        totalRuns: runs.length,
        successRate: runs.length ? Math.round((runs.filter((r) => r.status !== 'failed').length / runs.length) * 100) : 100,
        avgLatencyMs,
        pendingApprovals,
      };
    });
    sendSuccess(res, { agents: enriched });
  })
);

// Execute AI Agent Task with Quota Enforcement, Workspace Context, History & Optional HITL Gate
router.post(
  '/execute',
  authenticate,
  requirePermission(PERMISSIONS.AI_EXECUTE),
  asyncHandler(async (req, res) => {
    const {
      agentId = 'event-architect',
      prompt,
      context = {},
      requireHumanApproval = null,
    } = req.body;

    const agent = AGENT_CATALOG.find((a) => a.id === agentId);
    if (!agent) throw new BadRequestError('Unknown AI agent ID.');
    if (!prompt || !String(prompt).trim()) throw new BadRequestError('Prompt or task instruction is required.');

    // Workspace Quota Enforcement
    const org = req.workspaceId ? await repos.organizations.findById(req.workspaceId) : null;
    const plan = org?.plan || 'pro';
    const quota = getQuotaForPlan(plan);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const usedThisMonth = (db.aiExecutions || []).filter(
      (e) => (e.orgId === req.workspaceId || e.userId === req.user.id) && new Date(e.createdAt) >= monthStart
    ).length;

    if (usedThisMonth >= quota.aiExecutionsPerMonth) {
      throw new QuotaExceededError(
        `Monthly AI execution quota (${quota.aiExecutionsPerMonth}) exceeded for ${quota.label}.`
      );
    }

    const startMs = Date.now();
    let output = null;
    let providerUsed = agent.provider;

    if (agentId === 'event-architect') {
      const gem = await planEventWithGemini({
        description: prompt,
        eventType: context.eventType,
        city: context.city,
        budget: context.budget,
        audienceSize: context.audienceSize,
      });
      if (gem?.plan) {
        output = gem.plan;
        providerUsed = gem.plan.source;
      } else {
        const b = Number(context.budget) || 150000;
        output = {
          interpretedRequirements: {
            eventType: context.eventType || 'Custom Celebration',
            city: context.city || 'Hyderabad',
            budget: `₹${b.toLocaleString('en-IN')}`,
            audienceSize: context.audienceSize || '300 guests',
          },
          suggestedCategories: ['Singer', 'DJ', 'Sound & Lighting'],
          budgetAllocation: [
            { category: 'Headline Artist', allocated: Math.round(b * 0.55), note: 'Primary live act' },
            { category: 'Opening / DJ Act', allocated: Math.round(b * 0.25), note: 'Crowd warm-up & afterparty' },
            { category: 'Stage Audio & Lighting Rider', allocated: Math.round(b * 0.2), note: 'Line array & stage monitors' },
          ],
          recommendations: [
            'Lock headline artist with 50% escrow advance at least 30 days ahead.',
            'Confirm Aadhaar KYC verification and technical rider before soundcheck.',
          ],
        };
      }
    } else {
      const chatRes = await chatWithGemini({ message: prompt });
      if (chatRes?.response) {
        output = chatRes;
        providerUsed = chatRes.source || 'Google Gemini';
      } else {
        output = {
          summary: `Agent "${agent.name}" processed your instruction.`,
          recommendations: [
            `Task context captured for ${context.eventType || 'Enterprise Event'} (${context.city || 'Pan-India'}).`,
            'Recommended next step: Review generated brief and trigger approval workflow.',
          ],
          suggestions: [
            'Convert output into a formal Workflow',
            'Attach to Event Gig Brief',
            'Share with Workspace Team',
          ],
        };
      }
    }

    const latencyMs = Date.now() - startMs;
    const needsApproval =
      requireHumanApproval !== null
        ? Boolean(requireHumanApproval)
        : Boolean(org?.settings?.requireAiApproval || agent.requiresHumanApprovalByDefault);

    const execRecord = await repos.aiExecutions.create({
      id: newId(),
      orgId: req.workspaceId || null,
      userId: req.user.id,
      userName: req.user.name,
      agentId: agent.id,
      agentName: agent.name,
      prompt: String(prompt).trim(),
      context,
      providerUsed,
      latencyMs,
      output,
      status: needsApproval ? 'awaiting_approval' : 'completed',
    });

    let approvalRecord = null;
    if (needsApproval) {
      const wf = await createWorkflowInstance({
        orgId: req.workspaceId,
        title: `HITL AI Approval: ${agent.name}`,
        category: 'ai_governance',
        entityType: 'ai_execution',
        entityId: execRecord.id,
        createdBy: req.user.id,
        requiresApproval: true,
        slaHours: 24,
      });

      approvalRecord = await repos.aiApprovals.create({
        id: newId(),
        executionId: execRecord.id,
        workflowId: wf.id,
        orgId: req.workspaceId || null,
        agentId: agent.id,
        agentName: agent.name,
        requestedBy: req.user.id,
        requestedByName: req.user.name,
        promptSummary: String(prompt).slice(0, 200),
        status: 'pending',
        decidedBy: null,
        decisionNote: '',
      });
    }

    sendCreated(res, {
      execution: execRecord,
      approval: approvalRecord,
      quota: { used: usedThisMonth + 1, limit: quota.aiExecutionsPerMonth, plan },
    });
  })
);

// Execution History
router.get(
  '/executions',
  authenticate,
  asyncHandler(async (req, res) => {
    const { agentId, status, page = 1, limit = 25 } = req.query;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    let items = (db.aiExecutions || []).filter((e) => {
      if (isAdmin) return true;
      if (req.workspaceId && e.orgId === req.workspaceId && req.workspaceRole === 'manager') return true;
      return e.userId === req.user.id;
    });
    if (agentId) items = items.filter((e) => e.agentId === agentId);
    if (status) items = items.filter((e) => e.status === status);
    items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const total = items.length;
    sendSuccess(res, {
      executions: items.slice((safePage - 1) * safeLimit, safePage * safeLimit),
      pagination: { total, page: safePage, limit: safeLimit, pages: Math.max(1, Math.ceil(total / safeLimit)) },
    });
  })
);

// Human-in-the-Loop (HITL) Approval Queue & Decision
router.get(
  '/approvals',
  authenticate,
  asyncHandler(async (req, res) => {
    const { status } = req.query;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    let items = (db.aiApprovals || []).filter((a) => {
      if (isAdmin) return true;
      if (req.workspaceId && a.orgId === req.workspaceId && req.workspaceRole === 'manager') return true;
      return a.requestedBy === req.user.id;
    });
    if (status) items = items.filter((a) => a.status === status);
    items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    sendSuccess(res, { approvals: items });
  })
);

router.put(
  '/approvals/:id/decide',
  authenticate,
  asyncHandler(async (req, res) => {
    const approval = await repos.aiApprovals.findById(req.params.id);
    if (!approval) throw new NotFoundError('AI approval request not found.');

    const canDecide =
      req.user.role === 'admin' ||
      req.user.role === 'super_admin' ||
      req.workspaceRole === 'manager' ||
      approval.requestedBy === req.user.id;
    if (!canDecide) {
      throw new ForbiddenError('Insufficient permissions to approve or reject AI execution.');
    }

    const { decision, note = '' } = req.body;
    if (!['approved', 'rejected'].includes(decision)) {
      throw new BadRequestError('decision must be "approved" or "rejected".');
    }

    const updatedApproval = await repos.aiApprovals.update(approval.id, {
      status: decision,
      decidedBy: req.user.id,
      decidedByName: req.user.name,
      decisionNote: note,
      decidedAt: now(),
    });

    await repos.aiExecutions.update(approval.executionId, {
      status: decision === 'approved' ? 'completed' : 'rejected',
      approvedBy: req.user.id,
    });

    if (approval.workflowId) {
      await repos.workflows.update(approval.workflowId, {
        status: decision,
        decidedBy: req.user.id,
        decidedAt: now(),
      });
    }

    if (approval.requestedBy !== req.user.id) {
      await dispatchEnterpriseNotification({
        userId: approval.requestedBy,
        type: 'ai_approval_decision',
        title: `AI Output ${decision.toUpperCase()}`,
        message: `${req.user.name} ${decision} your "${approval.agentName}" execution.`,
        entityType: 'ai_execution',
        entityId: approval.executionId,
      });
    }

    sendSuccess(res, { approval: updatedApproval });
  })
);

export default router;
