// GoArts AI - Membership lifecycle: purchase rules, activation, renewal and expiry
import { db, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';
import { getPlansForRole, getUserSubscriptionState } from './subscriptionAccess.js';
import { notify } from './notify.js';
import { demoEndsAt, isLapsedDemoPlan } from './demoPayments.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const PERIOD_DAYS = 30;
const REMINDER_DAYS = 3;
export const RENEWAL_WINDOW_DAYS = 7;

const PLAN_RANK = { free: 0, basic: 1, pro: 2, elite: 3 };
const SHORT_NAMES = { basic: 'Basic', pro: 'Pro', elite: 'Elite' };

const roleScopeOf = (user) =>
  user.role === 'artist' ? 'artist' : user.role === 'manager' ? 'manager' : 'customer';

export const getPlan = (user, planId) =>
  getPlansForRole(roleScopeOf(user)).plans.find((p) => p.id === planId) || null;

export const daysLeft = (membership) =>
  membership?.expiresAt
    ? Math.max(0, Math.ceil((new Date(membership.expiresAt).getTime() - Date.now()) / DAY_MS))
    : null;

export const canRenew = (membership) => {
  const left = daysLeft(membership);
  return left !== null && left <= RENEWAL_WINDOW_DAYS;
};

/** Returns a reason the user cannot buy this plan now, or null when they can. */
export function getPurchaseBlock(user, planId) {
  if (!SHORT_NAMES[planId]) return 'Invalid plan selected. Choose basic, pro, or elite.';
  if (['admin', 'super_admin'].includes(user.role)) return 'Admin accounts already have full access.';
  const sub = getUserSubscriptionState(user);
  const active = sub.activeMembership;
  // A practice purchase must never replace a plan, or a transfer, that was paid for.
  if (demoEndsAt() && (sub.pendingMembership || (!sub.isFree && active?.source !== 'simulated'))) {
    return 'Your account has a real plan or a transfer being checked, so a demo payment cannot be used here.';
  }
  if (!active) return null;
  const ends = new Date(active.expiresAt || Date.now()).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
  });
  if (active.planId === planId) {
    return canRenew(active)
      ? null
      : `Your ${active.planName} plan is active until ${ends}. You can renew it in the last ${RENEWAL_WINDOW_DAYS} days.`;
  }
  if (PLAN_RANK[planId] < PLAN_RANK[active.planId]) {
    return `Your ${active.planName} plan is active until ${ends}. You can move to a lower plan after that.`;
  }
  return null;
}

export function buildMembership(user, planId, extra = {}) {
  const plan = getPlan(user, planId);
  return {
    id: newId(),
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    userRole: user.role,
    roleScope: roleScopeOf(user),
    artistId: db.artists.find((a) => a.userId === user.id)?.id || null,
    planId,
    planName: SHORT_NAMES[planId],
    scopedPlanName: plan.name,
    amount: plan.price,
    billingCycle: 'month',
    status: 'pending',
    note: '',
    adminNotes: '',
    requestedAt: now(),
    activatedAt: null,
    expiresAt: null,
    createdAt: now(),
    ...extra,
  };
}

async function setStoredPlan(userId, artistId, planId, extraArtist = {}) {
  const fields = { subscriptionTier: planId, membershipTier: planId, plan: planId };
  if (db.users.some((u) => u.id === userId)) await updateById('users', userId, fields);
  const artist = db.artists.find((a) => a.userId === userId || (artistId && a.id === artistId));
  if (artist) await updateById('artists', artist.id, { ...fields, ...extraArtist });
}

/** Makes a membership the user's one active plan. Safe to run again for the same record. */
export async function activateMembership(membership, extra = {}) {
  const existing = db.memberships.find((m) => m.id === membership.id);
  let record = existing;
  if (existing?.status !== 'active') {
    const nowMs = Date.now();
    const current = db.memberships.find(
      (m) =>
        m.userId === membership.userId && m.id !== membership.id && m.status === 'active' &&
        m.planId === membership.planId && (m.source === 'simulated') === (membership.source === 'simulated') &&
        new Date(m.expiresAt || 0).getTime() > nowMs
    );
    // Renewing early keeps the days that are left. An upgrade starts a fresh period.
    const startMs = current ? new Date(current.expiresAt).getTime() : nowMs;
    record = {
      ...membership,
      ...extra,
      status: 'active',
      activatedAt: now(),
      periodStart: new Date(startMs).toISOString(),
      expiresAt: new Date(startMs + PERIOD_DAYS * DAY_MS).toISOString(),
    };
    await saveItem('memberships', record);
  }

  for (const other of db.memberships.filter((m) => m.userId === record.userId && m.id !== record.id)) {
    if (other.status === 'active') await updateById('memberships', other.id, { status: 'replaced', endedAt: now() });
    if (other.status === 'pending') await updateById('memberships', other.id, { status: 'superseded' });
  }
  await setStoredPlan(record.userId, record.artistId, record.planId);
  if (db.users.some((u) => u.id === record.userId)) {
    await updateById('users', record.userId, { pendingMembershipPlan: null });
  }
  return record;
}

/** Ends an active membership and puts the account back on Free. */
export async function endMembership(membership, status, extra = {}) {
  await updateById('memberships', membership.id, { ...extra, status, endedAt: now() });
  const stillActive = db.memberships.some((m) => m.userId === membership.userId && m.status === 'active');
  if (!stillActive) {
    // Records without periodStart were activated by older code, which also set the
    // artist's permanent "featured" flag. Clear it so placement ends with the plan.
    const legacyFeatured = !membership.periodStart && ['pro', 'elite'].includes(membership.planId);
    await setStoredPlan(membership.userId, membership.artistId, 'free', legacyFeatured ? { featured: false } : {});
  }
}

/** Expires lapsed plans and reminds members shortly before the end date. */
export async function sweepMemberships() {
  const nowMs = Date.now();
  for (const m of db.memberships.filter((x) => x.status === 'active' && x.expiresAt)) {
    if (isLapsedDemoPlan(m)) {
      await endMembership(m, 'demo_ended');
      continue;
    }
    const endsMs = new Date(m.expiresAt).getTime();
    if (endsMs <= nowMs) {
      await endMembership(m, 'expired');
      await notify(m.userId, 'membership_expired',
        `Your ${m.planName} plan has ended and your account is now on the Free plan. Renew any time from the Plans page.`);
    } else if (endsMs - nowMs <= REMINDER_DAYS * DAY_MS && !m.reminderSentAt) {
      await updateById('memberships', m.id, { reminderSentAt: now() });
      const left = daysLeft(m);
      await notify(m.userId, 'membership_expiring',
        `Your ${m.planName} plan ends in ${left} day${left === 1 ? '' : 's'}. Renew now to keep your benefits. Your remaining days are added to the new period.`);
    }
  }
}
