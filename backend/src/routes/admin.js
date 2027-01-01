// GoArts AI - Admin Routes
import express from 'express';
import env from '../config/env.js';
import { db, newId, now, saveItem, updateById, deleteById } from '../db/inMemoryDb.js';
import { isMongoConnected, loadCollectionFromMongo, findDocInMongo } from '../db/mongo.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../core/response.js';
import { withLock } from '../core/locks.js';
import { activateMembership, endMembership } from '../core/memberships.js';
import { refundPayment } from '../core/payments.js';
import { getTransferDetails, parseTransferDetails, saveTransferDetails } from '../core/transferDetails.js';
import { notify, notifyAdmins } from '../core/notify.js';
import { seedDatabase } from '../seed/seedData.js';
import { computeArtistLiveStats, computeTalentScore } from '../core/platformStats.js';
import {
  buildLedger, computeBookingMoney, computeEcosystemRevenueSummary, computeExcluded, computeMembershipMetrics,
  getEscrowStatus, growthPercent, isCountedPlan, isRealPayment, recentMonths,
} from '../core/adminMetrics.js';

const router = express.Router();

// All admin routes require authentication + admin role
router.use(authenticate, requireAdmin);

// ── Helpers ────────────────────────────────────────────────
const auditLog = async (adminId, action, targetType, targetId, details = {}) => {
  const item = {
    id: newId(),
    adminId,
    action,
    targetType,
    targetId,
    details,
    createdAt: now(),
  };
  await saveItem('auditLogs', item);
  return item;
};

// ── Overview / Analytics ───────────────────────────────────

const PERIOD_DAYS = { '7d': 7, '30d': 30, '90d': 90 };
const DAY_MS = 86400000;

const isIdVerified = (a) =>
  Boolean(a.aadhaarVerified || a.verified || ['verified', 'celebrity_verified'].includes(a.verificationStatus));

/** Booked value, commission and earnings per artist, from bookings with real money only. */
function artistMoney(ledger) {
  const totals = new Map();
  for (const e of ledger.entries.values()) {
    if (!e.isPaid) continue;
    const t = totals.get(e.booking.artistId) || { gmv: 0, commission: 0, earnings: 0 };
    t.gmv += e.contractValue;
    if (e.isSettled) {
      t.commission += e.commission;
      t.earnings += e.artistEarnings;
    }
    totals.set(e.booking.artistId, t);
  }
  return (artistId) => totals.get(artistId) || { gmv: 0, commission: 0, earnings: 0 };
}

const countBy = (list, pick) => {
  const counts = {};
  for (const item of list) {
    const key = pick(item);
    if (key) counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
};

// GET /api/admin/overview
router.get('/overview', (req, res) => {
  const { period = '30d' } = req.query;
  const nowMs = Date.now();
  const periodDays = PERIOD_DAYS[period] || null;
  const cutoffDate = periodDays ? new Date(nowMs - periodDays * DAY_MS) : null;

  const ledger = buildLedger();
  const { demo } = ledger;
  const money = computeBookingMoney(ledger, { from: cutoffDate });
  const revenueStreams = computeEcosystemRevenueSummary({ cutoffDate, ledger });

  // Booking requests made in the period
  const entries = [...ledger.entries.values()].filter((e) => !e.isDemo);
  const bookings = entries.map((e) => e.booking).filter((b) => !cutoffDate || new Date(b.createdAt) >= cutoffDate);
  const withStatus = (...statuses) => bookings.filter((b) => statuses.includes(b.status)).length;
  const completedBookings = withStatus('completed');

  // Growth in booked value against the period before. 'All time' compares the last 30 days.
  const growthDays = periodDays || 30;
  const growthFrom = new Date(nowMs - growthDays * DAY_MS);
  const growthRate = growthPercent(
    computeBookingMoney(ledger, { from: growthFrom }).grossBookingValue,
    computeBookingMoney(ledger, { from: new Date(nowMs - 2 * growthDays * DAY_MS), to: growthFrom }).grossBookingValue
  );

  // People
  const customers = db.users.filter((u) => u.role === 'customer' && !demo.users.has(u.id));
  const artists = db.artists.filter((a) => !demo.artists.has(a.id));
  const approvedArtists = artists.filter((a) => a.status === 'approved');

  const moneyFor = artistMoney(ledger);
  const topTalent = artists
    .map((a) => {
      const stats = computeArtistLiveStats(a);
      const totals = moneyFor(a.id);
      return {
        id: a.id,
        displayName: a.displayName,
        category: a.category,
        city: a.city,
        image: a.image,
        rating: stats.rating,
        reviewCount: stats.reviewCount,
        verified: isIdVerified(a),
        totalBookings: stats.totalBookings,
        completedCount: stats.completedBookings,
        talentScore: computeTalentScore(a, stats).talentScore,
        gmv: totals.gmv,
        platformContribution: totals.commission,
      };
    })
    .filter((a) => a.gmv > 0 || a.completedCount > 0)
    .sort((a, b) => b.gmv - a.gmv || b.completedCount - a.completedCount || b.rating - a.rating)
    .slice(0, 6);

  const categoryOf = new Map(db.artists.map((a) => [a.id, a.category || 'Other']));
  const categoryTotals = {};
  for (const e of entries) {
    if (!e.isPaid || (cutoffDate && new Date(e.bookedAt) < cutoffDate)) continue;
    const category = categoryOf.get(e.booking.artistId) || 'Other';
    const t = categoryTotals[category] ||= { category, gmv: 0, count: 0, revenue: 0 };
    t.count += 1;
    t.gmv += e.contractValue;
    if (e.isSettled) t.revenue += e.commission;
  }

  const monthlyTrends = recentMonths(6).map(({ from, to, label }) => {
    const month = computeBookingMoney(ledger, { from, to });
    const requested = entries.filter((e) => {
      const at = new Date(e.booking.createdAt);
      return at >= from && at < to;
    });
    return {
      month: label,
      gmv: month.grossBookingValue,
      revenue: month.commissionEarned,
      bookings: requested.length,
      completed: requested.filter((e) => e.booking.status === 'completed').length,
    };
  });

  // How far each request got, including ones cancelled later
  const gotConfirmed = (b) =>
    ['confirmed', 'completed'].includes(b.status) || Boolean(b.appliedPayments?.advance) || Number(b.paidAmount) > 0;
  const funnel = {
    inquiries: bookings.length,
    quoted: bookings.filter((b) => b.quotedPrice != null || gotConfirmed(b)).length,
    confirmed: bookings.filter(gotConfirmed).length,
    completed: completedBookings,
    conversionRate: bookings.length > 0 ? Math.round((completedBookings / bookings.length) * 100) : 0,
  };

  const recentActivity = entries
    .map((e) => e.booking)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 10)
    .map((b) => ({
      id: b.id,
      status: b.status,
      eventType: b.eventType,
      customerName: db.users.find((u) => u.id === b.customerId)?.name,
      artistName: db.artists.find((a) => a.id === b.artistId)?.displayName,
      venue: b.eventLocation?.venue,
      quotedPrice: b.quotedPrice,
      commission: b.platformCommission,
      createdAt: b.createdAt,
    }));

  res.json({
    period,
    generatedAt: now(),
    databaseConnected: isMongoConnected(),
    paymentsMode: env.payments.mode === 'razorpay' && env.payments.testKeys ? 'test' : env.payments.mode,
    totalCustomers: customers.length,
    totalArtists: artists.length,
    approvedArtists: approvedArtists.length,
    pendingArtists: artists.filter((a) => a.status === 'pending').length,
    totalBookings: bookings.length,
    confirmedBookings: withStatus('confirmed'),
    completedBookings,
    requestedBookings: withStatus('requested'),
    quotedBookings: withStatus('quoted'),
    cancelledBookings: withStatus('cancelled', 'declined'),
    grossBookingValue: money.grossBookingValue,
    paidBookings: money.paidBookings,
    platformRevenue: money.commissionEarned,
    settledBookings: money.settledBookings,
    commissionPending: money.commissionPending,
    revenueStreams,
    avgDealSize: money.paidBookings > 0 ? Math.round(money.grossBookingValue / money.paidBookings) : 0,
    totalEscrowHeld: money.balances.held,
    artistEarningsDue: money.balances.artistEarningsDue,
    moneyBalances: money.balances,
    growthRate,
    growthDays,
    verifiedArtistsCount: artists.filter(isIdVerified).length,
    verifiedCustomersCount: customers.filter((u) => u.aadhaarVerified).length,
    totalEscrowAdvanceCollected: money.advanceCollected,
    totalEscrowBalanceSettled: money.balanceCollected,
    categoryDist: countBy(approvedArtists, (a) => a.category),
    cityDist: countBy(approvedArtists, (a) => a.city),
    categoryBreakdown: Object.values(categoryTotals).sort((a, b) => b.gmv - a.gmv),
    topTalent,
    monthlyTrends,
    funnel,
    recentActivity,
    excluded: computeExcluded(ledger),
  });
});

