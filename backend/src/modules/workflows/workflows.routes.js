// GoArts AI - Enterprise Workflow & Task Approval Engine
import express from 'express';
import { authenticate, requirePermission, requireVerified } from '../../middleware/auth.js';
import { PERMISSIONS } from '../../config/permissions.js';
import { asyncHandler, sendSuccess, sendCreated } from '../../core/response.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../core/errors.js';
import { repos } from '../../core/repository.js';
import { db, newId, now } from '../../db/inMemoryDb.js';
import { canApproveWorkflow, canEditWorkflow } from '../../core/shareAccess.js';
import { dispatchEnterpriseNotification } from '../notifications/notifications.routes.js';

const router = express.Router();

const WORKFLOW_STATUSES = ['pending', 'in_progress', 'awaiting_approval', 'approved', 'rejected', 'exception', 'completed'];

export async function createWorkflowInstance({
  orgId,
  title,
  category = 'operations',
  entityType = null,
  entityId = null,
  createdBy,
  assigneeId = null,
  approverId = null,
  requiresApproval = true,
  slaHours = 48,
  steps = [],
}) {
  const wfId = newId();
  const dueAt = new Date(Date.now() + slaHours * 3600 * 1000).toISOString();
  const initialSteps =
    steps.length > 0
      ? steps
      : [
          { order: 1, name: 'Preparation & Review', status: 'in_progress', assigneeId: assigneeId || createdBy },
          { order: 2, name: requiresApproval ? 'Manager / Admin Approval' : 'Execution', status: 'pending', assigneeId: approverId || createdBy },
          { order: 3, name: 'Final Sign-off & Closure', status: 'pending', assigneeId: createdBy },
        ];

  const workflow = await repos.workflows.create({
    id: wfId,
    orgId: orgId || null,
    title,
    category,
    entityType,
    entityId,
    createdBy,
    assigneeId: assigneeId || createdBy,
    approverId: approverId || null,
    requiresApproval: Boolean(requiresApproval),
    status: 'in_progress',
    currentStepIndex: 0,
    steps: initialSteps,
    dueAt,
    exceptionReason: null,
    history: [
      {
        ts: now(),
        actorId: createdBy,
        action: 'workflow_created',
        note: `Initialized workflow "${title}"`,
      },
    ],
  });

  // Create initial task
  await repos.workflowTasks.create({
    workflowId: wfId,
    orgId: orgId || null,
    title: initialSteps[0].name,
    description: `Execute step 1 for ${title}`,
    assigneeId: initialSteps[0].assigneeId || createdBy,
    createdBy,
    status: 'in_progress',
    priority: 'medium',
    dueAt,
  });

  return workflow;
}

// List Workflows (with role & workspace isolation, status filter, pagination)
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { status, category, page = 1, limit = 25 } = req.query;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    const isManager = req.workspaceRole === 'manager' || req.user.role === 'manager';

    let items = (db.workflows || []).filter((w) => {
      if (isAdmin) return true;
      if (isManager && req.workspaceId && w.orgId === req.workspaceId) return true;
      return w.createdBy === req.user.id || w.assigneeId === req.user.id || w.approverId === req.user.id;
    });

    if (status) items = items.filter((w) => w.status === status);
    if (category) items = items.filter((w) => w.category === category);

    items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const total = items.length;
    const paged = items.slice((safePage - 1) * safeLimit, safePage * safeLimit);

    const tasks = (db.workflowTasks || []).filter((t) => paged.some((w) => w.id === t.workflowId));

    sendSuccess(res, {
      workflows: paged.map((w) => ({
        ...w,
        tasks: tasks.filter((t) => t.workflowId === w.id),
      })),
      pagination: { total, page: safePage, limit: safeLimit, pages: Math.max(1, Math.ceil(total / safeLimit)) },
    });
  })
);

// Create New Workflow
router.post(
  '/',
  authenticate,
  requireVerified,
  requirePermission(PERMISSIONS.WORKFLOWS_CREATE),
  asyncHandler(async (req, res) => {
    const { title, category, entityType, entityId, assigneeId, approverId, requiresApproval, slaHours, steps } = req.body;
    if (!title || !String(title).trim()) throw new BadRequestError('Workflow title is required.');

    const workflow = await createWorkflowInstance({
      orgId: req.workspaceId,
      title: String(title).trim(),
      category,
      entityType,
      entityId,
      createdBy: req.user.id,
      assigneeId,
      approverId,
      requiresApproval,
      slaHours: Number(slaHours) || 48,
      steps,
    });

    if (assigneeId && assigneeId !== req.user.id) {
      await dispatchEnterpriseNotification({
        userId: assigneeId,
        type: 'workflow_assigned',
        title: 'New Workflow Assigned',
        message: `${req.user.name} assigned "${workflow.title}" to you.`,
        entityType: 'workflow',
        entityId: workflow.id,
        sendEmail: true,
      });
    }

    sendCreated(res, { workflow });
  })
);

