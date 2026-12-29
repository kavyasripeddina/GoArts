// GoArts AI - Enterprise Notifications, Real-Time SSE Stream, Email Outbox & Preferences
import express from 'express';
import { authenticate } from '../../middleware/auth.js';
import { asyncHandler, sendSuccess, sendCreated } from '../../core/response.js';
import { incrementSseClients } from '../../core/metrics.js';
import { repos } from '../../core/repository.js';
import { db, newId, now } from '../../db/inMemoryDb.js';
import env from '../../config/env.js';

const router = express.Router();

// Active SSE subscribers keyed by userId
const sseClients = new Map();

export function pushRealtimeNotification(userId, payload) {
  const clients = sseClients.get(userId);
  if (!clients || clients.size === 0) return;
  const data = `event: notification\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(data);
    } catch {
      clients.delete(res);
    }
  }
}

export async function dispatchEnterpriseNotification({
  userId,
  type = 'system',
  title = 'GoArts AI Alert',
  message,
  entityType = null,
  entityId = null,
  priority = 'normal',
  sendEmail = false,
}) {
  const notif = await repos.notifications.create({
    id: newId(),
    userId,
    type,
    title,
    message,
    entityType,
    entityId,
    priority,
    isRead: false,
    createdAt: now(),
  });

  pushRealtimeNotification(userId, notif);

  // Check user notification preferences for email delivery
  const pref = (db.notificationPreferences || []).find((p) => p.userId === userId);
  const wantsEmail = sendEmail && (pref ? pref.channels?.email !== false : true);
  if (wantsEmail) {
    const user = (db.users || []).find((u) => u.id === userId);
    if (user?.email) {
      await repos.auditLogs.create({
        adminId: 'notification-dispatcher',
        action: 'email_notification_queued',
        targetType: 'email',
        targetId: notif.id,
        details: {
          to: user.email,
          from: env.email.fromAddress,
          subject: title,
          smtpConfigured: Boolean(env.email.smtpHost),
        },
      });
    }
  }

  return notif;
}

// SSE Real-Time Stream (supports ?token= for EventSource compatibility as well as Authorization header)
router.get('/stream', authenticate, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const userId = req.user.id;
  if (!sseClients.has(userId)) sseClients.set(userId, new Set());
  sseClients.get(userId).add(res);
  incrementSseClients(1);

  res.write(`event: connected\ndata: ${JSON.stringify({ userId, ts: now() })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`event: ping\ndata: ${JSON.stringify({ ts: now() })}\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);
  if (heartbeat.unref) heartbeat.unref();

  req.on('close', () => {
    clearInterval(heartbeat);
    const set = sseClients.get(userId);
    if (set) {
      set.delete(res);
      if (set.size === 0) sseClients.delete(userId);
    }
    incrementSseClients(-1);
  });
});

// Notification History with Filter & Pagination
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { type, unreadOnly, page = 1, limit = 30 } = req.query;
    const filter = { userId: req.user.id };
    if (type) filter.type = type;
    if (unreadOnly === 'true') filter.isRead = false;

    const result = await repos.notifications.findMany(filter, { page, limit, sort: { createdAt: -1 } });
    const unreadCount = (db.notifications || []).filter((n) => n.userId === req.user.id && !n.isRead).length;
    sendSuccess(res, { notifications: result.items, unreadCount, pagination: result.pagination });
  })
);

// Notification Preferences
router.get(
  '/preferences',
  authenticate,
  asyncHandler(async (req, res) => {
    let pref = (db.notificationPreferences || []).find((p) => p.userId === req.user.id);
    if (!pref) {
      pref = await repos.notificationPreferences.create({
        userId: req.user.id,
        channels: { inApp: true, email: true, realtimePush: true },
        categories: {
          bookings: true,
          approvals: true,
          workflowReminders: true,
          aiAgents: true,
          sharing: true,
          securityAlerts: true,
        },
        digestFrequency: 'instant',
      });
    }
    sendSuccess(res, { preferences: pref });
  })
);

router.put(
  '/preferences',
  authenticate,
  asyncHandler(async (req, res) => {
    let pref = (db.notificationPreferences || []).find((p) => p.userId === req.user.id);
    const { channels, categories, digestFrequency } = req.body;
    if (!pref) {
      pref = await repos.notificationPreferences.create({
        userId: req.user.id,
        channels: channels || { inApp: true, email: true, realtimePush: true },
        categories: categories || {},
        digestFrequency: digestFrequency || 'instant',
      });
    } else {
      pref = await repos.notificationPreferences.update(pref.id, {
        ...(channels ? { channels: { ...pref.channels, ...channels } } : {}),
        ...(categories ? { categories: { ...pref.categories, ...categories } } : {}),
        ...(digestFrequency ? { digestFrequency } : {}),
      });
    }
    sendSuccess(res, { preferences: pref });
  })
);

// Trigger Task / Event Reminder Sweep for User
router.post(
  '/reminders/check',
  authenticate,
  asyncHandler(async (req, res) => {
    const soonThreshold = Date.now() + 48 * 3600 * 1000;
    const dueTasks = (db.workflowTasks || []).filter(
      (t) =>
        (t.assigneeId === req.user.id || t.createdBy === req.user.id) &&
        t.status !== 'completed' &&
        t.dueAt &&
        new Date(t.dueAt).getTime() <= soonThreshold
    );

    const created = [];
    for (const t of dueTasks.slice(0, 5)) {
      const notif = await dispatchEnterpriseNotification({
        userId: req.user.id,
        type: 'task_reminder',
        title: 'Task SLA Reminder',
        message: `Task "${t.title}" is due soon (${new Date(t.dueAt).toLocaleDateString()}).`,
        entityType: 'workflow_task',
        entityId: t.id,
        priority: 'high',
      });
      created.push(notif);
    }

    sendCreated(res, { remindersTriggered: created.length, reminders: created });
  })
);

export default router;
