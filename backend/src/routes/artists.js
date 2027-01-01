// GoArts AI - Artist Routes
import express from 'express';
import crypto from 'crypto';
import { db, newId, now, findById, updateById, saveItem } from '../db/inMemoryDb.js';
import { findDocInMongo, isMongoConnected } from '../db/mongo.js';
import { authenticate, requireArtist } from '../middleware/auth.js';
import { computeArtistLiveStats, computeArtistProfileScore, computeTalentScore, computePlatformPublicStats } from '../core/platformStats.js';
import { validateArtistStartingPrice } from '../core/pricingRules.js';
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

  // Determine authoritative verification status
  let verifStatus = artist.verificationStatus || latestVerif?.status || 'unverified';
  let isVerif = Boolean(artist.verified || artist.aadhaarVerified || user?.aadhaarVerified);

  if (verifStatus === 'rejected' || latestVerif?.status === 'rejected') {
    verifStatus = 'rejected';
    isVerif = false;
  } else if (verifStatus === 'needs_info' || latestVerif?.status === 'needs_info') {
    verifStatus = 'needs_info';
  } else if (verifStatus === 'under_review' || verifStatus === 'pending_review' || latestVerif?.status === 'under_review' || latestVerif?.status === 'pending_review') {
    verifStatus = 'under_review';
  } else if (tier === 'established' && (verifStatus === 'celebrity_verified' || isVerif)) {
    verifStatus = 'celebrity_verified';
    isVerif = true;
  } else if (verifStatus === 'verified' || isVerif) {
    verifStatus = 'verified';
    isVerif = true;
  } else {
    verifStatus = 'unverified';
  }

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

// Strip confidential PII & KYC document proofs from public / customer-facing responses
const sanitizePublicArtist = (enriched) => {
  if (!enriched) return enriched;
  const {
    email,
    aadhaarData,
    adminVerificationNotes,
    verificationRecord,
    ...publicFields
  } = enriched;
  return publicFields;
};

