// GoArts AI - Single Source of Truth Metrics & Calculation Engine
// Every show count, rating, financial total, audience stat, and talent score
// is derived strictly from live database collections with zero synthetic padding.
import { db } from '../db/inMemoryDb.js';

/**
 * Compute deterministic 0-100 profile completeness score from filled artist fields.
 */
export function computeArtistProfileScore(artist) {
  if (!artist) return 0;
  let score = 0;
  if (artist.displayName && String(artist.displayName).trim()) score += 10;
  if (artist.bio && String(artist.bio).trim().length > 20) score += 15;
  if (artist.category && String(artist.category).trim()) score += 10;
  if (Array.isArray(artist.genres) && artist.genres.length > 0) score += 10;
  if (Array.isArray(artist.languages) && artist.languages.length > 0) score += 10;
  if (artist.city && String(artist.city).trim()) score += 5;
  if (Number(artist.startingPrice) > 0) score += 10;
  if (artist.image && String(artist.image).trim()) score += 15;
  if (Array.isArray(artist.packages) && artist.packages.length > 0) score += 10;
  const links = artist.socialLinks || {};
  if (links.instagram || links.youtube || links.spotify || links.website) score += 5;
  return Math.min(100, score);
}

/**
 * Extract canonical contract value, platform commission, and artist net share for a booking.
 */
export function getBookingFinancials(booking) {
  const contractValue = Number(booking.quotedPrice || booking.contractValue || booking.budget || 0);
  const commission =
    booking.platformCommission != null
      ? Number(booking.platformCommission)
      : Math.round(contractValue * 0.15);
  const artistEarnings =
    booking.artistEarnings != null
      ? Number(booking.artistEarnings)
      : Math.max(0, contractValue - commission);
  return { contractValue, commission, artistEarnings };
}

/**
 * Compute authoritative live stats for a single artist directly from db.bookings,
 * db.reviews, db.messages, and db.payments.
 */
export function computeArtistLiveStats(artist) {
  if (!artist) {
    return {
      totalBookings: 0,
      completedBookings: 0,
      confirmedBookings: 0,
      quotedBookings: 0,
      requestedBookings: 0,
      cancelledBookings: 0,
      activeBookings: 0,
      reviewCount: 0,
      rating: 0,
      responseRate: 0,
      profileScore: 0,
      gmv: 0,
      totalEarnings: 0,
      settledEarnings: 0,
      upcomingConfirmedEarnings: 0,
      pendingCompletionEarnings: 0,
      repeatClientRate: 0,
      avgAudienceSize: 0,
      peakAudienceRecorded: 0,
      artistBookings: [],
      completedList: [],
      reviews: [],
    };
  }

  const artistBookings = (db.bookings || []).filter((b) => b.artistId === artist.id);
  const reviews = (db.reviews || []).filter((r) => r.artistId === artist.id && r.isPublished);
  const messages = db.messages || [];

  const completedList = artistBookings.filter((b) => b.status === 'completed');
  const confirmedList = artistBookings.filter((b) => b.status === 'confirmed');
  const quotedList = artistBookings.filter((b) => b.status === 'quoted');
  const requestedList = artistBookings.filter((b) => b.status === 'requested');
  const cancelledList = artistBookings.filter((b) => ['cancelled', 'declined'].includes(b.status));

  const totalBookings = artistBookings.length;
  const completedBookings = completedList.length;
  const confirmedBookings = confirmedList.length;
  const quotedBookings = quotedList.length;
  const requestedBookings = requestedList.length;
  const cancelledBookings = cancelledList.length;
  const activeBookings = quotedBookings + confirmedBookings;

  const reviewCount = reviews.length;
  const rating =
    reviewCount > 0
      ? Number((reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviewCount).toFixed(1))
      : 0;

  let responseRate = 0;
  if (totalBookings > 0) {
    const responded = artistBookings.filter(
      (b) =>
        b.status !== 'requested' ||
        messages.some((m) => m.bookingId === b.id && m.senderId === artist.userId)
    ).length;
    responseRate = Math.round((responded / totalBookings) * 100);
  }

  const profileScore = computeArtistProfileScore(artist);

  const successfulList = [...confirmedList, ...completedList];
  const gmv = successfulList.reduce((sum, b) => sum + getBookingFinancials(b).contractValue, 0);
  const totalEarnings = completedList.reduce((sum, b) => sum + getBookingFinancials(b).artistEarnings, 0);
  const settledEarnings = completedList
    .filter((b) => b.paymentStatus === 'fully_paid' || b.paidAmount >= getBookingFinancials(b).contractValue)
    .reduce((sum, b) => sum + getBookingFinancials(b).artistEarnings, 0);
  const upcomingConfirmedEarnings = confirmedList.reduce(
    (sum, b) => sum + getBookingFinancials(b).artistEarnings,
    0
  );
  const pendingCompletionEarnings = Math.max(0, totalEarnings - settledEarnings);

  const customerBookCounts = {};
  artistBookings.forEach((b) => {
    if (b.customerId) {
      customerBookCounts[b.customerId] = (customerBookCounts[b.customerId] || 0) + 1;
    }
  });
  const uniqueCustomers = Object.keys(customerBookCounts).length;
  const repeatCustomers = Object.values(customerBookCounts).filter((c) => c >= 2).length;
  const repeatClientRate = uniqueCustomers > 0 ? Math.round((repeatCustomers / uniqueCustomers) * 100) : 0;

  const audiencePool = (completedList.length > 0 ? completedList : successfulList)
    .map((b) => Number(b.audienceSize) || 0)
    .filter((n) => n > 0);
  const avgAudienceSize =
    audiencePool.length > 0
      ? Math.round(audiencePool.reduce((s, n) => s + n, 0) / audiencePool.length)
      : 0;
  const peakAudienceRecorded = audiencePool.length > 0 ? Math.max(...audiencePool) : 0;

  return {
    totalBookings,
    completedBookings,
    confirmedBookings,
    quotedBookings,
    requestedBookings,
    cancelledBookings,
    activeBookings,
    reviewCount,
    rating,
    responseRate,
    profileScore,
    gmv,
    totalEarnings,
    settledEarnings,
    upcomingConfirmedEarnings,
    pendingCompletionEarnings,
    repeatClientRate,
    avgAudienceSize,
    peakAudienceRecorded,
    artistBookings,
    completedList,
    reviews,
  };
}

