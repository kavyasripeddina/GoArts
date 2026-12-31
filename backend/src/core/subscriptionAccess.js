// GoArts AI - Subscription Tier & Entitlement Access Engine
// Ensures features, priority visibility, commission rates, and booking quotas
// are strictly granted according to active Admin-approved subscription plans.
import { db } from '../db/inMemoryDb.js';

export const PLAN_ENTITLEMENTS = {
  free: {
    planId: 'free',
    planName: 'Free',
    commissionRate: 0.20, // 20% commission
    monthlyBookingLimit: 3,
    features: {
      verifiedProfile: false,
      basicAnalytics: false,
      featured: false,
      priority: false,
      aiTalentBadge: false,
      aiInsights: false,
      aiMarketing: false, // AI Poster, AI Video Reel, AI Social Manager
      leadGeneration: false,
      brandPartnerships: false,
      sponsoredPlacement: false,
      exportAnalytics: false,
    },
  },
  basic: {
    planId: 'basic',
    planName: 'Basic',
    commissionRate: 0.15, // 15% commission
    monthlyBookingLimit: 10,
    features: {
      verifiedProfile: true,
      basicAnalytics: true,
      featured: false,
      priority: false,
      aiTalentBadge: false,
      aiInsights: false,
      aiMarketing: false,
      leadGeneration: false,
      brandPartnerships: false,
      sponsoredPlacement: false,
      exportAnalytics: false,
    },
  },
  pro: {
    planId: 'pro',
    planName: 'Pro',
    commissionRate: 0.12, // 12% commission
    monthlyBookingLimit: null, // Unlimited
    features: {
      verifiedProfile: true,
      basicAnalytics: true,
      featured: true,
      priority: true,
      aiTalentBadge: true,
      aiInsights: true,
      aiMarketing: false, // Strict: AI Marketing suite is Elite-only
      leadGeneration: false,
      brandPartnerships: false,
      sponsoredPlacement: false,
      exportAnalytics: false,
    },
  },
  elite: {
    planId: 'elite',
    planName: 'Elite',
    commissionRate: 0.10, // 10% commission
    monthlyBookingLimit: null, // Unlimited
    features: {
      verifiedProfile: true,
      basicAnalytics: true,
      featured: true,
      priority: true,
      aiTalentBadge: true,
      aiInsights: true,
      aiMarketing: true, // AI Video Reel, AI Poster Creator, AI Social Media Manager
      leadGeneration: true,
      brandPartnerships: true,
      sponsoredPlacement: true,
      exportAnalytics: true,
    },
  },
  admin: {
    planId: 'admin',
    planName: 'Platform Super Admin',
    commissionRate: 0.10,
    monthlyBookingLimit: null,
    features: {
      verifiedProfile: true,
      basicAnalytics: true,
      featured: true,
      priority: true,
      aiTalentBadge: true,
      aiInsights: true,
      aiMarketing: true,
      leadGeneration: true,
      brandPartnerships: true,
      sponsoredPlacement: true,
      exportAnalytics: true,
    },
  },
};

export function getUserSubscriptionState(userOrId) {
  const user =
    typeof userOrId === 'string'
      ? (db.users || []).find((u) => u.id === userOrId)
      : userOrId;

  if (!user) {
    return {
      ...PLAN_ENTITLEMENTS.free,
      isFree: true,
      isBasic: false,
      isPro: false,
      isElite: false,
      isAdmin: false,
      activeMembership: null,
      pendingMembership: null,
      history: [],
    };
  }

  if (user.role === 'admin') {
    return {
      ...PLAN_ENTITLEMENTS.admin,
      isFree: false,
      isBasic: true,
      isPro: true,
      isElite: true,
      isAdmin: true,
      activeMembership: {
        planId: 'elite',
        planName: 'Platform Super Admin',
        status: 'active',
      },
      pendingMembership: null,
      history: [],
    };
  }

  const nowTs = Date.now();
  const memberships = (db.memberships || [])
    .filter((m) => m.userId === user.id)
    .sort((a, b) => new Date(b.requestedAt || b.createdAt) - new Date(a.requestedAt || a.createdAt));

  // Auto-ignore expired active memberships
  const active = memberships.find((m) => {
    if (m.status !== 'active') return false;
    if (m.expiresAt && new Date(m.expiresAt).getTime() < nowTs) return false;
    return true;
  });

  const pending = memberships.find((m) => m.status === 'pending') || null;

  // Authoritative resolution: an active membership record overrides user fields;
  // fallback only to explicit valid plan stored on user when admin activated it.
  const rawPlan = active?.planId || user.subscriptionTier || user.membershipTier || user.plan || 'free';
  const planId = PLAN_ENTITLEMENTS[rawPlan] ? rawPlan : 'free';
  const entitlement = PLAN_ENTITLEMENTS[planId];

  return {
    ...entitlement,
    isFree: planId === 'free',
    isBasic: ['basic', 'pro', 'elite'].includes(planId),
    isPro: ['pro', 'elite'].includes(planId),
    isElite: planId === 'elite',
    isAdmin: false,
    activeMembership: active || null,
    pendingMembership: pending,
    history: memberships,
  };
}

export function getArtistSubscriptionState(artist) {
  if (!artist) return getUserSubscriptionState(null);
  const user = (db.users || []).find((u) => u.id === artist.userId);
  if (user) return getUserSubscriptionState(user);

  const rawPlan = artist.subscriptionTier || artist.membershipTier || artist.plan || 'free';
  const planId = PLAN_ENTITLEMENTS[rawPlan] ? rawPlan : 'free';
  const entitlement = PLAN_ENTITLEMENTS[planId];
  return {
    ...entitlement,
    isFree: planId === 'free',
    isBasic: ['basic', 'pro', 'elite'].includes(planId),
    isPro: ['pro', 'elite'].includes(planId),
    isElite: planId === 'elite',
    isAdmin: false,
    activeMembership: null,
    pendingMembership: null,
    history: [],
  };
}
