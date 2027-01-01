// GoArts AI - Artist Routes
import { publishedReviews } from '../core/demoPayments.js';
import express from 'express';
import { db, newId, now, findById, updateById, saveItem } from '../db/inMemoryDb.js';
import { findDocInMongo, isMongoConnected } from '../db/mongo.js';
import { authenticate, requireArtist } from '../middleware/auth.js';
import { computeArtistLiveStats, computeArtistProfileScore, computeTalentScore, computePlatformPublicStats } from '../core/platformStats.js';
import { validateArtistStartingPrice } from '../core/pricingRules.js';
import { asyncHandler } from '../core/response.js';
import { isCelebrityName } from '../core/celebrityNames.js';
import { hasIdDocument, isArtistIdVerified, submitVerification, withoutSecrets } from '../core/verification.js';
import { toPublicArtist } from '../core/publicArtist.js';
import { getArtistSubscriptionState } from '../core/subscriptionAccess.js';

const router = express.Router();

const HEADLINE_ESTABLISHED_NAMES = [
  'The Anirudh Band - Rockstar Live Experience',
  'Poorna Dance Troupe - Cinematic & Classical Fusion',
  'Sid Sriram - Soul & Carnatic Live',
  'DSP Live Arena Band - Rockstar Devi Sri Prasad',
];

// ── Helpers ────────────────────────────────────────────────
const enrichArtist = (artist) => {
  const user = db.users.find((u) => u.id === artist.userId);
  const sub = getArtistSubscriptionState(artist);
  const stats = computeArtistLiveStats(artist);
  const talent = computeTalentScore(artist, stats);
  const {
    reviews,
    reviewCount,
    rating: avgRating,
    totalBookings,
    completedBookings,
    cancelledBookings,
    responseRate,
    profileScore,
    totalEarnings,
    settledEarnings,
  } = stats;

  const isNewlyRegistered = completedBookings === 0 && totalBookings === 0 && reviewCount === 0;

  // Prioritize explicit artistTier set by Admin governance. Fallback to baseline default only if unset.
  const tier = artist.artistTier ? artist.artistTier : (HEADLINE_ESTABLISHED_NAMES.includes(artist.displayName) ? 'established' : 'emerging');
  const isEstablished = tier === 'established';

  // Lookup latest verification dossier for this artist/user
  const latestVerif = (db.verifications || []).find((v) => v.artistId === artist.id || v.userId === artist.userId);
  const adminNotes = artist.adminVerificationNotes || latestVerif?.adminNotes || '';

  // Same rule as the booking and payment checks, so the badge never promises more than they allow
  const isVerif = isArtistIdVerified(artist);
  const verifStatus = isVerif
    ? (isEstablished ? 'celebrity_verified' : 'verified')
    : ['rejected', 'needs_info'].includes(artist.verificationStatus)
      ? artist.verificationStatus
      // "Under review" only when something was actually sent
      : latestVerif && ['under_review', 'pending_review'].includes(artist.verificationStatus) ? 'under_review' : 'unverified';

  const liveEngagement =
    completedBookings > 0
      ? Math.min(100, Math.round((avgRating > 0 ? (avgRating / 5) * 70 : 40) + (completedBookings / Math.max(1, totalBookings)) * 30))
      : 0;

  // Authoritative evaluation metrics synced strictly with real bookings, reviews & artist-entered data
  const resolvedEvaluationMetrics = isEstablished
    ? {
        ...(artist.evaluationMetrics || {}),
        identityScore: isVerif ? 100 : 0,
        talentScore: talent.talentScore,
        recognition: artist.evaluationMetrics?.recognition || '',
        officialPresence: artist.evaluationMetrics?.officialPresence || {
          verifiedSocial: isVerif,
          instagram: artist.socialLinks?.instagram || '',
          spotify: artist.socialLinks?.spotify || '',
        },
        performanceScale: artist.evaluationMetrics?.performanceScale || '',
        liveGigsCount: completedBookings,
        reviewScore: avgRating,
      }
    : {
        ...(artist.evaluationMetrics || {}),
        talentScore: talent.talentScore,
        audienceEngagement: liveEngagement,
        repertoireBreadth: artist.evaluationMetrics?.repertoireBreadth || '',
        skillLevel: artist.evaluationMetrics?.skillLevel || '',
        liveGigsCount: completedBookings,
        reviewScore: avgRating,
        portfolioReels: artist.evaluationMetrics?.portfolioReels || [],
      };

  return {
    ...artist,
    rating: avgRating,
    avgRating,
    reviewCount,
    totalBookings,
    completedBookings,
    cancelledBookings,
    responseRate,
    profileScore,
    talentScore: talent.talentScore,
    talentLabel: talent.label,
    totalEarnings,
    settledEarnings,
    artistTier: tier,
    subscriptionTier: sub.planId,
    subscriptionPlanName: sub.planName,
    featured: Boolean(artist.featured || sub.features.featured),
    priorityVisibility: Boolean(sub.features.priority),
    aiTalentBadge: Boolean(sub.features.aiTalentBadge),
    commissionRate: sub.commissionRate,
    monthlyBookingLimit: sub.monthlyBookingLimit,
    serviceType: artist.serviceType || artist.category,
    verificationStatus: verifStatus,
    adminVerificationNotes: adminNotes,
    verificationRecord: latestVerif ? {
      id: latestVerif.id,
      status: latestVerif.status,
      isUpgrade: Boolean(latestVerif.isUpgrade),
      hasDocument: hasIdDocument(latestVerif),
      idProofDocName: latestVerif.idProofDocName || '',
      tierRequested: latestVerif.tierRequested,
      verificationTrack: latestVerif.verificationTrack,
      adminNotes: latestVerif.adminNotes,
      legalName: latestVerif.legalName || user?.name || '',
      idProofType: latestVerif.idProofType || 'Aadhaar (UIDAI)',
      idProofNumber: latestVerif.idProofNumber || '',
      taxOrUtilityProof: latestVerif.taxOrUtilityProof || '',
      managementContact: latestVerif.managementContact || '',
      officialLinks: latestVerif.officialLinks || artist.socialLinks || {},
      pressArticles: latestVerif.pressArticles || [],
      achievements: latestVerif.achievements || '',
      performanceReels: latestVerif.performanceReels || [],
      statementOfAuthenticity: latestVerif.statementOfAuthenticity || '',
      reviewedAt: latestVerif.reviewedAt,
      createdAt: latestVerif.createdAt,
    } : null,
    evaluationMetrics: resolvedEvaluationMetrics,
    celebrityClaim: artist.celebrityClaim || false,
    isNewlyRegistered,
    email: user?.email,
    userAvatar: user?.avatar || '',
    verified: isVerif,
    aadhaarVerified: isVerif,
    reviews,
  };
};