/**
 * Unified 0-100 AI Talent Score formula shared across Artist Cards, Profiles,
 * Leaderboard, and AI Ecosystem Rating pages.
 */
export function computeTalentScore(artist, stats = null) {
  const s = stats || computeArtistLiveStats(artist);
  const isVerified = Boolean(
    artist?.verified ||
      artist?.aadhaarVerified ||
      artist?.verificationStatus === 'verified' ||
      artist?.verificationStatus === 'celebrity_verified'
  );

  const profilePts = Math.round((s.profileScore / 100) * 20);
  const ratingPts = s.reviewCount > 0 ? Math.round((s.rating / 5) * 30) : 0;
  const completionPts =
    s.totalBookings > 0 ? Math.round((s.completedBookings / s.totalBookings) * 25) : 0;
  const responsePts = s.totalBookings > 0 ? Math.round((s.responseRate / 100) * 15) : 0;
  const verificationPts = isVerified ? 10 : 0;

  const factors = [
    {
      name: 'Profile Completeness',
      score: profilePts,
      max: 20,
      note: `${s.profileScore}% profile completed`,
    },
    {
      name: 'Customer Ratings',
      score: s.reviewCount > 0 ? ratingPts : null,
      max: 30,
      note:
        s.reviewCount > 0
          ? `${s.rating.toFixed(1)}/5 from ${s.reviewCount} verified review${s.reviewCount === 1 ? '' : 's'}`
          : 'No verified reviews yet',
    },
    {
      name: 'Booking Completion Rate',
      score: s.totalBookings > 0 ? completionPts : null,
      max: 25,
      note:
        s.totalBookings > 0
          ? `${s.completedBookings}/${s.totalBookings} bookings completed (${Math.round(
              (s.completedBookings / s.totalBookings) * 100
            )}%)`
          : 'No bookings recorded yet',
    },
    {
      name: 'Response Rate',
      score: s.totalBookings > 0 ? responsePts : null,
      max: 15,
      note:
        s.totalBookings > 0 ? `${s.responseRate}% request response rate` : 'No requests received yet',
    },
    {
      name: 'Verified Profile',
      score: verificationPts,
      max: 10,
      note: isVerified ? 'Identity verified by GoArts AI' : 'Verification pending',
    },
  ];

  // Normalize accurately across evaluated criteria so unevaluated metrics (—) don't artificially tank the score
  const evaluated = factors.filter((f) => f.score !== null);
  const earnedEvaluated = evaluated.reduce((sum, f) => sum + f.score, 0);
  const maxEvaluated = evaluated.reduce((sum, f) => sum + f.max, 0);
  const talentScore = maxEvaluated > 0 ? Math.min(100, Math.round((earnedEvaluated / maxEvaluated) * 100)) : 0;
  const isProvisional = maxEvaluated < 100;

  const label = isProvisional
    ? `${talentScore >= 85 ? 'Strong Start' : talentScore >= 60 ? 'Provisional' : 'Building'} (${evaluated.length}/5 criteria)`
    : talentScore >= 85
    ? 'Exceptional'
    : talentScore >= 70
    ? 'Excellent'
    : talentScore >= 50
    ? 'Good'
    : 'Building';

  return {
    talentScore,
    label,
    isProvisional,
    evaluatedMax: maxEvaluated,
    factors,
    profilePts,
    ratingPts,
    completionPts,
    responsePts,
    verificationPts,
  };
}

/**
 * Compute genuine platform-wide public totals for Homepage / Discovery filters.
 */
