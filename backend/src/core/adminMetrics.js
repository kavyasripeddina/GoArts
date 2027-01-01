// GoArts AI - Money and booking figures shown to admins
//
// Every rupee here traces back to money that arrived:
//   - bookings and online plans: a Razorpay payment taken with live keys
//   - bank-transfer plans, ads and sponsorships: a payment an admin confirmed
// Anything else (test-mode payments, payments saved before Razorpay was connected,
// demo accounts) is left out of the totals and reported under `excluded`.
// The one exception is buildLedger({ includeDemo: true }), which the admin pages use while
// demo payments are switched on. Nothing is stored, so the real figures return with the switch.
import { db } from '../db/inMemoryDb.js';
import { getDemoIds } from './demoAccounts.js';
import { demoStartedAt } from './demoPayments.js';
import { getBookingFinancials } from './platformStats.js';

const CONFIRMED = ['confirmed', 'completed'];
const REFUND_OPEN = ['due', 'processing'];
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const sum = (list, pick) => list.reduce((total, item) => total + (Number(pick(item)) || 0), 0);
const inWindow = (date, from, to) => {
  const t = new Date(date).getTime();
  return (!from || t >= from.getTime()) && (!to || t < to.getTime());
};

/** What is left of a payment after refunds. */
const netAmount = (p) => Number(p.amount || 0) - Number(p.refundedAmount || 0);
const paidOn = (p) => p.paidAt || p.createdAt;

/** True only for money Razorpay captured with live keys. */
export function isRealPayment(payment, orders = db.paymentOrders) {
  if (payment.status !== 'success' || payment.gateway !== 'razorpay') return false;
  const order = orders instanceof Map ? orders.get(payment.orderId) : orders.find((o) => o.id === payment.orderId);
  return Boolean(order?.keyId) && !order.keyId.startsWith('rzp_test_');
}

/** Test accounts that take part in the running demo are shown like everyone else. */
function includeDemoParties(demo, demoPayments) {
  const startedAt = demoStartedAt();
  const paidFor = new Set(demoPayments.map((p) => p.bookingId).filter(Boolean));
  for (const p of demoPayments) demo.users.delete(p.customerId);
  for (const b of db.bookings) {
    if (!paidFor.has(b.id) && !(startedAt && b.createdAt >= startedAt)) continue;
    demo.users.delete(b.customerId);
    demo.artists.delete(b.artistId);
    demo.users.delete(db.artists.find((a) => a.id === b.artistId)?.userId);
  }
}

/** Reads the collections once and works out what each booking has received. */
export function buildLedger({ includeDemo = false } = {}) {
  const demo = getDemoIds();
  const demoPayments = includeDemo
    ? db.payments.filter((p) => p.status === 'success' && p.gateway === 'simulated' &&
        (!p.bookingId || CONFIRMED.includes(db.bookings.find((b) => b.id === p.bookingId)?.status)))
    : [];
  if (includeDemo) includeDemoParties(demo, demoPayments);
  const shownDemo = new Set(demoPayments);
  const orders = new Map(db.paymentOrders.map((o) => [o.id, o]));
  const countedPayments = [];
  const unverifiedPayments = [];
  for (const p of db.payments) {
    if (isRealPayment(p, orders) || shownDemo.has(p)) countedPayments.push(p);
    else if (p.status === 'success') unverifiedPayments.push(p);
  }

  const byBooking = new Map();
  for (const p of countedPayments.filter((x) => x.bookingId)) {
    byBooking.set(p.bookingId, [...(byBooking.get(p.bookingId) || []), p]);
  }

  const entries = new Map(db.bookings.map((b) => {
    const receipts = (byBooking.get(b.id) || []).filter((p) => !REFUND_OPEN.includes(p.refundStatus));
    const received = sum(receipts, netAmount);
    const { contractValue, commission, artistEarnings } = getBookingFinancials(b);
    const isPaid = CONFIRMED.includes(b.status) && received > 0;
    const isSettled = b.status === 'completed' && contractValue > 0 && received >= contractValue;
    const dates = receipts.map(paidOn).sort();
    return [b.id, {
      booking: b,
      received,
      contractValue,
      commission,
      artistEarnings,
      isPaid,
      isSettled,
      bookedAt: isPaid ? dates[0] : null,
      settledAt: isSettled ? dates[dates.length - 1] : null,
      isDemo: !byBooking.has(b.id) && (demo.users.has(b.customerId) || demo.artists.has(b.artistId)),
    }];
  }));

  return { demo, countedPayments, demoPayments, unverifiedPayments, entries };
}