// POST /api/admin/reseed - Force refresh database with latest real talent & records
router.post('/reseed', async (req, res) => {
  if (env.isProd) {
    return res.status(403).json({ error: 'Demo data can only be loaded in development.' });
  }
  try {
    await seedDatabase(true);
    auditLog(req.user.id, 'DATABASE_RESEEDED', 'system', 'db', { message: 'Admin forced database reseed' });
    res.json({ message: 'Database reseeded successfully with real-time artists and analytics.', success: true });
  } catch (error) {
    console.error('Failed to reseed:', error);
    res.status(500).json({ message: 'Failed to reseed database', error: error.message });
  }
});

// ── Artist Management ──────────────────────────────────────

// GET /api/admin/artists
router.get('/artists', (req, res) => {
  const { search, status, tier, verificationStatus, page = 1, limit = 50 } = req.query;
  const ledger = buildLedger();
  const moneyFor = artistMoney(ledger);
  let artists = db.artists.map((a) => {
    const user = db.users.find((u) => u.id === a.userId);
    const stats = computeArtistLiveStats(a);
    const talent = computeTalentScore(a, stats);
    const latestVerif = (db.verifications || []).find((v) => v.artistId === a.id || v.userId === a.userId);
    return {
      ...a,
      rating: stats.rating,
      reviewCount: stats.reviewCount,
      talentScore: talent.talentScore,
      email: user?.email || '',
      userName: user?.name || a.displayName,
      totalBookings: stats.totalBookings,
      completedBookings: stats.completedBookings,
      bookingCount: stats.totalBookings,
      completedBookingsCount: stats.completedBookings,
      totalEarnings: moneyFor(a.id).earnings,
      settledEarnings: moneyFor(a.id).earnings,
      isDemo: ledger.demo.artists.has(a.id),
      artistTier: a.artistTier || 'emerging',
      verificationStatus: a.verificationStatus || (a.verified ? 'verified' : 'unverified'),
      verificationRecord: latestVerif ? {
        id: latestVerif.id,
        status: latestVerif.status,
        tierRequested: latestVerif.tierRequested,
        verificationTrack: latestVerif.verificationTrack,
        legalName: latestVerif.legalName || user?.name || '',
        idProofType: latestVerif.idProofType || latestVerif.idType || 'Aadhaar (UIDAI)',
        idProofNumber: latestVerif.idProofNumber || latestVerif.maskedNumber || '',
        idProofDoc: latestVerif.idProofDoc || '',
        taxOrUtilityProof: latestVerif.taxOrUtilityProof || '',
        managementContact: latestVerif.managementContact || '',
        officialLinks: latestVerif.officialLinks || a.socialLinks || {},
        pressArticles: latestVerif.pressArticles || [],
        achievements: latestVerif.achievements || '',
        performanceReels: latestVerif.performanceReels || [],
        statementOfAuthenticity: latestVerif.statementOfAuthenticity || '',
        createdAt: latestVerif.createdAt,
      } : null,
    };
  });

  const realArtists = artists.filter((a) => !a.isDemo);
  const summary = {
    total: realArtists.length,
    establishedCount: realArtists.filter((a) => a.artistTier === 'established').length,
    emergingCount: realArtists.filter((a) => a.artistTier === 'emerging' || !a.artistTier).length,
    celebrityVerifiedCount: realArtists.filter((a) => a.verificationStatus === 'celebrity_verified').length,
    idVerifiedCount: realArtists.filter(isIdVerified).length,
    pendingAuditCount: realArtists.filter((a) => a.status === 'pending' || a.verificationStatus === 'pending_review' || a.verificationStatus === 'under_review' || a.celebrityClaim).length,
    needsInfoCount: realArtists.filter((a) => a.verificationStatus === 'needs_info').length,
    demoCount: artists.length - realArtists.length,
  };

  if (search) {
    const q = search.toLowerCase();
    artists = artists.filter(
      (a) =>
        a.displayName?.toLowerCase().includes(q) ||
        a.userName?.toLowerCase().includes(q) ||
        a.email?.toLowerCase().includes(q) ||
        a.city?.toLowerCase().includes(q) ||
        a.category?.toLowerCase().includes(q)
    );
  }
  if (status && status !== 'all') artists = artists.filter((a) => a.status === status);
  if (tier && tier !== 'all') artists = artists.filter((a) => a.artistTier === tier);
  if (verificationStatus && verificationStatus !== 'all') artists = artists.filter((a) => a.verificationStatus === verificationStatus);

  artists.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const p = Number(page), l = Number(limit);
  const total = artists.length;
  res.json({
    artists: artists.slice((p - 1) * l, p * l),
    summary,
    pagination: { total, page: p, limit: l, pages: Math.ceil(total / l) },
  });
});