// Create / Assign Task Inside Workflow
router.post(
  '/:id/tasks',
  authenticate,
  requireVerified,
  asyncHandler(async (req, res) => {
    const wf = await repos.workflows.findById(req.params.id);
    if (!wf) throw new NotFoundError('Workflow not found.');
    if (!canEditWorkflow(wf, req.user)) throw new ForbiddenError('You do not have access to this workflow.');

    const { title, description = '', assigneeId, priority = 'medium', dueAt } = req.body;
    if (!title || !String(title).trim()) throw new BadRequestError('Task title is required.');

    const task = await repos.workflowTasks.create({
      workflowId: wf.id,
      orgId: wf.orgId,
      title: String(title).trim(),
      description,
      assigneeId: assigneeId || wf.assigneeId || req.user.id,
      createdBy: req.user.id,
      status: 'pending',
      priority,
      dueAt: dueAt || wf.dueAt,
    });

    await repos.workflows.update(wf.id, {
      history: [...(wf.history || []), { ts: now(), actorId: req.user.id, action: 'task_added', note: `Added task: ${task.title}` }],
    });

    if (task.assigneeId !== req.user.id) {
      await dispatchEnterpriseNotification({
        userId: task.assigneeId,
        type: 'task_assigned',
        title: 'New Task Assigned',
        message: `Task "${task.title}" assigned under workflow "${wf.title}".`,
        entityType: 'workflow_task',
        entityId: task.id,
      });
    }

    sendCreated(res, { task });
  })
);

// Update Task Status
router.put(
  '/:id/tasks/:taskId',
  authenticate,
  asyncHandler(async (req, res) => {
    const wf = await repos.workflows.findById(req.params.id);
    if (!wf) throw new NotFoundError('Workflow not found.');
    const task = await repos.workflowTasks.findById(req.params.taskId);
    if (!task || task.workflowId !== wf.id) throw new NotFoundError('Task not found.');
    const canEdit = canEditWorkflow(wf, req.user);
    // Someone given a single task may update that task, but not hand it on.
    if (!canEdit && (task.assigneeId !== req.user.id || req.body.assigneeId)) {
      throw new ForbiddenError('You do not have access to this task.');
    }

    const { status, assigneeId, priority } = req.body;
    const updates = {};
    if (status && ['pending', 'in_progress', 'completed', 'blocked'].includes(status)) {
      updates.status = status;
      if (status === 'completed') updates.completedAt = now();
    }
    if (assigneeId) updates.assigneeId = assigneeId;
    if (priority) updates.priority = priority;

    const updatedTask = await repos.workflowTasks.update(task.id, updates);

    await repos.workflows.update(wf.id, {
      history: [...(wf.history || []), { ts: now(), actorId: req.user.id, action: 'task_updated', note: `Task "${task.title}" -> ${updatedTask.status}` }],
    });

    sendSuccess(res, { task: updatedTask });
  })
);

// Transition / Approve / Reject / Raise Exception on Workflow
router.put(
  '/:id/transition',
  authenticate,
  asyncHandler(async (req, res) => {
    const wf = await repos.workflows.findById(req.params.id);
    if (!wf) throw new NotFoundError('Workflow not found.');
    if (!canEditWorkflow(wf, req.user)) throw new ForbiddenError('You do not have access to this workflow.');

    const { status, note = '', exceptionReason = '' } = req.body;
    if (!WORKFLOW_STATUSES.includes(status)) {
      throw new BadRequestError(`Invalid workflow status. Allowed: ${WORKFLOW_STATUSES.join(', ')}`);
    }

    if (['approved', 'rejected'].includes(status)) {
      if (!canApproveWorkflow(wf, req.user)) {
        throw new ForbiddenError('Only assigned approvers, Managers, or Admins can approve or reject workflows.');
      }
    }

    const nextSteps = (wf.steps || []).map((st, idx) => {
      if (status === 'completed' || status === 'approved') {
        return { ...st, status: 'completed' };
      }
      if (idx === wf.currentStepIndex && status === 'awaiting_approval') {
        return { ...st, status: 'completed' };
      }
      return st;
    });

    const updated = await repos.workflows.update(wf.id, {
      status,
      steps: nextSteps,
      currentStepIndex:
        status === 'awaiting_approval'
          ? Math.min((wf.steps?.length || 1) - 1, (wf.currentStepIndex || 0) + 1)
          : wf.currentStepIndex,
      exceptionReason: status === 'exception' ? exceptionReason || note : wf.exceptionReason,
      decidedBy: ['approved', 'rejected'].includes(status) ? req.user.id : wf.decidedBy,
      decidedAt: ['approved', 'rejected'].includes(status) ? now() : wf.decidedAt,
      history: [
        ...(wf.history || []),
        {
          ts: now(),
          actorId: req.user.id,
          action: `status_${status}`,
          note: note || exceptionReason || `Workflow transitioned to ${status}`,
        },
      ],
    });

    if (wf.createdBy && wf.createdBy !== req.user.id) {
      await dispatchEnterpriseNotification({
        userId: wf.createdBy,
        type: 'workflow_update',
        title: `Workflow ${status.replace(/_/g, ' ').toUpperCase()}`,
        message: `"${wf.title}" was updated to ${status} by ${req.user.name}.`,
        entityType: 'workflow',
        entityId: wf.id,
        sendEmail: ['approved', 'rejected', 'exception'].includes(status),
      });
    }

    sendSuccess(res, { workflow: updated });
  })
);

export default router;