const planRank = (a) => (a.subscriptionTier === 'elite' ? 2 : a.subscriptionTier === 'pro' ? 1 : 0);

// Profiles can be incomplete, and one bad profile must not break the list for everyone.
const lower = (v) => String(v ?? '').toLowerCase();
const asList = (v) => (Array.isArray(v) ? v : []);

const buildFilter = (query) => {
  const { search, category, city, language, eventType, minPrice, maxPrice, minRating, verified, tier } = query;
  return (a) => {
    if (a.status !== 'approved') return false;
    if (tier && tier !== 'all') {
      const aTier = a.artistTier || (HEADLINE_ESTABLISHED_NAMES.includes(a.displayName) ? 'established' : 'emerging');
      if (aTier !== tier) return false;
    }
    if (search) {
      const q = lower(search).trim();
      if (![a.displayName, a.category, a.city, ...asList(a.genres)].some((v) => lower(v).includes(q))) return false;
    }
    if (category && category !== 'All') {
      const catTarget = category.toLowerCase();
      const artistCat = (a.category || '').toLowerCase();
      const artistSvc = (a.serviceType || '').toLowerCase();
      if (artistCat !== catTarget && artistSvc !== catTarget) return false;
    }
    if (city && !lower(a.city).includes(lower(city).trim())) return false;
    if (language) {
      const langs = asList(a.languages).map(lower);
      if (!langs.includes(language.toLowerCase())) return false;
    }
    if (eventType) {
      // New artists have not listed any event types yet, so an empty list does not rule them out.
      const et = asList(a.eventTypes).map(lower);
      const target = eventType.toLowerCase();
      if (et.length > 0 && !et.some((e) => e.includes(target) || target.includes(e))) return false;
    }
    if (minPrice && a.startingPrice < Number(minPrice)) return false;
    if (maxPrice && a.startingPrice > Number(maxPrice)) return false;
    if (minRating && a.rating < Number(minRating)) return false;
    if (verified === 'true' && !isArtistIdVerified(a)) return false;
    return true;
  };
};