// PUT /api/admin/artists/:id/status
router.put('/artists/:id/status', async (req, res) => {
  const artist = db.artists.find((a) => a.id === req.params.id);
  if (!artist) return res.status(404).json({ error: 'Artist not found.' });

  const { status, reason } = req.body;
  if (!['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }

  const prevStatus = artist.status;
  artist.status = status;
  if (req.body.artistTier) artist.artistTier = req.body.artistTier;
  if (req.body.verificationStatus) artist.verificationStatus = req.body.verificationStatus;
  if (req.body.verificationStatus === 'celebrity_verified' || req.body.verificationStatus === 'verified') {
    artist.verified = true;
  }
  artist.updatedAt = now();
  await updateById('artists', artist.id, artist);

  // Update user account status on suspend
  const user = db.users.find((u) => u.id === artist.userId);
  if (user) {
    user.isActive = status !== 'suspended';
    if (status === 'approved') user.isVerified = true;
    await updateById('users', user.id, user);
  }

  auditLog(req.user.id, `artist_status_${status}`, 'artist', artist.id, { prevStatus, newStatus: status, reason });

  // Notify artist
  await saveItem('notifications', {
    id: newId(),
    userId: artist.userId,
    type: `profile_${status}`,
    message: status === 'approved' ? `Congratulations! Your artist profile has been approved${artist.artistTier === 'established' ? ' as an Established & Celebrity Icon' : ' as an Emerging Talent'}.` :
             status === 'rejected' ? `Your profile was not approved. Reason: ${reason || 'Please review our guidelines.'}` :
             status === 'suspended' ? 'Your account has been suspended. Contact support.' : '',
    isRead: false,
    createdAt: now(),
  });

  res.json({ artist, message: `Artist status updated to ${status}.` });
});

// PUT /api/admin/artists/:id/tier - Promote / Demote tier and grant/revoke verification badges
router.put('/artists/:id/tier', async (req, res) => {
  const artist = db.artists.find((a) => a.id === req.params.id);
  if (!artist) return res.status(404).json({ error: 'Artist not found.' });

  const { artistTier, verificationStatus, adminNotes } = req.body;
  if (artistTier && !['established', 'emerging'].includes(artistTier)) {
    return res.status(400).json({ error: 'Tier must be established or emerging.' });
  }

  const verifRecord = (db.verifications || []).find((v) => v.artistId === artist.id || v.userId === artist.userId);
  const prevTier = artist.artistTier;
  const prevVerif = artist.verificationStatus;

  if (artistTier) artist.artistTier = artistTier;
  if (verificationStatus) {
    artist.verificationStatus = verificationStatus;
    if (adminNotes) artist.adminVerificationNotes = adminNotes;
    if (verificationStatus === 'celebrity_verified' || verificationStatus === 'verified') {
      artist.verified = true;
      artist.status = 'approved';
    } else if (verificationStatus === 'unverified' || verificationStatus === 'rejected') {
      artist.verified = false;
      if (verificationStatus === 'rejected') artist.celebrityClaim = false;
    }
  }

  // If artist tier is emerging, cap verification status at verified (never celebrity_verified)
  if (artist.artistTier === 'emerging') {
    if (artist.verificationStatus === 'celebrity_verified') {
      artist.verificationStatus = 'verified';
    }
    const stats = computeArtistLiveStats(artist);
    const talent = computeTalentScore(artist, stats);
    artist.evaluationMetrics = {
      talentScore: talent.talentScore,
      audienceEngagement: stats.completedBookings > 0 ? Math.min(100, Math.round((stats.rating > 0 ? (stats.rating / 5) * 70 : 40) + (stats.completedBookings / Math.max(1, stats.totalBookings)) * 30)) : 0,
      repertoireBreadth: artist.evaluationMetrics?.repertoireBreadth || '',
      skillLevel: artist.evaluationMetrics?.skillLevel || '',
      liveGigsCount: stats.completedBookings,
      reviewScore: stats.rating,
      portfolioReels: artist.evaluationMetrics?.portfolioReels || [],
    };
  } else if (artist.artistTier === 'established') {
    artist.evaluationMetrics = {
      identityScore: 100,
      recognition: artist.evaluationMetrics?.recognition || 'Verified Popular Artist',
      officialPresence: {
        verifiedSocial: true,
        instagram: artist.socialLinks?.instagram || '',
        youtube: artist.socialLinks?.youtube || '',
        spotify: artist.socialLinks?.spotify || '',
        website: artist.socialLinks?.website || '',
        wikipedia: '',
      },
      performanceScale: artist.evaluationMetrics?.performanceScale || '',
      pastPerformances: verifRecord?.achievements || artist.evaluationMetrics?.pastPerformances || '',
      popularityIndex: artist.evaluationMetrics?.popularityIndex || 0,
      pressArticles: artist.evaluationMetrics?.pressArticles || [],
    };
  }

  artist.updatedAt = now();
  await updateById('artists', artist.id, artist);

  // Synchronize verification dossier record if present
  if (verifRecord) {
    verifRecord.tierRequested = artist.artistTier;
    verifRecord.verificationTrack = artist.artistTier === 'established' ? 'popular_celebrity' : 'regular';
    verifRecord.status = artist.verificationStatus || verifRecord.status;
    if (adminNotes) verifRecord.adminNotes = adminNotes;
    verifRecord.updatedAt = now();
    await updateById('verifications', verifRecord.id, verifRecord);
  }

  await auditLog(req.user.id, 'artist_tier_governance', 'artist', artist.id, {
    prevTier,
    newTier: artist.artistTier,
    prevVerif,
    newVerif: artist.verificationStatus,
    adminNotes,
  });

  // Notify artist
  await saveItem('notifications', {
    id: newId(),
    userId: artist.userId,
    type: verificationStatus === 'rejected' ? 'verification_rejected' : 'tier_updated',
    message: verificationStatus === 'rejected'
      ? `Verification Status Update: Your verification application was not approved. ${adminNotes ? `Remarks: ${adminNotes}` : 'Please review and resubmit with updated documents.'}`
      : `Your artist status has been updated by GoArts Admin: ${artist.artistTier === 'established' ? 'Famous & Established Artist' : 'Emerging Talent'} (${artist.verificationStatus === 'celebrity_verified' ? 'Blue Badge Authenticated' : artist.verificationStatus === 'verified' ? 'ID Verified' : artist.verificationStatus}).`,
    isRead: false,
    createdAt: now(),
  });

  res.json({ message: 'Artist tier and verification updated.', artist });
});

// ── Artist Verification Queue ──────────────────────────────

// GET /api/admin/verifications - Review pending and reviewed artist & customer verifications
router.get('/verifications', (req, res) => {
  const { status, tier, track, role } = req.query;

  // Include all verification applications (Artist dossiers and Customer Aadhaar KYC)
  const rawList = [...(db.verifications || [])];

  // Fallback reconciliation: if a customer user submitted KYC on db.users without a verifications doc, expose it seamlessly
  (db.users || []).forEach((u) => {
    if (u.role === 'customer' && (u.aadhaarStatus === 'under_review' || u.aadhaarData) && !rawList.some((v) => v.userId === u.id && (v.role === 'customer' || v.verificationTrack === 'customer_kyc'))) {
      rawList.push({
        id: `user_kyc_${u.id}`,
        userId: u.id,
        customerName: u.name,
        customerEmail: u.email,
        role: 'customer',
        verificationTrack: 'customer_kyc',
        legalName: u.aadhaarData?.legalName || u.name,
        idProofType: u.aadhaarData?.idType || 'Aadhaar (UIDAI)',
        idProofNumber: u.aadhaarData?.maskedNumber || '',
        maskedNumber: u.aadhaarData?.maskedNumber || '',
        status: u.aadhaarVerified ? 'approved' : (u.aadhaarStatus === 'rejected' ? 'rejected' : 'under_review'),
        createdAt: u.aadhaarData?.submittedAt || u.updatedAt || u.createdAt,
        updatedAt: u.updatedAt || u.createdAt,
        auditTrail: [],
      });
    }
  });

  let list = rawList.map((v) => {
    const isCustomer = v.role === 'customer' || v.verificationTrack === 'customer_kyc';
    const artist = db.artists.find((a) => a.id === v.artistId || a.userId === v.userId);
    const user = db.users.find((u) => u.id === v.userId);
    const normalizedStatus = v.status === 'verified' ? 'approved' : v.status === 'pending_review' ? 'under_review' : v.status;
    return {
      ...v,
      status: normalizedStatus,
      isCustomer,
      artistDisplayName: isCustomer ? (user?.name || v.customerName || v.legalName || 'Customer') : (artist?.displayName || v.artistName || user?.name || 'Artist'),
      artistCategory: isCustomer ? 'Customer / Event Client' : (artist?.category || 'Performer'),
      artistImage: isCustomer ? (user?.avatar || '') : (artist?.image || ''),
      artistTier: isCustomer ? 'customer' : (artist?.artistTier || v.tierRequested || 'emerging'),
      currentArtistStatus: isCustomer ? (user?.isActive ? 'active' : 'inactive') : (artist?.status || 'pending'),
      userEmail: user?.email || v.customerEmail || '',
      userPhone: user?.phone || '',
      userCity: user?.city || artist?.city || '',
      officialLinks: {
        ...(artist?.socialLinks || {}),
        ...(v.officialLinks || {}),
      },
      achievements: v.achievements || '',
      taxOrUtilityProof: v.taxOrUtilityProof || '',
      pressArticles: Array.isArray(v.pressArticles) ? v.pressArticles : [],
      portfolioDocs: Array.isArray(v.portfolioDocs) ? v.portfolioDocs : [],
      performanceReels: Array.isArray(v.performanceReels) ? v.performanceReels : [],
      managementContact: v.managementContact || '',
      idProofType: v.idProofType || v.idType || 'Aadhaar (UIDAI)',
      idProofNumber: v.idProofNumber || v.maskedNumber || '',
      idProofDoc: v.idProofDoc || '',
      idProofDocName: v.idProofDocName || '',
      idProofDocHash: v.idProofDocHash || '',
      securityChecks: v.securityChecks || null,
      legalName: v.legalName || user?.name || '',
      statementOfAuthenticity: v.statementOfAuthenticity || '',
      auditTrail: v.auditTrail || [],
    };
  });

  const artistOnlyList = list.filter((v) => !v.isCustomer);
  const customerOnlyList = list.filter((v) => v.isCustomer);

  // Explicit track separation: 'artists' strictly excludes customers; 'customers' strictly excludes artists
  const isCustomerTrack = track === 'customers' || role === 'customer' || tier === 'customer';
  const isArtistTrack = track === 'artists' || role === 'artist';
  const scopeList = isCustomerTrack ? customerOnlyList : isArtistTrack ? artistOnlyList : list;

  const counts = {
    total: scopeList.length,
    artistTotal: artistOnlyList.length,
    customerTotal: customerOnlyList.length,
    pending: scopeList.filter((v) => v.status === 'pending' || v.status === 'under_review').length,
    under_review: scopeList.filter((v) => v.status === 'under_review').length,
    needs_info: scopeList.filter((v) => v.status === 'needs_info').length,
    approved: scopeList.filter((v) => v.status === 'approved').length,
    rejected: scopeList.filter((v) => v.status === 'rejected').length,
    establishedClaims: artistOnlyList.filter((v) => v.tierRequested === 'established' || v.verificationTrack === 'popular_celebrity').length,
    emergingTalent: artistOnlyList.filter((v) => v.tierRequested === 'emerging' || v.verificationTrack === 'regular').length,
    customerKyc: customerOnlyList.length,
  };

  if (isArtistTrack) {
    list = artistOnlyList;
  } else if (isCustomerTrack) {
    list = customerOnlyList;
  }

  if (status && status !== 'all') {
    if (status === 'pending') {
      list = list.filter((v) => v.status === 'pending' || v.status === 'under_review');
    } else {
      list = list.filter((v) => v.status === status);
    }
  }
  if (tier && tier !== 'all' && tier !== 'customer') {
    list = list.filter((v) => v.tierRequested === tier);
  }

  list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ verifications: list, counts });
});