/** Booked value, commission and customer money. Balances are always as of now. */
export function computeBookingMoney(ledger, { from = null, to = null } = {}) {
  const all = [...ledger.entries.values()];
  const paid = all.filter((e) => e.isPaid && inWindow(e.bookedAt, from, to));
  const settled = all.filter((e) => e.isSettled && inWindow(e.settledAt, from, to));
  const receipts = ledger.countedPayments.filter((p) => p.bookingId && inWindow(paidOn(p), from, to));
  const milestone = (name) => sum(
    receipts.filter((p) => p.milestone === name && !REFUND_OPEN.includes(p.refundStatus)),
    netAmount
  );

  const bookingPayments = ledger.countedPayments.filter((p) => p.bookingId);
  const held = sum(all.filter((e) => e.isPaid && !e.isSettled), (e) => e.received);
  const allSettled = all.filter((e) => e.isSettled);
  const refundsDue = sum(bookingPayments.filter((p) => REFUND_OPEN.includes(p.refundStatus)), netAmount);
  const netReceived = sum(bookingPayments, netAmount);

  return {
    grossBookingValue: sum(paid, (e) => e.contractValue),
    paidBookings: paid.length,
    commissionEarned: sum(settled, (e) => e.commission),
    settledBookings: settled.length,
    commissionPending: sum(paid.filter((e) => !e.isSettled), (e) => e.commission),
    advanceCollected: milestone('advance'),
    balanceCollected: milestone('balance'),
    // Where the customers' money is now. These four add up to netReceived.
    balances: {
      netReceived,
      held,
      settled: sum(allSettled, (e) => e.received),
      refundsDue,
      keptAfterCancellation: netReceived - held - refundsDue - sum(allSettled, (e) => e.received),
      artistEarningsDue: sum(allSettled, (e) => e.artistEarnings),
    },
  };
}

/** Practice money that is inside the figures right now, or null when there is none. */
export const computeDemoIncluded = (ledger) => (ledger.demoPayments.length
  ? { payments: ledger.demoPayments.length, amount: sum(ledger.demoPayments, (p) => p.amount) }
  : null);

/** Records that exist but are not backed by real money or real people. */
export function computeExcluded(ledger) {
  const unpaid = [...ledger.entries.values()].filter((e) => CONFIRMED.includes(e.booking.status) && !e.isPaid);
  return {
    unpaidBookings: unpaid.length,
    unpaidBookingValue: sum(unpaid, (e) => e.contractValue),
    unverifiedPayments: ledger.unverifiedPayments.length,
    unverifiedPaymentAmount: sum(ledger.unverifiedPayments, (p) => p.amount),
    unverifiedPlans: db.memberships.filter((m) => wasActivated(m) && !isCountedPlan(m, ledger)).length,
    demoCustomers: db.users.filter((u) => u.role === 'customer' && ledger.demo.users.has(u.id)).length,
    demoArtists: ledger.demo.artists.size,
    demoBookings: [...ledger.entries.values()].filter((e) => e.isDemo).length,
  };
}

// ── Plans, ads and sponsorships ────────────────────────────
const wasActivated = (m) => Boolean(m.activatedAt) && m.status !== 'rejected';

/** Paid online with live keys, or a bank transfer that an admin confirmed. */
function isConfirmedPlan(m, ledger) {
  if (ledger.demo.users.has(m.userId)) return false;
  if (m.paymentId) return ledger.countedPayments.some((p) => p.id === m.paymentId);
  return Boolean(m.reviewedBy) && !m.source;
}

/** False for a plan that was switched on without confirmed money behind it. */
export const isCountedPlan = (m, ledger) => wasActivated(m) && isConfirmedPlan(m, ledger);

const isActivePlan = (m) =>
  m.status === 'active' && (!m.expiresAt || new Date(m.expiresAt).getTime() > Date.now());

export function computeMembershipMetrics(ledger = buildLedger()) {
  const scopeOf = (m) => m.roleScope || (m.userRole === 'artist' ? 'artist' : 'customer');
  const active = db.memberships.filter((m) => isActivePlan(m) && isConfirmedPlan(m, ledger));
  const pending = db.memberships.filter((m) => m.status === 'pending');
  const scoped = (list, scope) => list.filter((m) => scopeOf(m) === scope);
  return {
    total: db.memberships.length,
    active: active.length,
    pending: pending.length,
    elite: active.filter((m) => m.planId === 'elite').length,
    mrr: sum(active, (m) => m.amount),
    artistActive: scoped(active, 'artist').length,
    artistPending: scoped(pending, 'artist').length,
    artistMrr: sum(scoped(active, 'artist'), (m) => m.amount),
    customerActive: scoped(active, 'customer').length,
    customerPending: scoped(pending, 'customer').length,
    customerMrr: sum(scoped(active, 'customer'), (m) => m.amount),
  };
}

