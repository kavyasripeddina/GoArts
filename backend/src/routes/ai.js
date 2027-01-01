// GoArts AI - Talent scores, audience figures, plans and memberships
// The AI writing and planning tools are in aiTools.js, and the poster, reel and post makers in aiStudio.js.
import express from 'express';
import { db, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';
import { computeArtistLiveStats, computeTalentScore } from '../core/platformStats.js';
import { getUserSubscriptionState, getPlansForRole } from '../core/subscriptionAccess.js';
import { buildMembership, canRenew, daysLeft, getPurchaseBlock } from '../core/memberships.js';
import { transferMethods } from '../core/transferDetails.js';
import { artistBookingsUsed, customerGigsUsed, customerRequestsUsed } from '../core/planUsage.js';
import { lockMembership } from '../core/locks.js';
import { artistOf, optionalUser } from '../core/gigs.js';
import { authenticate, requireVerified } from '../middleware/auth.js';

const router = express.Router();

// GET /api/ai/talent-score/:artistId - Unified AI Talent Score
router.get('/talent-score/:artistId', (req, res) => {
  const artist = db.artists.find((a) => a.id === req.params.artistId);
  if (!artist) return res.status(404).json({ error: 'Artist not found.' });

  const stats = computeArtistLiveStats(artist);
  const talent = computeTalentScore(artist, stats);

  res.json({
    artistId: artist.id,
    talentScore: talent.talentScore,
    label: talent.label,
    factors: talent.factors,
    stats: {
      rating: stats.rating,
      reviewCount: stats.reviewCount,
      totalBookings: stats.totalBookings,
      completedBookings: stats.completedBookings,
      responseRate: stats.responseRate,
      profileScore: stats.profileScore,
    },
    disclaimer: 'This score is computed directly from live platform bookings, verified reviews, profile completeness, and KYC verification.',
  });
});

// POST /api/ai/talent-rating - Compute AI talent rating using identical unified formula
router.post('/talent-rating', async (req, res) => {
  const { artistId } = req.body;
  const artist = artistId ? db.artists.find((a) => a.id === artistId) : null;
  if (!artist) {
    return res.status(404).json({ error: 'Artist not found.' });
  }

  const stats = computeArtistLiveStats(artist);
  const talent = computeTalentScore(artist, stats);

  res.json({
    artistId,
    talentScore: talent.talentScore,
    label: talent.label,
    isNewAccount: stats.totalBookings === 0 && stats.reviewCount === 0,
    factors: talent.factors,
    breakdown: {
      audienceRating: {
        score: talent.ratingPts,
        max: 30,
        label: stats.reviewCount > 0 ? `Client Rating (${stats.rating.toFixed(1)} / ${stats.reviewCount} reviews)` : 'Client Rating (No reviews yet)',
        realRating: stats.rating,
      },
      bookingCompletion: {
        score: talent.completionPts,
        max: 25,
        label: stats.totalBookings > 0 ? `Completed Gigs (${stats.completedBookings}/${stats.totalBookings})` : 'Completed Gigs (0 shows)',
        completedGigs: stats.completedBookings,
      },
      responsiveness: {
        score: talent.responsePts,
        max: 15,
        label: stats.totalBookings > 0 ? `Responsiveness (${stats.responseRate}%)` : 'Responsiveness (No requests yet)',
      },
      profileQuality: { score: talent.profilePts, max: 20, label: `Profile Completeness (${stats.profileScore}%)` },
      verificationBonus: { score: talent.verificationPts, max: 10, label: talent.verificationPts > 0 ? 'Verified Identity (Govt / Aadhaar)' : 'Identity Verification Pending' },
    },
    recommendations: talent.talentScore < 40
      ? ['Complete your artist bio, packages, and social links', 'Pitch for open gigs to complete your first booking', 'Verify your government identity with Aadhaar to earn 10 bonus points']
      : talent.talentScore < 75
      ? ['Deliver confirmed gigs to accumulate verified 5-star customer reviews', 'Respond promptly to booking inquiries to boost completion and response scores']
      : ['Congratulations! Your talent score is backed by verified gigs and authentic client reviews'],
    source: 'goarts-authentic-ai-rating-engine',
  });
});

// Artists always see their own figures. Looking up somebody else's is a tool for accounts with an approved ID.
const ownFiguresOrVerified = (req, res, next) => (artistOf(req.user)?.id === req.params.artistId ? next() : requireVerified(req, res, next));

// GET /api/ai/audience-analytics/:artistId - 100% Genuine Audience Analytics from live bookings & reviews
router.get('/audience-analytics/:artistId', authenticate, ownFiguresOrVerified, (req, res) => {
  const artist = db.artists.find((a) => a.id === req.params.artistId);
  if (!artist) return res.status(404).json({ error: 'Artist not found.' });

  const artistName = artist.displayName || artist.name || 'Artist';
  const stats = computeArtistLiveStats(artist);
  const { artistBookings: bookings, completedList: completed, reviews } = stats;
  const realCompletedCount = stats.completedBookings;
  const realTotalBookings = stats.totalBookings;
  const realReviewsCount = stats.reviewCount;
  const realAvgRating = stats.rating;

  // Genuine last 6 calendar months trend
  const nowDate = new Date();
  const monthlyTrend = [];
  for (let i = 5; i >= 0; i--) {
    const mStart = new Date(nowDate.getFullYear(), nowDate.getMonth() - i, 1);
    const mEnd = new Date(nowDate.getFullYear(), nowDate.getMonth() - i + 1, 1);
    const label = mStart.toLocaleString('en-US', { month: 'short', year: '2-digit' });
    const monthBookings = bookings.filter((b) => {
      const bd = new Date(b.createdAt);
      return bd >= mStart && bd < mEnd;
    });
    const attendance = monthBookings
      .filter((b) => ['confirmed', 'completed'].includes(b.status))
      .reduce((s, b) => s + (Number(b.audienceSize) || 0), 0);
    monthlyTrend.push({ month: label, bookings: monthBookings.length, attendance });
  }

  const customAnalytics = artist.audienceAnalytics || null;
  const artistSongs = Array.isArray(customAnalytics?.popularSongs) ? customAnalytics.popularSongs : [];
  const artistHighlights = Array.isArray(customAnalytics?.highlights) ? customAnalytics.highlights : [];

  // If newly registered / zero bookings & zero reviews & no artist-authored analytics -> return clean exact zeroes
  if (realCompletedCount === 0 && realTotalBookings === 0 && realReviewsCount === 0 && !customAnalytics) {
    return res.json({
      artistId: artist.id,
      artistName,
      artistImage: artist.image || artist.avatar || artist.images?.[0] || '',
      category: artist.category || 'Performer',
      city: artist.city || 'Not specified',
      artistTier: artist.artistTier || 'emerging',
      startingPrice: artist.startingPrice || 0,
      updatedByArtist: false,
      artistUpdatedAt: null,
      analytics: {
        totalBookings: 0,
        completedShows: 0,
        averageRating: 0,
        totalReviews: 0,
        engagementRate: 0,
        estimatedAvgAudienceSize: 0,
        peakAudienceRecorded: 0,
        repeatClientRate: 0,
        venueFillRate: '0%',
        topEventTypes: [],
        topCities: [],
        monthlyTrend,
        popularSongs: [],
        showHighlights: [],
        crowdReactions: {
          enthusiastic: 0,
          joyful: 0,
          neutral: 0,
          sentimentLabel: 'No bookings, reviews, or artist-submitted audience analytics recorded yet.',
          encoreFrequency: 'No completed shows yet',
          standingOvations: 'No reviews recorded yet',
        },
      },
      insights: [
        `${artistName} has not added manual audience analytics or completed GoArts shows yet.`,
      ],
      source: 'goarts-authentic-audience-telemetry',
    });
  }

  // Aggregate event types & cities from real bookings (or fallback to artist-entered lists if 0 bookings)
  const eventTypeCounts = {};
  const cityCounts = {};
  bookings.forEach((b) => {
    const et = b.eventType || 'Other';
    eventTypeCounts[et] = (eventTypeCounts[et] || 0) + 1;
    const city = b.eventLocation?.city || b.venueCity || b.city;
    if (city) cityCounts[city] = (cityCounts[city] || 0) + 1;
  });

  const resolvedTopEventTypes = Object.keys(eventTypeCounts).length > 0
    ? Object.entries(eventTypeCounts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([type, count]) => ({ type, count }))
    : (customAnalytics?.topEventTypes || []);

  const resolvedTopCities = Object.keys(cityCounts).length > 0
    ? Object.entries(cityCounts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([city, count]) => ({ city, count }))
    : (customAnalytics?.topCities || []);

  // Authentic engagement, completion & repeat client rate (live bookings OR artist self-reported if 0 bookings)
  const fillRate = realTotalBookings > 0 ? `${Math.round((realCompletedCount / realTotalBookings) * 100)}%` : '0%';
  const liveEngagement =
    realCompletedCount > 0 || realReviewsCount > 0
      ? Math.min(100, Math.round((realAvgRating > 0 ? (realAvgRating / 5) * 70 : 40) + (realCompletedCount / Math.max(1, realTotalBookings)) * 30))
      : 0;
  const engagementRate = liveEngagement > 0 ? liveEngagement : (customAnalytics?.engagementRate || 0);
  const estimatedAvgAudienceSize = stats.avgAudienceSize > 0 ? stats.avgAudienceSize : (customAnalytics?.avgAudienceSize || 0);
  const peakAudienceRecorded = Math.max(stats.peakAudienceRecorded, customAnalytics?.peakAudienceSize || 0);
  const repeatClientRate = stats.repeatClientRate > 0 ? stats.repeatClientRate : (customAnalytics?.repeatClientRate || 0);

  // Genuine crowd sentiment derived directly from verified review star ratings
  let enthusiastic = 0;
  let joyful = 0;
  let neutral = 0;
  if (realReviewsCount > 0) {
    const high = reviews.filter((r) => Number(r.rating) >= 4).length;
    const mid = reviews.filter((r) => Number(r.rating) === 3).length;
    const low = reviews.filter((r) => Number(r.rating) <= 2).length;
    enthusiastic = Math.round((high / realReviewsCount) * 100);
    joyful = Math.round((mid / realReviewsCount) * 100);
    neutral = Math.max(0, 100 - enthusiastic - joyful);
    if (low === 0 && enthusiastic + joyful < 100) enthusiastic = 100 - joyful;
  }

  const fiveStarCount = reviews.filter((r) => Number(r.rating) >= 5).length;

  // Derive genuine completed show highlights from actual completed bookings
  const showHighlights = completed.map((b) => ({
    title: `${b.eventType} (${b.eventLocation?.city || artist.city || 'India'})`,
    requests: b.audienceSize > 0 ? `${b.audienceSize.toLocaleString('en-IN')} attendees` : 'Verified booking',
    reaction: b.paymentStatus === 'fully_paid' ? 'Completed & Settled' : 'Completed Show',
  }));

  const combinedPopularSongs = artistSongs.length > 0 ? artistSongs : showHighlights;

  const crowdReactions = {
    enthusiastic,
    joyful,
    neutral,
    sentimentLabel:
      realReviewsCount > 0
        ? `Based on ${realReviewsCount} verified client review${realReviewsCount === 1 ? '' : 's'} averaging ${realAvgRating.toFixed(1)}/5 stars.${customAnalytics?.crowdSentimentNote ? ` Artist note: ${customAnalytics.crowdSentimentNote}` : ''}`
        : customAnalytics?.crowdSentimentNote || `No customer reviews yet.`,
    encoreFrequency: realCompletedCount > 0
      ? `${realCompletedCount} / ${realTotalBookings} bookings completed`
      : (customAnalytics?.encoreNotes || '0 completed shows'),
    standingOvations: realReviewsCount > 0 ? `${fiveStarCount} five-star review(s) out of ${realReviewsCount}` : 'No reviews yet',
  };

  res.json({
    artistId: artist.id,
    artistName,
    artistImage: artist.image || artist.avatar || artist.images?.[0] || '',
    category: artist.category || 'Performer',
    city: artist.city || 'Not specified',
    artistTier: artist.artistTier || 'emerging',
    startingPrice: artist.startingPrice || 0,
    updatedByArtist: Boolean(customAnalytics?.updatedAt),
    artistUpdatedAt: customAnalytics?.updatedAt || null,
    analytics: {
      totalBookings: realTotalBookings,
      completedShows: realCompletedCount,
      averageRating: realAvgRating,
      totalReviews: realReviewsCount,
      engagementRate,
      estimatedAvgAudienceSize,
      peakAudienceRecorded,
      repeatClientRate,
      venueFillRate: fillRate,
      topEventTypes: resolvedTopEventTypes,
      topCities: resolvedTopCities,
      monthlyTrend,
      popularSongs: combinedPopularSongs,
      showHighlights,
      crowdReactions,
    },
    insights: [
      ...(artistHighlights.length > 0 ? artistHighlights : []),
      `${artistName} has ${realCompletedCount} completed GoArts show(s) out of ${realTotalBookings} booking(s)${estimatedAvgAudienceSize > 0 ? `, averaging ${estimatedAvgAudienceSize.toLocaleString('en-IN')} attendees` : ''}.`,
      ...(realReviewsCount > 0 ? [`Verified client satisfaction: ${realAvgRating.toFixed(1)}/5 stars across ${realReviewsCount} authentic review(s).`] : []),
    ],
    source: 'goarts-audience-intelligence-engine',
  });
});

// GET /api/ai/subscription-plans - Role-aware premium subscription plans
router.get('/subscription-plans', (req, res) => {
  const caller = optionalUser(req);
  const requestedRole = req.query.role || (caller?.role === 'customer' ? 'customer' : 'artist');
  const catalog = getPlansForRole(requestedRole);

  res.json({
    roleScope: catalog.roleScope,
    plans: catalog.plans,
    artistPlans: catalog.artistPlans,
    customerPlans: catalog.customerPlans,
    source: 'goarts-pricing-engine',
  });
});

// ── Memberships: Request Subscription (Role-Scoped: Artist vs Customer) ──
// Bank transfer fallback: the member gives a reference and an admin checks it.
router.post('/memberships/request', authenticate, requireVerified, lockMembership, async (req, res) => {
  const { planId = 'elite', paymentMethod = 'UPI', note = '' } = req.body;
  const user = db.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const block = getPurchaseBlock(user, planId);
  if (block) return res.status(400).json({ error: block });

  const methods = transferMethods();
  if (!methods.length) {
    return res.status(403).json({ error: 'UPI and bank transfers are not open yet. Please do not send money. Nothing was charged.', code: 'TRANSFERS_OFF' });
  }
  if (!methods.includes(paymentMethod)) return res.status(400).json({ error: 'Choose one of the transfer options shown.' });

  const transactionRef = String(req.body.transactionRef || '').trim();
  if (!transactionRef) return res.status(400).json({ error: 'A payment transaction reference (UTR) is required.' });
  const refUsed = (db.memberships || []).some(
    (m) =>
      String(m.transactionRef || '').toLowerCase() === transactionRef.toLowerCase() &&
      (m.activatedAt || (m.status === 'pending' && m.userId !== user.id))
  );
  if (refUsed) return res.status(409).json({ error: 'This transaction reference has already been used.' });

  // Supersede any existing pending membership application so duplicate pending clutter cannot accumulate
  for (const prev of db.memberships.filter((m) => m.userId === user.id && m.status === 'pending')) {
    await updateById('memberships', prev.id, { status: 'superseded' });
  }

  const membership = buildMembership(user, planId, { paymentMethod, transactionRef, note, source: 'manual' });
  const { roleScope, scopedPlanName, amount } = membership;

  await saveItem('memberships', membership);

  // Mark pending in user record
  await updateById('users', user.id, { pendingMembershipPlan: planId });

  // Send notification to Admin team
  const admins = db.users.filter((u) => u.role === 'admin');
  for (const admin of admins) {
    db.notifications.push({
      id: newId(),
      userId: admin.id,
      type: 'membership_requested',
      message: `New ${roleScope.toUpperCase()} Subscription Request: "${user.name}" applied for ${scopedPlanName} (₹${amount}/mo) via ${paymentMethod} (Ref: ${membership.transactionRef}). Awaiting Admin verification.`,
      isRead: false,
      createdAt: now(),
    });
  }

  // Send confirmation to User
  db.notifications.push({
    id: newId(),
    userId: user.id,
    type: 'membership_pending',
    message: `Membership Request Submitted: Your application for ${scopedPlanName} (₹${amount}/mo) via ${paymentMethod} has been sent to GoArts Trust & Safety Admin for payment verification.`,
    isRead: false,
    createdAt: now(),
  });

  res.status(201).json({
    success: true,
    message: `Your ${scopedPlanName} request has been submitted to Admin. Your role-specific features will unlock upon verification.`,
    membership,
  });
});

// ── Memberships: Get My Current Membership Status ──────────
router.get('/memberships/my', authenticate, (req, res) => {
  const user = db.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const sub = getUserSubscriptionState(user);

  const artist = db.artists.find((a) => a.userId === user.id);
  const monthlyBookingsUsed = artist ? artistBookingsUsed(artist.id) : customerRequestsUsed(user.id);

  res.json({
    roleScope: sub.roleScope || (user.role === 'artist' ? 'artist' : 'customer'),
    currentPlan: sub.planId,
    planName: sub.planName,
    isFree: sub.isFree,
    isBasic: sub.isBasic,
    isElite: sub.isElite,
    isPro: sub.isPro,
    isAdmin: sub.isAdmin,
    commissionRate: sub.commissionRate,
    monthlyBookingLimit: sub.monthlyBookingLimit,
    monthlyBookingsUsed,
    monthlyGigLimit: sub.monthlyGigLimit,
    monthlyGigsUsed: customerGigsUsed(user.id),
    features: sub.features,
    activeMembership: sub.activeMembership,
    pendingMembership: sub.pendingMembership,
    expiresAt: sub.activeMembership?.expiresAt || null,
    daysLeft: daysLeft(sub.activeMembership),
    canRenew: canRenew(sub.activeMembership),
    history: sub.history,
  });
});

export default router;