// PUT /api/admin/verifications/:id - Approve, Reject, or Request Additional Info
router.put('/verifications/:id', async (req, res) => {
  const { id } = req.params;
  const {
    status, // 'approved', 'rejected', 'needs_info', 'under_review'
    artistTier = 'emerging',
    verificationLevel, // 'celebrity_verified' or 'verified'
    adminNotes = '',
  } = req.body;

  if (!['approved', 'rejected', 'needs_info', 'under_review'].includes(status)) {
    return res.status(400).json({ error: 'Status must be approved, rejected, needs_info, or under_review.' });
  }

  let verif = (db.verifications || []).find((v) => v.id === id);
  if (!verif && id.startsWith('user_kyc_')) {
    const uid = id.replace('user_kyc_', '');
    const u = db.users.find((usr) => usr.id === uid && usr.role === 'customer');
    if (u) {
      verif = {
        id: newId(),
        userId: u.id,
        customerName: u.name,
        customerEmail: u.email,
        role: 'customer',
        verificationTrack: 'customer_kyc',
        legalName: u.aadhaarData?.legalName || u.name,
        idType: u.aadhaarData?.idType || 'Aadhaar (UIDAI)',
        idProofType: u.aadhaarData?.idType || 'Aadhaar (UIDAI)',
        maskedNumber: u.aadhaarData?.maskedNumber || '',
        idProofNumber: u.aadhaarData?.maskedNumber || '',
        aadhaarHash: u.aadhaarHash || '',
        status: 'under_review',
        auditTrail: [],
        createdAt: u.aadhaarData?.submittedAt || now(),
        updatedAt: now(),
      };
      await saveItem('verifications', verif);
    }
  }
  if (!verif) {
    return res.status(404).json({ error: 'Verification record not found.' });
  }

  const prevStatus = verif.status;
  verif.status = status;
  verif.adminNotes = adminNotes;
  verif.reviewedAt = now();
  verif.reviewedBy = req.user.id;
  verif.auditTrail = verif.auditTrail || [];
  verif.auditTrail.push({
    action: status,
    by: req.user.name || req.user.email || 'Admin',
    adminId: req.user.id,
    notes: adminNotes,
    timestamp: now(),
  });

  // Handle Customer KYC approval / rejection
  if (verif.role === 'customer' || verif.verificationTrack === 'customer_kyc') {
    const user = db.users.find((u) => u.id === verif.userId);
    if (user) {
      if (status === 'approved') {
        user.aadhaarVerified = true;
        user.aadhaarStatus = 'verified';
        user.isVerified = true;
        user.adminNotes = adminNotes;
      } else if (status === 'rejected') {
        user.aadhaarVerified = false;
        user.aadhaarStatus = 'rejected';
        user.isVerified = false;
        user.adminNotes = adminNotes;
      } else if (status === 'needs_info') {
        user.aadhaarStatus = 'needs_info';
        user.adminNotes = adminNotes;
      } else {
        user.aadhaarStatus = 'under_review';
        user.adminNotes = adminNotes;
      }
      user.updatedAt = now();
      await updateById('users', user.id, user);

      // Notify customer
      await saveItem('notifications', {
        id: newId(),
        userId: user.id,
        type: `kyc_${status}`,
        message: status === 'approved'
          ? 'Congratulations! Your Government ID & Aadhaar KYC has been approved by GoArts Admin. You now have a verified badge.'
          : status === 'rejected'
          ? `Customer KYC Verification Not Approved: ${adminNotes || 'Please submit valid identification details.'}`
          : `KYC Verification Update: ${adminNotes || 'Additional details required.'}`,
        isRead: false,
        createdAt: now(),
      });
    }

    await updateById('verifications', verif.id, verif);
    await auditLog(req.user.id, `customer_kyc_${status}`, 'customer', user?.id || verif.userId, {
      customerName: user?.name,
      maskedNumber: verif.maskedNumber || verif.idProofNumber,
      status,
      adminNotes,
    });

    return res.json({
      message: `Customer KYC verification application marked as ${status}.`,
      verification: verif,
      user,
    });
  }

  const artist = db.artists.find((a) => a.id === verif.artistId || a.userId === verif.userId);
  if (artist) {
    if (status === 'approved') {
      // Explicit admin selection takes absolute priority over user's requested tier
      let isEstablished = false;
      if (artistTier === 'emerging' || verificationLevel === 'verified') {
        isEstablished = false;
      } else if (artistTier === 'established' || verificationLevel === 'celebrity_verified') {
        isEstablished = true;
      } else {
        isEstablished = (verif.tierRequested === 'established' || verif.verificationTrack === 'popular_celebrity');
      }

      artist.artistTier = isEstablished ? 'established' : 'emerging';
      artist.verificationStatus = isEstablished ? 'celebrity_verified' : 'verified';
      artist.verified = true;
      artist.status = 'approved';
      artist.celebrityClaim = false;
      artist.adminVerificationNotes = adminNotes;

      // Synchronize verification record track and tier to match decision
      verif.tierRequested = artist.artistTier;
      verif.verificationTrack = isEstablished ? 'popular_celebrity' : 'regular';

      // Update evaluation metrics based strictly on verified & submitted data
      if (isEstablished) {
        artist.evaluationMetrics = {
          identityScore: 100,
          recognition: 'Verified Popular Artist',
          officialPresence: {
            verifiedSocial: true,
            instagram: verif.officialLinks?.instagram || artist.socialLinks?.instagram || '',
            youtube: verif.officialLinks?.youtube || artist.socialLinks?.youtube || '',
            spotify: verif.officialLinks?.spotify || artist.socialLinks?.spotify || '',
            website: verif.officialLinks?.website || '',
            wikipedia: verif.officialLinks?.wikipedia || '',
          },
          performanceScale: artist.evaluationMetrics?.performanceScale || '',
          pastPerformances: verif.achievements || '',
          popularityIndex: artist.evaluationMetrics?.popularityIndex || 0,
          pressArticles: verif.pressArticles || [],
        };
      } else {
        const stats = computeArtistLiveStats(artist);
        const talent = computeTalentScore(artist, stats);
        artist.evaluationMetrics = {
          talentScore: talent.talentScore,
          audienceEngagement: stats.completedBookings > 0 ? Math.min(100, Math.round((stats.rating > 0 ? (stats.rating / 5) * 70 : 40) + (stats.completedBookings / Math.max(1, stats.totalBookings)) * 30)) : 0,
          repertoireBreadth: artist.evaluationMetrics?.repertoireBreadth || '',
          skillLevel: artist.evaluationMetrics?.skillLevel || '',
          liveGigsCount: stats.completedBookings,
          reviewScore: stats.rating,
          portfolioReels: verif.performanceReels || [],
        };
      }
    } else if (status === 'needs_info') {
      artist.verificationStatus = 'needs_info';
      artist.verified = false;
      artist.adminVerificationNotes = adminNotes;
    } else if (status === 'under_review') {
      artist.verificationStatus = 'under_review';
      artist.verified = false;
      artist.adminVerificationNotes = adminNotes;
    } else {
      // rejected
      artist.verificationStatus = 'rejected';
      artist.verified = false;
      artist.celebrityClaim = false;
      artist.adminVerificationNotes = adminNotes;
    }

    artist.updatedAt = now();
    await updateById('artists', artist.id, artist);

    // Update user record
    const user = db.users.find((u) => u.id === artist.userId);
    if (user) {
      if (status === 'approved') {
        user.isVerified = true;
        user.aadhaarVerified = true;
        user.aadhaarStatus = 'verified';
        user.adminNotes = adminNotes;
      } else if (status === 'rejected') {
        user.isVerified = false;
        user.aadhaarVerified = false;
        user.aadhaarStatus = 'rejected';
        user.adminNotes = adminNotes;
      } else if (status === 'needs_info') {
        user.aadhaarStatus = 'needs_info';
        user.adminNotes = adminNotes;
      } else {
        user.aadhaarStatus = 'under_review';
        user.adminNotes = adminNotes;
      }
      user.updatedAt = now();
      await updateById('users', user.id, user);
    }

    // Notify artist
    await saveItem('notifications', {
      id: newId(),
      userId: artist.userId,
      type: `verification_${status}`,
      message:
        status === 'approved'
          ? `Congratulations! Your identity verification has been approved. You are officially authenticated as a ${
              artist.artistTier === 'established' ? 'Verified Popular Artist (Instagram-Style Blue Badge)' : 'Verified Talent (Green ID Shield)'
            }.`
          : status === 'needs_info'
          ? `Additional Information Required for Verification: ${adminNotes || 'Please check your settings and upload supporting documents.'}`
          : status === 'under_review'
          ? `Verification Update: Your application is currently under investigation by the GoArts Trust & Safety team.`
          : `Verification Application Not Approved: ${adminNotes ? `Decision Remarks: ${adminNotes}` : 'Your application was rejected. Please review our authenticity requirements and resubmit with verified proof.'}`,
      isRead: false,
      createdAt: now(),
    });
  }

  await updateById('verifications', verif.id, verif);
  await auditLog(req.user.id, `verification_${status}`, 'verification', verif.id, {
    artistId: verif.artistId,
    artistName: artist?.displayName || verif.artistName,
    status,
    artistTier,
    adminNotes,
  });

  res.json({
    message: `Verification application marked as ${status}.`,
    verification: verif,
    artist,
  });
});