const buildFilter = (query) => {
  const { search, category, city, language, eventType, minPrice, maxPrice, minRating, verified, tier } = query;
  return (a) => {
    if (a.status !== 'approved') return false;
    if (tier && tier !== 'all') {
      const aTier = a.artistTier || (HEADLINE_ESTABLISHED_NAMES.includes(a.displayName) ? 'established' : 'emerging');
      if (aTier !== tier) return false;
    }
    if (search) {
      const q = search.toLowerCase();
      if (!a.displayName.toLowerCase().includes(q) &&
          !a.category.toLowerCase().includes(q) &&
          !(a.genres || []).some((g) => g.toLowerCase().includes(q)) &&
          !a.city.toLowerCase().includes(q)) return false;
    }
    if (category && category !== 'All') {
      const catTarget = category.toLowerCase();
      const artistCat = (a.category || '').toLowerCase();
      const artistSvc = (a.serviceType || '').toLowerCase();
      if (artistCat !== catTarget && artistSvc !== catTarget) return false;
    }
    if (city && !a.city.toLowerCase().includes(city.toLowerCase())) return false;
    if (language) {
      const langs = (a.languages || []).map((l) => l.toLowerCase());
      if (!langs.includes(language.toLowerCase())) return false;
    }
    if (eventType) {
      const et = (a.eventTypes || []).map((e) => e.toLowerCase());
      const target = eventType.toLowerCase();
      if (!et.some((e) => e.includes(target) || target.includes(e))) return false;
    }
    if (minPrice && a.startingPrice < Number(minPrice)) return false;
    if (maxPrice && a.startingPrice > Number(maxPrice)) return false;
    if (minRating && a.rating < Number(minRating)) return false;
    if (verified === 'true' && !a.verified && !a.aadhaarVerified) return false;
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
  const tierPriority = (a) => (a.subscriptionTier === 'elite' ? 2 : a.subscriptionTier === 'pro' ? 1 : 0);
  if (sort === 'price_asc') artists.sort((a, b) => a.startingPrice - b.startingPrice);
  else if (sort === 'price_desc') artists.sort((a, b) => b.startingPrice - a.startingPrice);
  else if (sort === 'rating') artists.sort((a, b) => tierPriority(b) - tierPriority(a) || b.rating - a.rating || b.reviewCount - a.reviewCount || b.talentScore - a.talentScore);
  else if (sort === 'popularity') artists.sort((a, b) => tierPriority(b) - tierPriority(a) || b.totalBookings - a.totalBookings || b.completedBookings - a.completedBookings);
  else if (sort === 'newest') artists.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const p = Number(page);
  const l = Math.min(Number(limit), 50);
  const total = artists.length;
  const paginated = artists.slice((p - 1) * l, p * l).map(sanitizePublicArtist);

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
  let list = db.artists.filter((a) => a.status === 'approved').map(enrichArtist).map(sanitizePublicArtist);

  if (category && category !== 'All') {
    list = list.filter((a) => a.category.toLowerCase() === category.toLowerCase());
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
    .map(sanitizePublicArtist);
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
router.post('/verify-request', authenticate, requireArtist, async (req, res) => {
  const {
    verificationTrack = 'regular', // 'regular' (Standard KYC) or 'popular_celebrity' (Instagram-style Authenticity)
    tierRequested = 'emerging',
    officialLinks = {},
    pressArticles = [],
    taxOrUtilityProof = '',
    achievements = '',
    portfolioDocs = [],
    performanceReels = [],
    idProofType = 'Aadhaar (UIDAI)',
    idProofNumber = '',
    idProofDoc = '',
    idProofDocName = '',
    legalName = '',
    managementContact = '',
    statementOfAuthenticity = '',
  } = req.body;

  let artist = db.artists.find((a) => a.userId === req.user.id);
  if (!artist && isMongoConnected()) {
    artist = await findDocInMongo('artists', { userId: req.user.id });
  }
  if (!artist) {
    return res.status(404).json({ error: 'Artist profile not found.' });
  }

  // ── Document & Identity Security Validation ────────────────
  const cleanId = String(idProofNumber || '').replace(/[\s-]/g, '').toUpperCase();
  const typeLower = String(idProofType || '').toLowerCase();
  let idFormatValid = false;
  let maskedIdNumber = cleanId;

  if (!cleanId) {
    return res.status(400).json({ error: 'Government ID document number is required for identity verification.' });
  }

  if (typeLower.includes('aadhaar')) {
    if (!/^\d{12}$/.test(cleanId) || /^(\d)\1{11}$/.test(cleanId) || cleanId === '123456789012') {
      return res.status(400).json({ error: 'Security Check Failed: Please enter a valid 12-digit UIDAI Aadhaar number.' });
    }
    idFormatValid = true;
    maskedIdNumber = `XXXX-XXXX-${cleanId.slice(-4)}`;
  } else if (typeLower.includes('pan')) {
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanId)) {
      return res.status(400).json({ error: 'Security Check Failed: Invalid PAN Card format (expected e.g. ABCDE1234F).' });
    }
    idFormatValid = true;
    maskedIdNumber = `${cleanId.slice(0, 2)}XXX${cleanId.slice(5, 9)}${cleanId.slice(-1)}`;
  } else if (typeLower.includes('passport') || typeLower.includes('voter')) {
    if (!/^[A-Z0-9]{7,12}$/.test(cleanId)) {
      return res.status(400).json({ error: `Security Check Failed: Please enter a valid ${idProofType} number.` });
    }
    idFormatValid = true;
    maskedIdNumber = `***${cleanId.slice(-4)}`;
  } else {
    if (cleanId.length < 6) {
      return res.status(400).json({ error: 'Please enter a valid official ID number (minimum 6 characters).' });
    }
    idFormatValid = true;
    maskedIdNumber = `***${cleanId.slice(-4)}`;
  }

  const idProofHash = crypto.createHash('sha256').update(cleanId).digest('hex');

  // Anti-Spoofing Check 1: Duplicate Government ID across other artist accounts
  const duplicateArtistId = (db.verifications || []).find(
    (v) =>
      v.userId !== req.user.id &&
      v.role !== 'customer' &&
      ((v.idProofHash && v.idProofHash === idProofHash) || (v.aadhaarHash && v.aadhaarHash === idProofHash))
  ) || (db.users || []).find(
    (u) => u.id !== req.user.id && u.role === 'artist' && u.aadhaarHash === idProofHash
  );

  if (duplicateArtistId) {
    return res.status(409).json({
      error: 'Security Alert: This Government ID number is already linked to another artist profile. Multi-account impersonation is blocked.',
    });
  }

  // Validate Uploaded Identity Document if provided (and compute SHA-256 fingerprint)
  const trimmedDoc = String(idProofDoc || '').trim();
  if (!trimmedDoc) {
    return res.status(400).json({
      error: 'Identity Security Requirement: Please upload a clear scan/photo or PDF of your Government ID document.',
    });
  }

  const isValidDocFormat =
    trimmedDoc.startsWith('data:image/') ||
    trimmedDoc.startsWith('data:application/pdf') ||
    /^https?:\/\//i.test(trimmedDoc);
  if (!isValidDocFormat) {
    return res.status(400).json({
      error: 'Invalid Government ID document format. Please upload an image (PNG/JPG/WEBP) or PDF.',
    });
  }

  const idProofDocHash = crypto.createHash('sha256').update(trimmedDoc).digest('hex');

  // Anti-Spoofing Check 2: Exact duplicate document file reused across multiple artist accounts
  const duplicateDocUpload = (db.verifications || []).find(
    (v) => v.userId !== req.user.id && v.role !== 'customer' && v.idProofDocHash && v.idProofDocHash === idProofDocHash
  );
  if (duplicateDocUpload) {
    return res.status(409).json({
      error: 'Security Alert: This exact ID document scan was already uploaded by another artist account and has been blocked.',
    });
  }

  // Established / Celebrity Evidence Gate
  const hasSocialOrPortfolio =
    Boolean(officialLinks?.instagram || officialLinks?.youtube || officialLinks?.spotify || officialLinks?.website) ||
    (Array.isArray(pressArticles) && pressArticles.length > 0) ||
    (Array.isArray(performanceReels) && performanceReels.length > 0);
  if ((tierRequested === 'established' || verificationTrack === 'popular_celebrity') && !hasSocialOrPortfolio) {
    return res.status(400).json({
      error: 'Celebrity Authenticity requires at least one verifiable social link, press article, or live performance reel.',
    });
  }

  const legalTrimmed = String(legalName || req.user.name || '').trim();
  const stageTokens = String(artist.displayName || '').toLowerCase().split(/\s+/).filter(Boolean);
  const legalLower = legalTrimmed.toLowerCase();
  const nameMatchesStage = stageTokens.some((tok) => tok.length >= 3 && legalLower.includes(tok));

  const securityChecks = {
    idFormatValid,
    uniqueIdHash: true,
    uniqueDocumentHash: true,
    documentUploaded: true,
    nameMatchesStage,
    checkedAt: now(),
    suspiciousFlags: nameMatchesStage ? [] : ['Stage name differs from legal ID name (requires manual admin review)'],
  };

  // Check if there is an existing verification application
  let verifRecord = (db.verifications || []).find((v) => v.artistId === artist.id || v.userId === req.user.id);

  if (verifRecord) {
    // Update existing record
    verifRecord.verificationTrack = verificationTrack;
    verifRecord.tierRequested = tierRequested;
    verifRecord.officialLinks = { ...(verifRecord.officialLinks || {}), ...officialLinks };
    verifRecord.pressArticles = pressArticles.length > 0 ? pressArticles : (verifRecord.pressArticles || []);
    verifRecord.taxOrUtilityProof = taxOrUtilityProof || verifRecord.taxOrUtilityProof || '';
    verifRecord.achievements = achievements || verifRecord.achievements || '';
    verifRecord.portfolioDocs = portfolioDocs.length > 0 ? portfolioDocs : (verifRecord.portfolioDocs || []);
    verifRecord.performanceReels = performanceReels.length > 0 ? performanceReels : (verifRecord.performanceReels || []);
    verifRecord.idProofType = idProofType || verifRecord.idProofType;
    verifRecord.idProofNumber = maskedIdNumber;
    verifRecord.idProofHash = idProofHash;
    verifRecord.aadhaarHash = typeLower.includes('aadhaar') ? idProofHash : verifRecord.aadhaarHash;
    verifRecord.idProofDoc = trimmedDoc;
    verifRecord.idProofDocName = idProofDocName || verifRecord.idProofDocName || 'govt-id-document';
    verifRecord.idProofDocHash = idProofDocHash;
    verifRecord.securityChecks = securityChecks;
    verifRecord.legalName = legalTrimmed;
    verifRecord.managementContact = managementContact || verifRecord.managementContact || '';
    verifRecord.statementOfAuthenticity = statementOfAuthenticity || verifRecord.statementOfAuthenticity || '';
    verifRecord.status = 'under_review';
    verifRecord.updatedAt = now();
    verifRecord.auditTrail = verifRecord.auditTrail || [];
    verifRecord.auditTrail.push({
      action: 'resubmitted',
      by: artist.displayName,
      notes: 'Artist updated and resubmitted verified identity & document dossier.',
      timestamp: now(),
    });
    await updateById('verifications', verifRecord.id, verifRecord);
  } else {
    // Create fresh record
    verifRecord = {
      id: newId(),
      userId: req.user.id,
      artistId: artist.id,
      artistName: artist.displayName,
      role: 'artist',
      verificationTrack,
      tierRequested,
      officialLinks,
      pressArticles,
      taxOrUtilityProof,
      achievements,
      portfolioDocs,
      performanceReels,
      idProofType,
      idProofNumber: maskedIdNumber,
      idProofHash,
      ...(typeLower.includes('aadhaar') ? { aadhaarHash: idProofHash } : {}),
      idProofDoc: trimmedDoc,
      idProofDocName: idProofDocName || 'govt-id-document',
      idProofDocHash,
      securityChecks,
      legalName: legalTrimmed,
      managementContact,
      statementOfAuthenticity,
      status: 'under_review',
      auditTrail: [
        {
          action: 'submitted',
          by: artist.displayName,
          notes: `Submitted ${verificationTrack === 'popular_celebrity' ? 'Popular Celebrity Authenticity' : 'Regular Talent KYC'} application with uploaded document.`,
          timestamp: now(),
        },
      ],
      createdAt: now(),
      updatedAt: now(),
    };
    await saveItem('verifications', verifRecord);
  }

  // Update artist status to under_review. The requested tier stays on the verification
  // record; artistTier is public, so only an admin decision may change it.
  const updates = {
    verificationStatus: 'under_review',
    celebrityClaim: tierRequested === 'established' || verificationTrack === 'popular_celebrity',
    socialLinks: {
      ...artist.socialLinks,
      ...officialLinks,
    },
    updatedAt: now(),
  };

  await updateById('artists', artist.id, updates);

  // Synchronize Govt ID / Aadhaar hash onto user record so duplicate-ID guards protect across all routes
  const artistUser = db.users.find((u) => u.id === req.user.id);
  if (artistUser) {
    await updateById('users', artistUser.id, {
      aadhaarHash: idProofHash,
      aadhaarStatus: 'under_review',
      aadhaarData: {
        idType: idProofType,
        legalName: legalTrimmed,
        maskedNumber: maskedIdNumber,
        submittedAt: now(),
      },
    });
  }

  // Notify admin
  const admins = db.users.filter((u) => u.role === 'admin');
  for (const admin of admins) {
    await saveItem('notifications', {
      id: newId(),
      userId: admin.id,
      type: 'verification_request',
      message: `Verification Queue Alert: "${artist.displayName}" submitted ${tierRequested === 'established' ? 'Famous & Established Celebrity' : 'Emerging Talent'} verification dossier for manual audit.`,
      isRead: false,
      createdAt: now(),
    });
  }

  res.status(201).json({
    message: 'Verification application submitted successfully. Our Trust & Safety team will review your authenticity dossier.',
    artist: enrichArtist({ ...artist, ...updates }),
    verification: verifRecord,
  });
});

// GET /api/artists/:id - Single artist (public - PII sanitized)
router.get('/:id', (req, res) => {
  const artist = db.artists.find((a) => a.id === req.params.id && a.status === 'approved');
  if (!artist) return res.status(404).json({ error: 'Artist not found.' });
  // Increment views (ephemeral in-memory count)
  artist.profileViews = (artist.profileViews || 0) + 1;
  res.json({ artist: sanitizePublicArtist(enrichArtist(artist)) });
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
  const reviews = db.reviews.filter((r) => r.artistId === req.params.id && r.isPublished);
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