// GET /api/artists - List artists (public)
router.get('/', (req, res) => {
  const { sort = 'rating', page = 1, limit = 12, featured } = req.query;
  let artists = db.artists.filter(buildFilter(req.query)).map(enrichArtist);

  if (featured === 'true') {
    artists = artists.filter((a) => a.featured);
  }

  // Sort using priority visibility (Pro/Elite featured boost) + genuine live stats
  if (sort === 'price_asc') artists.sort((a, b) => a.startingPrice - b.startingPrice);
  else if (sort === 'price_desc') artists.sort((a, b) => b.startingPrice - a.startingPrice);
  else if (sort === 'rating') artists.sort((a, b) => planRank(b) - planRank(a) || b.rating - a.rating || b.reviewCount - a.reviewCount || b.talentScore - a.talentScore);
  else if (sort === 'popularity') artists.sort((a, b) => planRank(b) - planRank(a) || b.totalBookings - a.totalBookings || b.completedBookings - a.completedBookings);
  else if (sort === 'newest') artists.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const p = Number(page);
  const l = Math.min(Number(limit), 50);
  const total = artists.length;
  const paginated = artists.slice((p - 1) * l, p * l).map(toPublicArtist);

  const allApproved = db.artists.filter((a) => a.status === 'approved');
  const establishedCount = allApproved.filter((a) => (a.artistTier ? a.artistTier === 'established' : HEADLINE_ESTABLISHED_NAMES.includes(a.displayName))).length;
  const emergingCount = allApproved.length - establishedCount;

  res.json({
    artists: paginated,
    platformStats: computePlatformPublicStats(),
    tierCounts: {
      all: allApproved.length,
      established: establishedCount,
      emerging: emergingCount,
    },
    pagination: { total, page: p, limit: l, pages: Math.ceil(total / l) },
  });
});

// GET /api/artists/leaderboard - Top artists ranking by verified reviews, completed shows & talent score (public)
router.get('/leaderboard', (req, res) => {
  const { category, minPrice, maxPrice, limit = 20 } = req.query;
  let list = db.artists.filter((a) => a.status === 'approved').map(enrichArtist).map(toPublicArtist);

  if (category && category !== 'All') {
    list = list.filter((a) => lower(a.category) === lower(category));
  }
  if (minPrice) list = list.filter((a) => a.startingPrice >= Number(minPrice));
  if (maxPrice) list = list.filter((a) => a.startingPrice <= Number(maxPrice));

  const calcLeaderboardScore = (a) =>
    Math.round((a.rating || 0) * 100 + (a.reviewCount || 0) * 15 + (a.completedBookings || 0) * 10 + (a.talentScore || 0));

  list.sort((a, b) => calcLeaderboardScore(b) - calcLeaderboardScore(a) || b.rating - a.rating);

  const ranked = list.slice(0, Number(limit)).map((artist, idx) => ({
    ...artist,
    rank: idx + 1,
    leaderboardScore: calcLeaderboardScore(artist),
  }));

  res.json({
    category: category || 'All',
    total: ranked.length,
    leaderboard: ranked,
  });
});

// GET /api/artists/categories - Category stats (public)
router.get('/categories', (req, res) => {
  const publicStats = computePlatformPublicStats();
  res.json({ categories: publicStats.categoryCounts, platformStats: publicStats });
});

// GET /api/artists/featured - Featured artists (public)
router.get('/featured', (req, res) => {
  const featured = db.artists
    .filter((a) => a.status === 'approved')
    .map(enrichArtist)
    .filter((a) => a.featured)
    .sort((a, b) => planRank(b) - planRank(a) || b.rating - a.rating || b.reviewCount - a.reviewCount)
    .map(toPublicArtist);
  res.json({ artists: featured });
});