// ── Customer Management ────────────────────────────────────

// GET /api/admin/customers
router.get('/customers', (req, res) => {
  const { search, page = 1, limit = 20 } = req.query;
  const { demo } = buildLedger();
  let customers = db.users.filter((u) => u.role === 'customer').map((u) => {
    const bookings = db.bookings.filter((b) => b.customerId === u.id);
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      city: u.city,
      isActive: u.isActive,
      aadhaarVerified: !!u.aadhaarVerified,
      aadhaarStatus: u.aadhaarStatus || (u.aadhaarVerified ? 'verified' : 'unverified'),
      aadhaarData: u.aadhaarData,
      createdAt: u.createdAt,
      bookingCount: bookings.length,
      isDemo: demo.users.has(u.id),
    };
  });

  if (search) {
    const q = search.toLowerCase();
    customers = customers.filter((c) => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q));
  }

  customers.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const p = Number(page), l = Number(limit);
  const total = customers.length;
  res.json({ customers: customers.slice((p - 1) * l, p * l), pagination: { total, page: p, limit: l, pages: Math.ceil(total / l) } });
});

// PUT /api/admin/customers/:id/kyc - Approve or reject customer Aadhaar KYC
router.put('/customers/:id/kyc', async (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id && u.role === 'customer');
  if (!user) return res.status(404).json({ error: 'Customer not found.' });

  const { status, adminNotes } = req.body;
  user.aadhaarVerified = status === 'approved';
  user.aadhaarStatus = status === 'approved' ? 'verified' : 'rejected';
  user.isVerified = status === 'approved';
  user.adminNotes = adminNotes || '';
  user.updatedAt = now();
  await updateById('users', user.id, user);

  // Synchronize corresponding verification record
  const verif = (db.verifications || []).find((v) => v.userId === user.id && (v.role === 'customer' || v.verificationTrack === 'customer_kyc'));
  if (verif) {
    verif.status = status;
    verif.adminNotes = adminNotes || '';
    verif.reviewedAt = now();
    verif.reviewedBy = req.user.id;
    await updateById('verifications', verif.id, verif);
  }

  await auditLog(req.user.id, `customer_kyc_${status}`, 'customer', user.id, {
    customerName: user.name,
    status,
    adminNotes,
  });

  // Notify customer
  await saveItem('notifications', {
    id: newId(),
    userId: user.id,
    type: `kyc_${status}`,
    message: status === 'approved'
      ? 'Congratulations! Your Government ID / Aadhaar verification has been approved by GoArts Admin.'
      : `KYC Verification Not Approved: ${adminNotes || 'Please upload valid details.'}`,
    isRead: false,
    createdAt: now(),
  });

  res.json({ message: `Customer KYC ${status}.`, user });
});