/** Plan money received: every paid period counts, including plans that have since ended. */
function computePlanRevenue(ledger, from) {
  const online = ledger.countedPayments.filter(
    (p) => p.purpose === 'membership' && !REFUND_OPEN.includes(p.refundStatus) && inWindow(paidOn(p), from)
  );
  const transfers = db.memberships.filter(
    (m) => !m.paymentId && isCountedPlan(m, ledger) && inWindow(m.activatedAt, from)
  );
  return sum(online, netAmount) + sum(transfers, (m) => m.amount);
}

const tierOf = ({ booking, commission, contractValue }) => {
  const rate = booking.commissionRate ?? (contractValue > 0 ? commission / contractValue : 0);
  if (rate <= 0.105) return 'elite';
  if (rate <= 0.125) return 'pro';
  return rate >= 0.19 ? 'free' : 'basic';
};

/** GoArts' own income across the four revenue streams. */
export function computeEcosystemRevenueSummary({ cutoffDate = null, ledger = buildLedger() } = {}) {
  const commissionByTier = {
    elite: { label: 'Elite (10%)', count: 0, commission: 0 },
    pro: { label: 'Pro (12%)', count: 0, commission: 0 },
    basic: { label: 'Basic (15%)', count: 0, commission: 0 },
    free: { label: 'Free (20%)', count: 0, commission: 0 },
  };
  const settled = [...ledger.entries.values()].filter((e) => e.isSettled && inWindow(e.settledAt, cutoffDate));
  for (const e of settled) {
    const tier = commissionByTier[tierOf(e)];
    tier.count += 1;
    tier.commission += e.commission;
  }

  const approvedInWindow = (deal) =>
    deal.status === 'active' && inWindow(deal.activatedAt || deal.createdAt, cutoffDate);
  const ads = db.adCampaigns.filter(approvedInWindow);
  const sponsorships = db.sponsorships.filter(approvedInWindow);
  const adRevenueByCategory = {
    'Music Brands': 0, 'Audio Equipment Companies': 0, 'Event Companies': 0, 'Fashion Brands': 0,
  };
  for (const ad of ads) {
    if (ad.brandCategory in adRevenueByCategory) adRevenueByCategory[ad.brandCategory] += Number(ad.amount) || 0;
  }

  const plans = computeMembershipMetrics(ledger);
  const bookingCommissionRevenue = sum(settled, (e) => e.commission);
  const subscriptionRevenue = computePlanRevenue(ledger, cutoffDate);
  const advertisingRevenue = sum(ads, (a) => a.amount);
  const sponsorshipRevenue = sum(sponsorships, (s) => s.amount);

  return {
    bookingCommissionRevenue,
    settledBookingsCount: settled.length,
    subscriptionRevenue,
    subscriptionMrr: plans.mrr,
    advertisingRevenue,
    sponsorshipRevenue,
    totalEcosystemRevenue: bookingCommissionRevenue + subscriptionRevenue + advertisingRevenue + sponsorshipRevenue,
    activeMembershipsCount: plans.active,
    activeAdsCount: ads.length,
    activeSponsorshipsCount: sponsorships.length,
    commissionByTier,
    adRevenueByCategory,
  };
}

// ── Time ───────────────────────────────────────────────────
/** The last `count` calendar months in Indian time, oldest first. */
export function recentMonths(count, at = new Date()) {
  const ist = new Date(at.getTime() + IST_OFFSET_MS);
  const startOf = (back) => new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - back, 1) - IST_OFFSET_MS);
  return Array.from({ length: count }, (_, i) => {
    const from = startOf(count - 1 - i);
    return {
      from,
      to: startOf(count - 2 - i),
      label: from.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'Asia/Kolkata' }),
    };
  });
}

/** Percentage change, or null when there is nothing earlier to compare with. */
export const growthPercent = (current, previous) =>
  previous > 0 ? Number((((current - previous) / previous) * 100).toFixed(1)) : null;

/** What the money on a booking is doing now. */
export function getEscrowStatus(entry, refundPayments = []) {
  if (refundPayments.some((p) => REFUND_OPEN.includes(p.refundStatus))) return 'Refund Due';
  if (refundPayments.some((p) => p.refundStatus === 'refunded')) return 'Refunded';
  const { booking, isPaid, isSettled } = entry;
  if (booking.status === 'requested') return 'Pending Quote';
  if (booking.status === 'quoted') return 'Awaiting Advance';
  if (!CONFIRMED.includes(booking.status)) return 'Voided';
  if (!isPaid) return 'No Verified Payment';
  if (isSettled) return 'Fully Paid';
  return booking.status === 'completed' ? 'Balance Due' : 'Advance Held';
}
