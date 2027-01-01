// GoArts AI - Elite plan services handled by the GoArts team (concierge, partnerships, priority support)
import express from 'express';
import { db, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';
import { authenticate, requireAdmin, requireVerified } from '../middleware/auth.js';
import { getUserSubscriptionState } from '../core/subscriptionAccess.js';
import { notify, notifyAdmins } from '../core/notify.js';
import { asyncHandler } from '../core/response.js';

const router = express.Router();
const MAX_OPEN = 5;

const SERVICES = {
  artist: { brand_partnership: 'Brand partnership', priority_support: 'Priority support' },
  customer: {
    concierge: 'Event concierge',
    brand_sponsorship: 'Brand sponsorship for my event',
    priority_support: 'Priority support',
  },
};

const newestFirst = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);

router.get('/my', authenticate, (req, res) => {
  const options = Object.entries(SERVICES[req.user.role] || {}).map(([id, label]) => ({ id, label }));
  const requests = (db.planRequests || []).filter((r) => r.userId === req.user.id).sort(newestFirst);
  res.json({ options, requests });
});

router.post('/', authenticate, requireVerified, asyncHandler(async (req, res) => {
  const label = Object.hasOwn(SERVICES[req.user.role] || {}, req.body.type) ? SERVICES[req.user.role][req.body.type] : null;
  const message = typeof req.body.message === 'string' ? req.body.message.trim().slice(0, 1000) : '';
  if (!getUserSubscriptionState(req.user).isElite) {
    return res.status(403).json({ error: 'This service is part of the Elite plan.', requiredPlan: 'elite' });
  }
  if (!label) return res.status(400).json({ error: 'Choose what you need help with.' });
  if (message.length < 10) return res.status(400).json({ error: 'Please describe what you need in a sentence or two.' });
  const open = (db.planRequests || []).filter((r) => r.userId === req.user.id && r.status === 'open').length;
  if (open >= MAX_OPEN) {
    return res.status(429).json({ error: `You already have ${MAX_OPEN} open requests. The GoArts team will answer those first.` });
  }

  const request = {
    id: newId(), userId: req.user.id, type: req.body.type, label, message,
    status: 'open', reply: '', createdAt: now(), answeredAt: null, answeredBy: null,
  };
  await saveItem('planRequests', request);
  await notifyAdmins('plan_request', `Elite request from ${req.user.name}: ${label}. Open Memberships to answer.`);
  res.status(201).json({ request });
}));

router.get('/', authenticate, requireAdmin, (req, res) => {
  const requests = (db.planRequests || []).slice().sort(newestFirst).map((r) => {
    const user = db.users.find((u) => u.id === r.userId);
    return { ...r, userName: user?.name || 'Deleted account', userEmail: user?.email || '', userPhone: user?.phone || '', userRole: user?.role || '' };
  });
  res.json({ requests });
});

router.put('/:id', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const found = (db.planRequests || []).find((r) => r.id === req.params.id);
  if (!found) return res.status(404).json({ error: 'Request not found.' });
  const reply = typeof req.body.reply === 'string' ? req.body.reply.trim().slice(0, 2000) : '';
  if (!reply) return res.status(400).json({ error: 'Write a reply for the member.' });
  const request = await updateById('planRequests', found.id, {
    status: 'answered', reply, answeredAt: now(), answeredBy: req.user.id,
  });
  await notify(found.userId, 'plan_request_answered', `GoArts answered your ${found.label} request: ${reply}`);
  res.json({ request });
}));

export default router;