// GET /api/artists/my - Current artist's own profile
router.get('/my', authenticate, requireArtist, async (req, res) => {
  let artist = db.artists.find((a) => a.userId === req.user.id);
  
  if (!artist && isMongoConnected()) {
    artist = await findDocInMongo('artists', { userId: req.user.id });
    if (artist) {
      const idx = db.artists.findIndex((a) => a.id === artist.id);
      if (idx === -1) db.artists.push(artist);
      else db.artists[idx] = artist;
    }
  }

  // If still not found and user has artist role, create a clean artist profile with zero synthetic defaults
  if (!artist && req.user.role === 'artist') {
    const alreadyExists = db.artists.find((a) => a.userId === req.user.id);
    if (!alreadyExists) {
      artist = {
        id: newId(),
        userId: req.user.id,
        displayName: req.user.name || 'Artist',
        bio: '',
        category: 'Singer',
        serviceType: 'Solo Singer',
        artistTier: 'emerging',
        verificationStatus: req.user.aadhaarVerified ? 'verified' : 'unverified',
        genres: [],
        languages: [],
        city: req.user.city || 'Hyderabad',
        startingPrice: 15000,
        rating: 0,
        reviewCount: 0,
        image: req.user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(req.user.name || 'Artist')}&background=4285F4&color=fff&size=500&bold=true`,
        images: [],
        verified: !!req.user.aadhaarVerified,
        aadhaarVerified: !!req.user.aadhaarVerified,
        featured: false,
        status: 'approved',
        eventTypes: [],
        audienceSize: '',
        experience: 0,
        tags: [],
        profileScore: 0,
        totalBookings: 0,
        completedBookings: 0,
        cancelledBookings: 0,
        responseRate: 0,
        socialLinks: { instagram: '', youtube: '', spotify: '', facebook: '' },
        technicalRequirements: '',
        packages: [],
        audienceAnalytics: null,
        createdAt: now(),
        updatedAt: now(),
        unavailableDates: [],
      };
      await saveItem('artists', artist);
    } else {
      artist = alreadyExists;
    }
  }

  if (!artist) {
    return res.status(404).json({ error: 'Artist profile not found.' });
  }

  res.json({ artist: enrichArtist(artist) });
});

// POST /api/artists/verify-request - Submit artist verification / established tier credentials
router.post('/verify-request', authenticate, requireArtist, asyncHandler(async (req, res) => {
  const { idProofType, idProofNumber, idProofDoc, idProofDocName, ...details } = req.body;
  const record = await submitVerification(req.user, {
    ...details, idType: idProofType, idNumber: idProofNumber, idDocument: idProofDoc, idDocumentName: idProofDocName,
  });
  res.status(201).json({
    message: 'Your application was sent. An admin will review it shortly.',
    artist: enrichArtist(db.artists.find((a) => a.userId === req.user.id)),
    verification: withoutSecrets(record),
  });
}));

// GET /api/artists/:id - Single artist (public - PII sanitized)
router.get('/:id', (req, res) => {
  const artist = db.artists.find((a) => a.id === req.params.id && a.status === 'approved');
  if (!artist) return res.status(404).json({ error: 'Artist not found.' });
  // Increment views (ephemeral in-memory count)
  artist.profileViews = (artist.profileViews || 0) + 1;
  res.json({ artist: toPublicArtist(enrichArtist(artist)) });
});

// PUT /api/artists/my/audience-analytics - Artist manually updates their genuine Audience Analytics & Popular Songs
router.put('/my/audience-analytics', authenticate, requireArtist, async (req, res) => {
  const artist = db.artists.find((a) => a.userId === req.user.id);
  if (!artist) return res.status(404).json({ error: 'Artist profile not found.' });

  const {
    popularSongs = [],
    avgAudienceSize = 0,
    peakAudienceSize = 0,
    engagementRate = 0,
    repeatClientRate = 0,
    crowdSentimentNote = '',
    highlights = [],
    encoreNotes = '',
    topEventTypes = [],
    topCities = [],
  } = req.body;

  const cleanSongs = Array.isArray(popularSongs)
    ? popularSongs
        .map((s) => {
          if (typeof s === 'string') {
            const t = s.trim();
            return t ? { title: t, requests: 'Live Setlist Hit', reaction: 'Audience Favorite' } : null;
          }
          if (s && String(s.title || '').trim()) {
            return {
              title: String(s.title).trim(),
              requests: String(s.requests || '').trim() || 'Live Setlist Hit',
              reaction: String(s.reaction || '').trim() || 'Audience Favorite',
            };
          }
          return null;
        })
        .filter(Boolean)
    : [];

  const cleanHighlights = Array.isArray(highlights)
    ? highlights.map((h) => String(h || '').trim()).filter(Boolean)
    : [];

  artist.audienceAnalytics = {
    popularSongs: cleanSongs,
    avgAudienceSize: Math.max(0, Number(avgAudienceSize) || 0),
    peakAudienceSize: Math.max(0, Number(peakAudienceSize) || 0),
    engagementRate: Math.min(100, Math.max(0, Number(engagementRate) || 0)),
    repeatClientRate: Math.min(100, Math.max(0, Number(repeatClientRate) || 0)),
    crowdSentimentNote: String(crowdSentimentNote || '').trim(),
    highlights: cleanHighlights,
    encoreNotes: String(encoreNotes || '').trim(),
    topEventTypes: Array.isArray(topEventTypes)
      ? topEventTypes.filter((e) => e && e.type).map((e) => ({ type: String(e.type).trim(), count: Math.max(1, Number(e.count) || 1) }))
      : [],
    topCities: Array.isArray(topCities)
      ? topCities.filter((c) => c && c.city).map((c) => ({ city: String(c.city).trim(), count: Math.max(1, Number(c.count) || 1) }))
      : [],
    updatedAt: now(),
  };

  artist.updatedAt = now();
  await saveItem('artists', artist);

  if (!db.aiExecutions) db.aiExecutions = [];
  db.aiExecutions.push({
    id: newId(),
    userId: req.user.id,
    userName: req.user.name,
    userRole: 'artist',
    roleScope: 'artist',
    planUsed: req.user.subscriptionTier || 'free',
    module: 'audience-analytics',
    action: 'Artist Audience Analytics Self-Update',
    targetSummary: `${artist.displayName} · ${cleanSongs.length} popular songs · Avg ${artist.audienceAnalytics.avgAudienceSize}`,
    createdAt: now(),
  });

  res.json({
    success: true,
    audienceAnalytics: artist.audienceAnalytics,
    artist: enrichArtist(artist),
    message: 'Audience analytics updated and published for customers!',
  });
});

// PUT /api/artists/my - Update own profile
router.put('/my', authenticate, requireArtist, async (req, res) => {
  let artist = db.artists.find((a) => a.userId === req.user.id);
  if (!artist && isMongoConnected()) {
    artist = await findDocInMongo('artists', { userId: req.user.id });
    if (artist) {
      const idx = db.artists.findIndex((a) => a.id === artist.id);
      if (idx === -1) db.artists.push(artist);
      else db.artists[idx] = artist;
    }
  }

  if (!artist) {
    artist = {
      id: newId(),
      userId: req.user.id,
      displayName: req.user.name || 'Verified Artist',
      bio: '',
      category: 'Singer',
      genres: ['Live Music'],
      languages: ['Telugu', 'Hindi', 'English'],
      city: req.user.city || 'Hyderabad',
      startingPrice: 35000,
      rating: 0,
      reviewCount: 0,
      image: '',
      images: [],
      verified: !!req.user.aadhaarVerified,
      aadhaarVerified: !!req.user.aadhaarVerified,
      status: 'approved',
      createdAt: now(),
      updatedAt: now(),
      unavailableDates: [],
    };
  }

  const allowedFields = ['displayName', 'bio', 'category', 'serviceType', 'genres', 'languages', 'city',
    'startingPrice', 'image', 'images', 'eventTypes', 'audienceSize', 'experience',
    'tags', 'socialLinks', 'technicalRequirements', 'packages', 'unavailableDates'];

  // A checked profile must not turn into someone else's by changing its stage name
  const newName = String(req.body.displayName ?? '').trim();
  if (newName && newName.toLowerCase() !== String(artist.displayName || '').trim().toLowerCase()) {
    if (db.artists.some((a) => a.id !== artist.id && String(a.displayName || '').trim().toLowerCase() === newName.toLowerCase())) {
      return res.status(409).json({ error: `Another artist already uses the name "${newName}".` });
    }
    if (isCelebrityName(newName)) {
      return res.status(400).json({ error: `"${newName}" matches a known artist. Please contact support so an admin can check it.` });
    }
  }

  const nextCategory = req.body.category !== undefined ? req.body.category : artist.category;
  const nextServiceType = req.body.serviceType !== undefined ? req.body.serviceType : artist.serviceType;
  const nextPrice = req.body.startingPrice !== undefined ? req.body.startingPrice : artist.startingPrice;

  if (req.body.startingPrice !== undefined || req.body.category !== undefined || req.body.serviceType !== undefined) {
    const priceCheck = validateArtistStartingPrice({
      serviceType: nextServiceType,
      category: nextCategory,
      artistTier: artist.artistTier || 'emerging',
      startingPrice: nextPrice,
    });
    if (!priceCheck.valid) {
      return res.status(400).json({ error: priceCheck.error });
    }
    artist.startingPrice = priceCheck.price;
    artist.price = priceCheck.price;
    if (!req.body.serviceType && priceCheck.rule?.serviceType) {
      artist.serviceType = priceCheck.rule.serviceType;
    }
  }

  allowedFields.forEach((f) => {
    if (f !== 'startingPrice' && req.body[f] !== undefined) artist[f] = req.body[f];
  });

  artist.profileScore = computeArtistProfileScore(artist);
  artist.updatedAt = now();

  await saveItem('artists', artist);

  res.json({ artist: enrichArtist(artist) });
});

// POST /api/artists/my/availability - Update availability
router.post('/my/availability', authenticate, requireArtist, async (req, res) => {
  let artist = db.artists.find((a) => a.userId === req.user.id);
  if (!artist && isMongoConnected()) {
    artist = await findDocInMongo('artists', { userId: req.user.id });
    if (artist) {
      const idx = db.artists.findIndex((a) => a.id === artist.id);
      if (idx === -1) db.artists.push(artist);
      else db.artists[idx] = artist;
    }
  }

  if (!artist) {
    return res.status(404).json({ error: 'Artist profile not found.' });
  }

  const { unavailableDates } = req.body;
  if (!Array.isArray(unavailableDates)) {
    return res.status(400).json({ error: 'unavailableDates must be an array of date strings.' });
  }
  artist.unavailableDates = unavailableDates;
  artist.updatedAt = now();
  await saveItem('artists', artist);
  res.json({ unavailableDates: artist.unavailableDates });
});

// GET /api/artists/:id/reviews - Artist reviews (public)
router.get('/:id/reviews', (req, res) => {
  const reviews = publishedReviews().filter((r) => r.artistId === req.params.id);
  const enriched = reviews.map((r) => {
    const customer = db.users.find((u) => u.id === r.customerId);
    return { 
      ...r, 
      customerName: r.customerName || customer?.name || 'Verified Customer',
      customerAadhaarVerified: r.customerAadhaarVerified ?? (customer?.aadhaarVerified || false),
    };
  });
  res.json({ reviews: enriched });
});

// POST /api/artists/:id/reviews - Submit review directly for an artist (Requires verified completed booking)
router.post('/:id/reviews', authenticate, async (req, res) => {
  const artist = db.artists.find((a) => a.id === req.params.id);
  if (!artist) return res.status(404).json({ error: 'Artist not found.' });

  // Genuine Review Policy: verify that the user has booked and completed an event with this artist
  const userBookings = db.bookings.filter(
    (b) => b.artistId === artist.id && b.customerId === req.user.id && b.status === 'completed'
  );

  if (userBookings.length === 0 && req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Authentic Review Policy: You can only review an artist after you have completed a verified event booking with them.'
    });
  }

  // Find a completed booking without an existing review
  const eligibleBooking = userBookings.find((b) => !db.reviews.some((r) => r.bookingId === b.id));
  if (!eligibleBooking && req.user.role !== 'admin') {
    return res.status(409).json({
      error: 'You have already submitted a review for your completed booking(s) with this artist.',
    });
  }

  const { rating, comment, eventType } = req.body;
  const numRating = Number(rating);
  if (!numRating || isNaN(numRating) || numRating < 1 || numRating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
  }
  const cleanComment = String(comment || '').trim();
  if (!cleanComment) {
    return res.status(400).json({ error: 'Please write a short review comment about your experience.' });
  }

  const review = {
    id: newId(),
    bookingId: eligibleBooking ? eligibleBooking.id : null,
    customerId: req.user.id,
    customerName: req.user.name,
    customerAadhaarVerified: req.user.aadhaarVerified || false,
    artistId: artist.id,
    rating: numRating,
    comment: cleanComment,
    eventType: eventType || eligibleBooking?.eventType || 'Live Performance',
    isPublished: true,
    createdAt: now(),
    updatedAt: now(),
  };

  if (eligibleBooking) {
    eligibleBooking.hasReview = true;
    await updateById('bookings', eligibleBooking.id, eligibleBooking);
  }

  await saveItem('reviews', review);

  // Recalculate artist rating & review count
  const artistReviews = db.reviews.filter((r) => r.artistId === artist.id && r.isPublished);
  artist.rating = +(artistReviews.reduce((s, r) => s + r.rating, 0) / artistReviews.length).toFixed(1);
  artist.reviewCount = artistReviews.length;
  await updateById('artists', artist.id, { rating: artist.rating, reviewCount: artist.reviewCount });

  res.status(201).json({ 
    review, 
    artistRating: artist.rating, 
    reviewCount: artist.reviewCount 
  });
});

export default router;
