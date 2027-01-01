// GoArts AI - Subscription Tier & Entitlement Access Engine
// Ensures features, priority visibility, commission rates, and booking quotas
// are strictly granted according to active Admin-approved subscription plans.
import { db } from '../db/inMemoryDb.js';
import { isLapsedDemoPlan } from './demoPayments.js';

export const PLAN_ENTITLEMENTS = {
  free: {
    planId: 'free',
    planName: 'Free',
    commissionRate: 0.20, // 20% commission
    monthlyBookingLimit: 3,
    monthlyGigLimit: 3,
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
    monthlyGigLimit: 10,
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
    monthlyGigLimit: null,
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
    monthlyGigLimit: null,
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
    monthlyGigLimit: null,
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

  if (user.role === 'admin' || user.role === 'super_admin') {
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
    if (m.status !== 'active' || isLapsedDemoPlan(m)) return false;
    if (m.expiresAt && new Date(m.expiresAt).getTime() < nowTs) return false;
    return true;
  });

  const pending = memberships.find((m) => m.status === 'pending') || null;

  // Authoritative resolution: an active membership record overrides user fields;
  // fallback only to explicit valid plan stored on user when admin activated it.
  // Once a user has ever had an activated membership, the stored fields are only a
  // cache: a lapsed plan must fall back to Free instead of staying unlocked forever.
  const hasMembershipRecord = memberships.some((m) => m.activatedAt);
  const storedPlan = hasMembershipRecord ? null : user.subscriptionTier || user.membershipTier || user.plan;
  const rawPlan = active?.planId || storedPlan || 'free';
  const planId = rawPlan !== 'admin' && PLAN_ENTITLEMENTS[rawPlan] ? rawPlan : 'free';
  const entitlement = PLAN_ENTITLEMENTS[planId];
  const roleScope = user.role === 'artist' ? 'artist' : user.role === 'manager' ? 'manager' : 'customer';

  return {
    ...entitlement,
    roleScope,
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

export const ARTIST_SUBSCRIPTION_PLANS = [
  {
    id: 'basic',
    roleScope: 'artist',
    name: 'Basic Artist',
    price: 999,
    billingCycle: 'month',
    currency: '₹',
    tagline: 'For artists getting started',
    color: '#6B7280',
    features: [
      'Your own profile, verified once your ID is approved',
      'Up to 10 booking requests a month',
      'Listed in Explore Artists',
      'Plan shows with a song list, stage list and running order',
      'Add your own audience details',
      'GoArts commission of 15%',
    ],
    limitations: ['Featured listing', 'Poster, reel and social tools'],
    cta: 'Choose Basic',
  },
  {
    id: 'pro',
    roleScope: 'artist',
    name: 'Pro Artist',
    price: 2999,
    billingCycle: 'month',
    currency: '₹',
    tagline: 'For artists who want more bookings',
    color: '#4285F4',
    features: [
      'Everything in Basic',
      'Shown above Basic artists in Explore and search',
      'Unlimited booking requests and gig pitches',
      'A highlight on your profile',
      'An alert for every open gig in your category',
      'See when demand is high',
      'GoArts commission of 12%',
    ],
    limitations: ['Poster, reel and social tools', 'Brand partnerships'],
    cta: 'Choose Pro',
  },
  {
    id: 'elite',
    roleScope: 'artist',
    name: 'Elite Artist',
    price: 9999,
    billingCycle: 'month',
    currency: '₹',
    tagline: 'For artists who want the most reach',
    color: '#BC4639',
    features: [
      'Everything in Pro',
      'Shown first on Home and Explore',
      'First to hear about open gigs in your category',
      'Poster, reel and social post makers',
      'Brand partnership requests handled by our team',
      'Faster help from our team',
      'Download your bookings and earnings',
      'GoArts commission of 10%, the lowest',
    ],
    limitations: [],
    cta: 'Choose Elite',
  },
];

export const CUSTOMER_SUBSCRIPTION_PLANS = [
  {
    id: 'basic',
    roleScope: 'customer',
    name: 'Basic Organizer',
    price: 999,
    billingCycle: 'month',
    currency: '₹',
    tagline: 'For family and small events',
    color: '#6B7280',
    features: [
      'Up to 10 booking requests a month',
      'Up to 10 open gigs a month',
      'Find artists by budget, city and language',
      'Plan your event, with a budget split',
      'Ask questions any time, in five languages',
    ],
    limitations: ['Requests shown first to artists', 'Poster, reel and social tools'],
    cta: 'Choose Basic',
  },
  {
    id: 'pro',
    roleScope: 'customer',
    name: 'Pro Organizer',
    price: 2999,
    billingCycle: 'month',
    currency: '₹',
    tagline: 'For people who book often',
    color: '#4285F4',
    features: [
      'Everything in Basic',
      'Unlimited booking requests and open gigs',
      'Your requests are marked Priority and shown first to artists',
      'Your gigs alert every matching artist',
      'Compare saved artists side by side',
      'See busy dates and better ones',
    ],
    limitations: ['Poster, reel and social tools'],
    cta: 'Choose Pro',
  },
  {
    id: 'elite',
    roleScope: 'customer',
    name: 'Elite Concierge',
    price: 9999,
    billingCycle: 'month',
    currency: '₹',
    tagline: 'For festivals and company events',
    color: '#BC4639',
    features: [
      'Everything in Pro',
      'Help planning festivals and company events',
      'Poster, reel and social post makers',
      'Brand sponsorship requests handled by our team',
      'Faster help from our team',
      'Download your bookings and budget',
    ],
    limitations: [],
    cta: 'Choose Elite',
  },
];

export function getPlansForRole(role = 'artist') {
  const scope = role === 'customer' ? 'customer' : 'artist';
  return {
    roleScope: scope,
    plans: scope === 'customer' ? CUSTOMER_SUBSCRIPTION_PLANS : ARTIST_SUBSCRIPTION_PLANS,
    artistPlans: ARTIST_SUBSCRIPTION_PLANS,
    customerPlans: CUSTOMER_SUBSCRIPTION_PLANS,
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
    roleScope: 'artist',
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