export function computePlatformPublicStats() {
  const approvedArtists = (db.artists || []).filter((a) => a.status === 'approved');
  const allBookings = db.bookings || [];
  const publishedReviews = (db.reviews || []).filter((r) => r.isPublished);
  const completedBookings = allBookings.filter((b) => b.status === 'completed').length;

  const avgRating =
    publishedReviews.length > 0
      ? Number(
          (
            publishedReviews.reduce((s, r) => s + Number(r.rating || 0), 0) /
            publishedReviews.length
          ).toFixed(1)
        )
      : 0;

  const cities = new Set();
  approvedArtists.forEach((a) => {
    if (a.city && String(a.city).trim()) cities.add(String(a.city).trim().toLowerCase());
  });
  allBookings.forEach((b) => {
    const c = b.eventLocation?.city;
    if (c && String(c).trim()) cities.add(String(c).trim().toLowerCase());
  });

  const categoryCounts = {};
  approvedArtists.forEach((a) => {
    if (a.category) {
      categoryCounts[a.category] = (categoryCounts[a.category] || 0) + 1;
    }
  });

  return {
    totalArtists: approvedArtists.length,
    totalBookings: allBookings.length,
    completedBookings,
    totalReviews: publishedReviews.length,
    avgRating,
    activeCities: cities.size,
    categoryCounts,
  };
}

/**
 * Compute authoritative live breakdown across all 4 GoArts Revenue Streams:
 * 1. Booking Commission (10% - 20% per confirmed/completed booking)
 * 2. Artist & Member Premium Plans (Basic ₹999, Pro ₹2,999, Elite ₹9,999)
 * 3. Advertising Revenue (Music Brands, Audio Equipment Companies, Event Companies, Fashion Brands)
 * 4. Sponsorship Revenue (Corporate-sponsored festivals and concerts)
 */
export function computeEcosystemRevenueSummary({ cutoffDate = null } = {}) {
  const allBookings = db.bookings || [];
  const bookingsInWindow = cutoffDate
    ? allBookings.filter((b) => new Date(b.createdAt) >= cutoffDate)
    : allBookings;

  const successfulBookings = bookingsInWindow.filter((b) => ['confirmed', 'completed'].includes(b.status));
  const bookingCommissionRevenue = successfulBookings.reduce(
    (sum, b) => sum + getBookingFinancials(b).commission,
    0
  );

  const commissionByTier = {
    elite: { label: 'Elite (10%)', count: 0, commission: 0 },
    pro: { label: 'Pro (12%)', count: 0, commission: 0 },
    basic: { label: 'Basic (15%)', count: 0, commission: 0 },
    free: { label: 'Free (20%)', count: 0, commission: 0 },
  };
  successfulBookings.forEach((b) => {
    const fin = getBookingFinancials(b);
    const rate = b.commissionRate ?? (fin.contractValue > 0 ? fin.commission / fin.contractValue : 0.15);
    let key = 'basic';
    if (rate <= 0.105) key = 'elite';
    else if (rate <= 0.125) key = 'pro';
    else if (rate >= 0.19) key = 'free';
    commissionByTier[key].count += 1;
    commissionByTier[key].commission += fin.commission;
  });

  const nowTs = Date.now();
  const activeMemberships = (db.memberships || []).filter((m) => {
    if (m.status !== 'active') return false;
    if (m.expiresAt && new Date(m.expiresAt).getTime() < nowTs) return false;
    if (cutoffDate && new Date(m.activatedAt || m.createdAt) < cutoffDate) return false;
    return true;
  });
  const subscriptionRevenue = activeMemberships.reduce((sum, m) => sum + (Number(m.amount) || 0), 0);

  const activeAds = (db.adCampaigns || []).filter((a) => {
    if (a.status !== 'active') return false;
    if (cutoffDate && new Date(a.activatedAt || a.createdAt) < cutoffDate) return false;
    return true;
  });
  const advertisingRevenue = activeAds.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

  const adRevenueByCategory = {
    'Music Brands': 0,
    'Audio Equipment Companies': 0,
    'Event Companies': 0,
    'Fashion Brands': 0,
  };
  activeAds.forEach((a) => {
    if (adRevenueByCategory[a.brandCategory] !== undefined) {
      adRevenueByCategory[a.brandCategory] += Number(a.amount) || 0;
    }
  });

  const activeSponsorships = (db.sponsorships || []).filter((s) => {
    if (s.status !== 'active') return false;
    if (cutoffDate && new Date(s.activatedAt || s.createdAt) < cutoffDate) return false;
    return true;
  });
  const sponsorshipRevenue = activeSponsorships.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);

  const totalEcosystemRevenue =
    bookingCommissionRevenue + subscriptionRevenue + advertisingRevenue + sponsorshipRevenue;

  return {
    bookingCommissionRevenue,
    subscriptionRevenue,
    advertisingRevenue,
    sponsorshipRevenue,
    totalEcosystemRevenue,
    activeMembershipsCount: activeMemberships.length,
    activeAdsCount: activeAds.length,
    activeSponsorshipsCount: activeSponsorships.length,
    commissionByTier,
    adRevenueByCategory,
  };
}
