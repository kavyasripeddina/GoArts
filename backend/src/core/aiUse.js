// GoArts AI - Who is asking, what they may use, and a record of it for the admin's AI activity page
import rateLimit from 'express-rate-limit';
import { db, newId, now } from '../db/inMemoryDb.js';
import { isGeminiConfigured } from '../services/geminiService.js';
import { requireVerified } from '../middleware/auth.js';
import { optionalUser } from './gigs.js';
import { getUserSubscriptionState } from './subscriptionAccess.js';

const KEEP = 1000;

/** The three kinds of account have different AI tools. Managers organise events, so they count as customers. */
export const aiRole = (user) => {
  if (user?.role === 'admin' || user?.role === 'super_admin') return 'admin';
  return user?.role === 'artist' ? 'artist' : 'customer';
};

export function recordAi(req, module, action, summary = '', { aiWritten = false } = {}) {
  const user = req.user || optionalUser(req);
  db.aiExecutions.push({
    id: newId(),
    userId: user?.id || null,
    userName: user?.name || 'Visitor',
    userRole: user?.role || 'guest',
    roleScope: user ? aiRole(user) : 'guest',
    planUsed: user ? getUserSubscriptionState(user).planId : 'free',
    module,
    action,
    targetSummary: String(summary || '').slice(0, 240),
    aiWritten,
    createdAt: now(),
  });
  if (db.aiExecutions.length > KEEP) db.aiExecutions.splice(0, db.aiExecutions.length - KEEP);
}

export const PICTURES_A_DAY = 10;
/** Pictures left today, or null when there is no limit: the owner's account can use everything. */
export const picturesLeft = (user) => {
  if (aiRole(user) === 'admin') return null;
  const since = Date.now() - 24 * 60 * 60 * 1000;
  const used = db.aiExecutions.filter((e) => e.module === 'picture' && e.userId === user.id && new Date(e.createdAt) > since).length;
  return Math.max(0, PICTURES_A_DAY - used);
};

/** Each request can use up the shared Gemini limit, so nobody can take all of it. */
export const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: (req) => (optionalUser(req) ? 60 : 15),
  keyGenerator: (req) => optionalUser(req)?.id || req.ip,
  skip: (req) => process.env.NODE_ENV !== 'production' || !isGeminiConfigured() || aiRole(optionalUser(req)) === 'admin',
  message: { error: 'You have asked the AI many times in a few minutes. Please wait a little and try again.' },
});

/** Poster, reel and social tools come with the Elite plan, for accounts with an approved ID. */
export function requireElite(tool) {
  return (req, res, next) => requireVerified(req, res, () => {
    const plan = getUserSubscriptionState(req.user);
    if (plan.isElite || plan.isAdmin) return next();
    return res.status(403).json({
      error: `${tool} is part of the Elite plan, ₹9,999 a month.`,
      requiredPlan: 'elite',
      currentPlan: plan.planId,
      roleScope: plan.roleScope,
    });
  });
}

export const clip = (value, max = 200) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
/** Like clip, but keeps line breaks. */
export const clipText = (value, max = 1500) => String(value ?? '').replace(/\r/g, '').trim().slice(0, max);