// PUT /api/admin/customers/:id/status
router.put('/customers/:id/status', async (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id && u.role === 'customer');
  if (!user) return res.status(404).json({ error: 'Customer not found.' });

  // The dashboard sends { status }, other callers send { isActive }.
  const { status, isActive: requested } = req.body;
  if (typeof requested !== 'boolean' && !['active', 'suspended'].includes(status)) {
    return res.status(400).json({ error: 'Status must be active or suspended.' });
  }
  const isActive = typeof requested === 'boolean' ? requested : status === 'active';
  await updateById('users', user.id, { isActive });

  await auditLog(req.user.id, isActive ? 'customer_activated' : 'customer_deactivated', 'customer', user.id, {});
  res.json({ message: `Customer ${isActive ? 'activated' : 'deactivated'}.` });
});

// DELETE /api/admin/artists/:id - Remove fake / fraudulent artist account & profile
router.delete('/artists/:id', async (req, res) => {
  const artist = db.artists.find((a) => a.id === req.params.id);
  if (!artist) return res.status(404).json({ error: 'Artist not found.' });

  const linkedUser = db.users.find((u) => u.id === artist.userId);
  if (linkedUser && (linkedUser.role === 'admin' || linkedUser.id === req.user.id)) {
    return res.status(403).json({ error: 'Cannot delete an administrator account.' });
  }

  const reason = String(req.body?.reason || req.query?.reason || 'Removed as fake/unverified account by Admin').trim();

  // Delete verification dossiers, favorites, sessions, artist profile & linked user
  const verifs = (db.verifications || []).filter((v) => v.artistId === artist.id || v.userId === artist.userId);
  for (const v of verifs) await deleteById('verifications', v.id);

  const favs = (db.favorites || []).filter((f) => f.artistId === artist.id);
  for (const f of favs) await deleteById('favorites', f.id);

  if (linkedUser) {
    const sess = (db.sessions || []).filter((s) => s.userId === linkedUser.id);
    for (const s of sess) await deleteById('sessions', s.id);
    await deleteById('users', linkedUser.id);
  }

  await deleteById('artists', artist.id);

  await auditLog(req.user.id, 'artist_deleted_fake', 'artist', artist.id, {
    displayName: artist.displayName,
    email: linkedUser?.email,
    reason,
  });

  res.json({ message: `Artist "${artist.displayName}" permanently deleted.`, deletedArtistId: artist.id });
});

// DELETE /api/admin/customers/:id - Remove fake / fraudulent customer account
router.delete('/customers/:id', async (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id && u.role === 'customer');
  if (!user) return res.status(404).json({ error: 'Customer not found.' });
  if (user.id === req.user.id || user.role === 'admin') {
    return res.status(403).json({ error: 'Cannot delete an administrator account.' });
  }

  const reason = String(req.body?.reason || req.query?.reason || 'Removed as fake/fraudulent customer by Admin').trim();

  const verifs = (db.verifications || []).filter((v) => v.userId === user.id);
  for (const v of verifs) await deleteById('verifications', v.id);

  const favs = (db.favorites || []).filter((f) => f.customerId === user.id);
  for (const f of favs) await deleteById('favorites', f.id);

  const sess = (db.sessions || []).filter((s) => s.userId === user.id);
  for (const s of sess) await deleteById('sessions', s.id);

  await deleteById('users', user.id);

  await auditLog(req.user.id, 'customer_deleted_fake', 'customer', user.id, {
    name: user.name,
    email: user.email,
    reason,
  });

  res.json({ message: `Customer "${user.name}" permanently deleted.`, deletedCustomerId: user.id });
});

// ── Booking Ledger & Financial Management ───────────────────

// GET /api/admin/bookings - Comprehensive Financial Ledger
router.get('/bookings', (req, res) => {
  const { search, status, page = 1, limit = 50 } = req.query;

  const ledger = buildLedger();
  // Enrich all bookings with full financial and relationship data
  let bookings = db.bookings.map((b) => {
    const customer = db.users.find((u) => u.id === b.customerId);
    const artist = db.artists.find((a) => a.id === b.artistId);
    const entry = ledger.entries.get(b.id);
    // A commission split exists only once the artist has quoted a price.
    const isQuoted = b.quotedPrice != null;

    // Find payments associated with this booking
    const bookingPayments = (db.payments || []).filter((p) => p.bookingId === b.id);
    const advancePayment = bookingPayments.find((p) => p.milestone === 'advance' && (!p.orderId || b.appliedPayments?.advance === p.id));
    const balancePayment = bookingPayments.find((p) => p.milestone === 'balance' && (!p.orderId || b.appliedPayments?.balance === p.id));

    return {
      ...b,
      payments: bookingPayments,
      messageCount: (db.messages || []).filter((m) => m.bookingId === b.id).length,
      customerName: customer?.name || 'Client',
      customerEmail: customer?.email || '',
      customerPhone: customer?.phone || '',
      artistName: artist?.displayName || 'Performer',
      artistCategory: artist?.category || 'Talent',
      artistTier: artist?.artistTier || 'emerging',
      artistVerificationStatus: artist?.verificationStatus || (artist?.verified ? 'verified' : 'unverified'),
      contractValue: entry.contractValue,
      isQuoted,
      platformCommission: isQuoted ? entry.commission : null,
      artistEarnings: isQuoted ? entry.artistEarnings : null,
      hasVerifiedPayment: entry.isPaid,
      isDemo: entry.isDemo,
      escrowStatus: getEscrowStatus(entry, bookingPayments.filter((p) => p.refundStatus)),
      advancePayment: advancePayment ? { amount: advancePayment.amount, paidAt: advancePayment.paidAt || advancePayment.createdAt, isVerified: isRealPayment(advancePayment) } : null,
      balancePayment: balancePayment ? { amount: balancePayment.amount, paidAt: balancePayment.paidAt || balancePayment.createdAt, isVerified: isRealPayment(balancePayment) } : null,
    };
  });

  const money = computeBookingMoney(ledger);

  const statusCounts = {
    all: bookings.length,
    confirmed: bookings.filter((b) => b.status === 'confirmed').length,
    completed: bookings.filter((b) => b.status === 'completed').length,
    quoted: bookings.filter((b) => b.status === 'quoted').length,
    requested: bookings.filter((b) => b.status === 'requested').length,
    cancelled: bookings.filter((b) => b.status === 'cancelled' || b.status === 'declined').length,
  };

  if (search) {
    const q = search.toLowerCase();
    bookings = bookings.filter(
      (b) =>
        b.customerName?.toLowerCase().includes(q) ||
        b.artistName?.toLowerCase().includes(q) ||
        b.eventType?.toLowerCase().includes(q) ||
        b.id?.toLowerCase().includes(q) ||
        b.eventLocation?.venue?.toLowerCase().includes(q) ||
        b.eventLocation?.city?.toLowerCase().includes(q)
    );
  }
  if (status && status !== 'all') bookings = bookings.filter((b) => b.status === status);

  bookings.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const p = Number(page), l = Number(limit);
  const total = bookings.length;
  res.json({
    bookings: bookings.slice((p - 1) * l, p * l),
    summary: {
      totalGrossVolume: money.grossBookingValue,
      paidBookings: money.paidBookings,
      totalPlatformRevenue: money.commissionEarned,
      commissionPending: money.commissionPending,
      totalEscrowHeld: money.balances.held,
      artistEarningsDue: money.balances.artistEarningsDue,
      moneyBalances: money.balances,
      excluded: computeExcluded(ledger),
      totalTransactions: total,
      statusCounts,
    },
    pagination: { total, page: p, limit: l, pages: Math.ceil(total / l) },
  });
});

