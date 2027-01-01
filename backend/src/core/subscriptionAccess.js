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
    tagline: 'Launch your verified live performer profile',
    color: '#6B7280',
    features: [
      'Verified Artist Portfolio Profile',
      'Up to 10 booking requests / month',
      'Self-managed Artist Audience Analytics Editor',
      'AI Gig Manager & Stage Rider Planner',
      'Digital Contract & 50/50 Escrow Payouts',
      'Standard Explore Artists placement',
    ],
    limitations: ['15% booking platform commission', 'No featured placement', 'No Elite AI Promo Suite'],
    cta: 'Start Basic Artist',
    popular: false,
  },
  {
    id: 'pro',
    roleScope: 'artist',
    name: 'Pro Artist',
    price: 2999,
    billingCycle: 'month',
    currency: '₹',
    tagline: 'Priority visibility & reduced commission',
    color: '#4285F4',
    features: [
      'Everything in Basic Artist',
      'Featured listing & Priority Search visibility',
      'Unlimited booking requests & Gig Pitching',
      'AI Talent Rating verified score badge',
      'AI Demand & Revenue Opportunity Predictor',
      'Promotional highlight banner on profile',
      'Reduced platform commission (12%)',
    ],
    limitations: ['No Elite AI Video Reel / Poster / Social Suite', 'No Brand Partnerships'],
    cta: 'Go Pro Artist',
    popular: true,
    badge: 'Most Popular',
  },
  {
    id: 'elite',
    roleScope: 'artist',
    name: 'Elite Artist',
    price: 9999,
    billingCycle: 'month',
    currency: '₹',
    tagline: 'Full AI marketing & brand sponsorship acceleration',
    color: '#BC4639',
    features: [
      'Everything in Pro Artist',
      'AI Poster Creator (Artist Spotlight & Concert Posters)',
      'AI Video Reel Generator (9:16 Stage & Audition Reels)',
      'AI Social Media Manager (Booking Captions & Calendars)',
      'Dedicated Lead Generation & Brand Partnerships',
      'Sponsored Showcase placement in major cities',
      'Lowest booking commission rate (10%)',
      'Audience Analytics CSV / Print Export',
    ],
    limitations: [],
    cta: 'Go Elite Artist',
    popular: false,
    badge: 'Maximum Reach',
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
    tagline: 'Smart talent matching for private & family celebrations',
    color: '#6B7280',
    features: [
      'Verified Event Organizer Badge',
      'Up to 10 curated artist inquiries / month',
      'AI Artist Matching Engine (by Budget, City & Language)',
      'AI Event Lineup & Budget Blueprint Planner',
      '24x7 Multilingual AI Booking Assistant',
      '50/50 Escrow Protected Contracts',
    ],
    limitations: ['Standard artist response queue', 'No AI Promo Posters / Teaser Reels', 'No Multi-Event Concierge'],
    cta: 'Start Basic Organizer',
    popular: false,
  },
  {
    id: 'pro',
    roleScope: 'customer',
    name: 'Pro Organizer',
    price: 2999,
    billingCycle: 'month',
    currency: '₹',
    tagline: 'Priority quotations & full audience telemetry before hiring',
    color: '#4285F4',
    features: [
      'Everything in Basic Organizer',
      'Unlimited Open Gigs Board RFP postings',
      'Priority Artist Quote Fast-Track alerts',
      'Full AI Talent Rating & Audience Analytics Comparison',
      'AI Event Demand & Best Date Forecaster',
      'Zero organizer concierge service surcharge',
      'Save & compare multi-artist shortlists',
    ],
    limitations: ['No Elite Event Invitation AI Suite (Posters, Reels, Social)'],
    cta: 'Go Pro Organizer',
    popular: true,
    badge: 'Best Value',
  },
  {
    id: 'elite',
    roleScope: 'customer',
    name: 'Elite Concierge',
    price: 9999,
    billingCycle: 'month',
    currency: '₹',
    tagline: 'Complete AI event marketing, festival curation & VIP concierge',
    color: '#BC4639',
    features: [
      'Everything in Pro Organizer',
      'AI Event Invitation Poster Creator (Lineup & Guest Invites)',
      'AI Event Teaser Reel Generator (Countdown & Lineup Reels)',
      'AI Event Social Manager (RSVP & Ticket Campaigns)',
      'Dedicated Multi-Artist Festival & Corporate Concierge',
      'Brand Sponsorship & Co-Host Matching access',
      '24x7 Priority Human Escalation Support',
      'Executive Lineup & Budget Report Export',
    ],
    limitations: [],
    cta: 'Go Elite Concierge',
    popular: false,
    badge: 'Festival & Corporate Grade',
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