// ── Audit Logs ─────────────────────────────────────────────

// GET /api/admin/audit-logs
router.get('/audit-logs', async (req, res) => {
  if ((!db.auditLogs || db.auditLogs.length === 0) && isMongoConnected()) {
    try {
      const mongoLogs = await loadCollectionFromMongo('auditLogs');
      if (mongoLogs && mongoLogs.length > 0) {
        db.auditLogs.length = 0;
        for (const log of mongoLogs) {
          db.auditLogs.push(log);
        }
      }
    } catch (e) {
      console.warn('Failed to fetch auditLogs from Mongo:', e.message);
    }
  }

  const logs = (db.auditLogs || []).map((l) => {
    const admin = db.users.find((u) => u.id === l.adminId);
    let targetName = '';
    if (l.targetType === 'artist') {
      const art = db.artists.find((a) => a.id === l.targetId);
      targetName = art?.displayName || '';
    } else if (l.targetType === 'verification') {
      const v = (db.verifications || []).find((ver) => ver.id === l.targetId);
      const art = db.artists.find((a) => a.id === v?.artistId || a.userId === v?.userId);
      targetName = art?.displayName || v?.artistName || '';
    } else if (l.targetType === 'customer' || l.targetType === 'user') {
      const u = db.users.find((usr) => usr.id === l.targetId);
      targetName = u?.name || u?.email || '';
    }
    return {
      ...l,
      adminName: admin?.name || 'Super Admin',
      adminEmail: admin?.email || '',
      targetName: targetName || l.details?.artistName || '',
    };
  }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.json({ auditLogs: logs, logs });
});

// ── Revenue Analytics ──────────────────────────────────────
router.get('/revenue', (req, res) => {
  const ledger = buildLedger();
  const revenueByCategory = {};
  const revenueByCity = {};
  const byArtist = {};
  for (const e of ledger.entries.values()) {
    if (!e.isSettled) continue;
    const artist = db.artists.find((a) => a.id === e.booking.artistId);
    const category = artist?.category || 'Unknown';
    const city = e.booking.eventLocation?.city || 'Unknown';
    revenueByCategory[category] = (revenueByCategory[category] || 0) + e.commission;
    revenueByCity[city] = (revenueByCity[city] || 0) + e.commission;
    if (!artist) continue;
    const t = byArtist[artist.id] ||= {
      id: artist.id, displayName: artist.displayName, category: artist.category, earnings: 0, bookings: 0,
    };
    t.earnings += e.artistEarnings;
    t.bookings += 1;
  }
  const topArtists = Object.values(byArtist).sort((a, b) => b.earnings - a.earnings).slice(0, 10);
  res.json({ revenueByCategory, revenueByCity, topArtists });
});

// ── Memberships & Subscriptions Management ─────────────────
// ── UPI ID and bank account that members may pay into ────
router.get('/transfer-details', (req, res) => {
  res.json({ details: getTransferDetails() });
});

router.put('/transfer-details', asyncHandler(async (req, res) => {
  const { details, error } = parseTransferDetails(req.body || {});
  if (error) return res.status(400).json({ error });
  const saved = await saveTransferDetails(details, req.user.id);
  await saveItem('auditLogs', {
    id: newId(),
    adminId: req.user.id,
    action: saved ? 'transfer_details_changed' : 'transfer_details_removed',
    targetType: 'system',
    targetId: 'transfer_details',
    details: saved ? { upiId: saved.upiId, accountEnding: saved.accountNumber.slice(-4) } : {},
    createdAt: now(),
  });
  // A changed payee is worth a second look, so every admin hears about it.
  await notifyAdmins('transfer_details_changed', saved
    ? `${req.user.name} changed the UPI or bank details members pay into. Check them if you did not expect this.`
    : `${req.user.name} turned off UPI and bank transfers.`);
  res.json({ details: saved });
}));

router.get('/memberships', (req, res) => {
  const { role } = req.query;
  const allMemberships = (db.memberships || []).slice().sort((a, b) => new Date(b.requestedAt || b.createdAt) - new Date(a.requestedAt || a.createdAt));
  const memberships = role && ['artist', 'customer'].includes(role)
    ? allMemberships.filter((m) => (m.roleScope || (m.userRole === 'artist' ? 'artist' : 'customer')) === role)
    : allMemberships;

  const ledger = buildLedger();
  res.json({
    memberships: memberships.map((m) => ({ ...m, isCounted: isCountedPlan(m, ledger) })),
    metrics: computeMembershipMetrics(ledger),
  });
});

// ── Admin AI Governance & Role-Separated Execution Feed ───
router.get('/ai-activity', (req, res) => {
  const { role } = req.query;
  const all = (db.aiExecutions || [])
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const filtered = role && ['customer', 'artist', 'manager', 'admin'].includes(role)
    ? all.filter((e) => (e.roleScope || e.userRole) === role)
    : all;

  const byRole = { customer: 0, artist: 0, manager: 0, admin: 0, guest: 0 };
  const byModule = {};
  all.forEach((e) => {
    const r = e.roleScope || e.userRole || 'guest';
    byRole[r] = (byRole[r] || 0) + 1;
    const mod = e.module || 'general';
    byModule[mod] = (byModule[mod] || 0) + 1;
  });

  res.json({
    executions: filtered.slice(0, 100),
    total: all.length,
    byRole,
    byModule,
  });
});

router.put('/memberships/:id/review', async (req, res) => {
  const { status, adminNotes = '' } = req.body; // 'active' or 'rejected'
  if (!['active', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be active or rejected.' });
  }
  const found = (db.memberships || []).find((m) => m.id === req.params.id);
  if (!found) return res.status(404).json({ error: 'Membership application not found.' });

  const outcome = await withLock(`membership:${found.userId}`, async () => {
    const current = db.memberships.find((m) => m.id === found.id);
    const review = { adminNotes, reviewedBy: req.user.id, reviewedAt: now() };

    if (status === 'active') {
      if (current.status === 'active') {
        // Already active: keep the note, never restart or extend the paid period.
        return { membership: await updateById('memberships', current.id, review) };
      }
      if (!['pending', 'rejected'].includes(current.status)) {
        return { error: `This request is ${current.status} and can no longer be approved.` };
      }
      const membership = await activateMembership(current, review);
      await notify(membership.userId, 'membership_activated',
        `Membership Activated! Admin has verified your payment via ${membership.paymentMethod}. You are now an active ${membership.planName} tier member.`);
      return { membership };
    }

    if (!['pending', 'active'].includes(current.status)) {
      return { error: `This request is already ${current.status}.` };
    }
    const wasActive = current.status === 'active';
    if (wasActive) await endMembership(current, 'rejected', review);
    else {
      await updateById('memberships', current.id, { ...review, status: 'rejected' });
      if (db.users.some((u) => u.id === current.userId)) {
        await updateById('users', current.userId, { pendingMembershipPlan: null });
      }
    }
    await notify(current.userId, 'membership_rejected', wasActive
      ? `Your ${current.planName} plan was ended by GoArts Admin. Remarks: "${adminNotes || 'Payment could not be verified.'}".`
      : `Membership Application Update: Your ${current.planName} Plan request could not be verified. Admin Remarks: "${adminNotes || 'Payment verification details did not match.'}". Please re-submit with valid transaction proof.`);
    return { membership: db.memberships.find((m) => m.id === current.id) };
  });
  if (outcome.error) return res.status(409).json({ error: outcome.error });
  const { membership } = outcome;

  await saveItem('auditLogs', {
    id: newId(),
    adminId: req.user.id,
    action: status === 'active' ? 'MEMBERSHIP_ACTIVATED' : 'MEMBERSHIP_REJECTED',
    targetType: 'membership',
    targetId: membership.id,
    details: {
      userId: membership.userId,
      userName: membership.userName,
      planId: membership.planId,
      amount: membership.amount,
      paymentMethod: membership.paymentMethod,
      adminNotes,
    },
    createdAt: now(),
  });

  res.json({ success: true, membership });
});

// ── Refund review ──────────────────────────────────────────
// PUT /api/admin/payments/:id/refund - Refund a flagged payment, or record why it is not refunded
router.put('/payments/:id/refund', asyncHandler(async (req, res) => {
  const payment = (db.payments || []).find((p) => p.id === req.params.id);
  if (!payment) return res.status(404).json({ error: 'Payment not found.' });
  const { action = 'refund', amount, note } = req.body;
  const updated = await refundPayment(payment, { action, amount, note });
  await auditLog(req.user.id, action === 'decline' ? 'REFUND_DECLINED' : 'REFUND_ISSUED', 'payment', payment.id, {
    bookingId: payment.bookingId, refundStatus: updated.refundStatus, refundedAmount: updated.refundedAmount || 0, note,
  });
  res.json({ success: true, payment: updated });
}));

// GET /api/admin/payments/refunds - Payments waiting for a refund decision
router.get('/payments/refunds', (req, res) => {
  const payments = (db.payments || [])
    .filter((p) => ['due', 'processing'].includes(p.refundStatus))
    .map((p) => {
      const customer = db.users.find((u) => u.id === p.customerId);
      return {
        ...p,
        customerName: customer?.name || 'Client',
        customerEmail: customer?.email || '',
        isVerified: isRealPayment(p),
      };
    });
  res.json({ payments });
});

// ── 4-Stream Revenue Ledger: Ads & Sponsorships Governance ─────────
router.get('/revenue-streams', (req, res) => {
  const summary = computeEcosystemRevenueSummary();
  const adCampaigns = (db.adCampaigns || [])
    .slice()
    .sort((a, b) => new Date(b.requestedAt || b.createdAt) - new Date(a.requestedAt || a.createdAt));
  const sponsorships = (db.sponsorships || [])
    .slice()
    .sort((a, b) => new Date(b.requestedAt || b.createdAt) - new Date(a.requestedAt || a.createdAt));

  res.json({
    summary,
    adCampaigns,
    sponsorships,
  });
});

router.put('/ad-campaigns/:id/review', async (req, res) => {
  const { id } = req.params;
  const { status, adminNotes = '' } = req.body;
  if (!['active', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be active or rejected.' });
  }
  const campaign = (db.adCampaigns || []).find((a) => a.id === id);
  if (!campaign) return res.status(404).json({ error: 'Ad campaign not found.' });

  campaign.status = status;
  campaign.adminNotes = adminNotes;
  campaign.reviewedBy = req.user.id;
  campaign.reviewedAt = now();
  if (status === 'active') campaign.activatedAt = now();
  await updateById('adCampaigns', campaign.id, campaign);

  await auditLog(req.user.id, status === 'active' ? 'AD_CAMPAIGN_ACTIVATED' : 'AD_CAMPAIGN_REJECTED', 'adCampaign', campaign.id, {
    brandName: campaign.brandName,
    brandCategory: campaign.brandCategory,
    amount: campaign.amount,
    adminNotes,
  });

  res.json({ success: true, campaign });
});

router.delete('/ad-campaigns/:id', async (req, res) => {
  const { id } = req.params;
  const campaign = (db.adCampaigns || []).find((a) => a.id === id);
  if (!campaign) return res.status(404).json({ error: 'Ad campaign not found.' });
  await deleteById('adCampaigns', id);
  await auditLog(req.user.id, 'AD_CAMPAIGN_DELETED', 'adCampaign', id, { brandName: campaign.brandName });
  res.json({ success: true });
});

router.put('/sponsorships/:id/review', async (req, res) => {
  const { id } = req.params;
  const { status, adminNotes = '' } = req.body;
  if (!['active', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be active or rejected.' });
  }
  const sponsorship = (db.sponsorships || []).find((s) => s.id === id);
  if (!sponsorship) return res.status(404).json({ error: 'Sponsorship deal not found.' });

  sponsorship.status = status;
  sponsorship.adminNotes = adminNotes;
  sponsorship.reviewedBy = req.user.id;
  sponsorship.reviewedAt = now();
  if (status === 'active') sponsorship.activatedAt = now();
  await updateById('sponsorships', sponsorship.id, sponsorship);

  await auditLog(req.user.id, status === 'active' ? 'SPONSORSHIP_ACTIVATED' : 'SPONSORSHIP_REJECTED', 'sponsorship', sponsorship.id, {
    sponsorName: sponsorship.sponsorName,
    eventTitle: sponsorship.eventTitle,
    amount: sponsorship.amount,
    adminNotes,
  });

  res.json({ success: true, sponsorship });
});

router.delete('/sponsorships/:id', async (req, res) => {
  const { id } = req.params;
  const sponsorship = (db.sponsorships || []).find((s) => s.id === id);
  if (!sponsorship) return res.status(404).json({ error: 'Sponsorship deal not found.' });
  await deleteById('sponsorships', id);
  await auditLog(req.user.id, 'SPONSORSHIP_DELETED', 'sponsorship', id, { sponsorName: sponsorship.sponsorName });
  res.json({ success: true });
});

export default router;
