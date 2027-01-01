// GoArts AI - AI Matching & Event Planning Routes (Azure Cloud + Gemini Powered)
import express from 'express';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { db, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';
import { toPublicArtist } from '../core/publicArtist.js';
import { computeArtistLiveStats, computeTalentScore } from '../core/platformStats.js';
import { getUserSubscriptionState, getPlansForRole } from '../core/subscriptionAccess.js';
import { buildMembership, canRenew, daysLeft, getPurchaseBlock } from '../core/memberships.js';
import { transferMethods } from '../core/transferDetails.js';
import { artistBookingsUsed, customerGigsUsed, customerRequestsUsed } from '../core/planUsage.js';
import { lockMembership } from '../core/locks.js';
import { isMongoConnected } from '../db/mongo.js';
import { authenticate } from '../middleware/auth.js';
import { planEventWithGemini, chatWithGemini } from '../services/geminiService.js';
import {
  planEventWithAzureOpenAI,
  callAzureOpenAI,
  analyzeImageWithAzureVision,
  geocodeVenueWithAzureMaps,
  calculateArtistTravelLogistics,
  processPerformanceReel,
  getAzureServicesHealth,
} from '../services/azureServices.js';

const router = express.Router();

function resolveOptionalUser(req) {
  if (req.user) return req.user;
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(authHeader.split(' ')[1], env.jwt.secret);
    return (db.users || []).find((u) => u.id === decoded.id) || null;
  } catch {
    return null;
  }
}

function recordAiExecution(req, moduleName, action, targetSummary = '') {
  try {
    const caller = resolveOptionalUser(req);
    const sub = caller ? getUserSubscriptionState(caller) : null;
    const entry = {
      id: newId(),
      userId: caller?.id || null,
      userName: caller?.name || 'Guest Visitor',
      userRole: caller?.role || 'guest',
      roleScope: caller?.role === 'artist' ? 'artist' : caller?.role === 'manager' ? 'manager' : caller?.role === 'admin' ? 'admin' : 'customer',
      planUsed: sub?.planId || 'free',
      module: moduleName,
      action,
      targetSummary: String(targetSummary || '').slice(0, 240),
      createdAt: now(),
    };
    if (!db.aiExecutions) db.aiExecutions = [];
    db.aiExecutions.push(entry);
    if (db.aiExecutions.length > 500) {
      db.aiExecutions.splice(0, db.aiExecutions.length - 500);
    }
  } catch {}
}

// ── Cloud Status Check (Azure Services + MongoDB Atlas + Gemini) ──
router.get('/cloud-status', (req, res) => {
  const azure = getAzureServicesHealth();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
  const mongoAtlas = isMongoConnected();

  res.json({
    status: 'operational',
    cloudProvider: 'Microsoft Azure & MongoDB Atlas',
    database: {
      provider: 'MongoDB Atlas',
      connected: mongoAtlas,
      mode: mongoAtlas ? 'Cloud Persistent (Atlas / MONGODB_URI)' : 'In-Memory Fallback',
    },
    services: {
      ...azure,
      geminiAPI: {
        name: 'Google Gemini AI (Fallback / Alternative LLM Engine)',
        configured: geminiConfigured,
      },
    },
    activeDeployment: {
      frontend: 'Vercel Ready',
      backend: 'Render Ready',
      database: 'MongoDB Atlas Ready',
      cloudAI: 'Azure OpenAI & Azure Cognitive Services Ready',
    },
  });
});

// ── Azure AI Vision: Image Analysis & Performer Photo Verification ──
router.post('/vision/analyze', async (req, res) => {
  const { imageUrl } = req.body;
  if (!imageUrl) {
    return res.status(400).json({ error: 'Image URL or base64 data required.' });
  }
  try {
    const analysis = await analyzeImageWithAzureVision(imageUrl);
    res.json(analysis);
  } catch (err) {
    res.status(500).json({ error: 'Vision analysis failed.', message: err.message });
  }
});

// ── Azure Maps: Venue Geocoding & Search ──
router.get('/maps/search', async (req, res) => {
  const { query } = req.query;
  if (!query) return res.status(400).json({ error: 'Query parameter required.' });
  try {
    const geocode = await geocodeVenueWithAzureMaps(query);
    res.json(geocode);
  } catch (err) {
    res.status(500).json({ error: 'Azure Maps geocoding failed.', message: err.message });
  }
});

// ── Azure Maps: Travel Logistics & Outstation Calculation ──
router.get('/maps/logistics', async (req, res) => {
  const { artistCity, venueCity } = req.query;
  try {
    const logistics = await calculateArtistTravelLogistics(artistCity, venueCity);
    res.json(logistics);
  } catch (err) {
    res.status(500).json({ error: 'Logistics calculation failed.', message: err.message });
  }
});

// ── Azure Media Services: Performance Reel Processing ──
router.post('/media/reel-info', async (req, res) => {
  const { reelUrl, artistInfo } = req.body;
  if (!reelUrl) return res.status(400).json({ error: 'reelUrl is required.' });
  try {
    const mediaProfile = await processPerformanceReel(reelUrl, artistInfo || {});
    res.json(mediaProfile);
  } catch (err) {
    res.status(500).json({ error: 'Media processing failed.', message: err.message });
  }
});

// ── AI Artist Matching Engine (Rule-based with Gemini fallback) ──────
const scoreArtist = (artist, requirements) => {
  let score = 0;
  const reasons = [];
  const gaps = [];

  // Category compatibility (30 pts)
  if (requirements.category && (artist.category || '').toLowerCase() === requirements.category.toLowerCase()) {
    score += 30;
    reasons.push(`Perfect category match: ${artist.category}`);
  } else if (requirements.category) {
    gaps.push(`Requested ${requirements.category}, artist is ${artist.category}`);
    return null; // Hard filter: category mismatch
  }

  // Budget fit (25 pts)
  if (requirements.budget) {
    const budget = Number(requirements.budget);
    if (artist.startingPrice <= budget) {
      const ratio = artist.startingPrice / budget;
      if (ratio <= 0.7) { score += 25; reasons.push('Excellent budget fit'); }
      else if (ratio <= 0.9) { score += 18; reasons.push('Good budget fit'); }
      else { score += 10; reasons.push('Within budget'); }
    } else {
      gaps.push(`Starting price ₹${artist.startingPrice.toLocaleString('en-IN')} exceeds your budget`);
      return null; // Hard filter: over budget
    }
  }

  // Location (15 pts)
  if (requirements.city && (artist.city || '').toLowerCase() === requirements.city.toLowerCase()) {
    score += 15;
    reasons.push('Based in your city');
  } else if (requirements.city) {
    score += 5;
    reasons.push('Willing to travel');
  }

  // Language (15 pts)
  if (requirements.language) {
    const langs = (artist.languages || []).map((l) => l.toLowerCase());
    if (langs.includes(requirements.language.toLowerCase())) {
      score += 15;
      reasons.push(`Performs in ${requirements.language}`);
    } else {
      score += 0;
      gaps.push(`Does not perform in ${requirements.language}`);
    }
  }

  // Event type compatibility (10 pts)
  if (requirements.eventType) {
    const et = (artist.eventTypes || []).map((e) => e.toLowerCase());
    if (et.some((e) => e.includes(requirements.eventType.toLowerCase()) || requirements.eventType.toLowerCase().includes(e))) {
      score += 10;
      reasons.push(`Experienced with ${requirements.eventType}`);
    }
  }

  // Rating bonus (5 pts)
  if (artist.rating >= 4.7) { score += 5; reasons.push('Highly rated'); }
  else if (artist.rating >= 4.3) { score += 3; }

  return { score, reasons, gaps };
};

// POST /api/ai/match - Artist matching
router.post('/match', (req, res) => {
  const { eventType, city, budget, date, language, audienceSize, category, duration } = req.body;

  if (!eventType && !category) {
    return res.status(400).json({ error: 'Please provide at least an event type or performer category.' });
  }

  const requirements = { eventType, city, budget, date, language, audienceSize, category, duration };

  // Check date availability
  const availableArtists = db.artists.filter((a) => {
    if (a.status !== 'approved') return false;
    if (date && a.unavailableDates?.includes(date)) return false;
    // Check no confirmed booking on this date
    const hasConflict = db.bookings.some((b) => b.artistId === a.id && b.eventDate === date && b.status === 'confirmed');
    return !hasConflict;
  });

  const scored = availableArtists
    .map((artist) => {
      const result = scoreArtist(artist, requirements);
      if (!result) return null;
      return { artist: toPublicArtist(artist), score: result.score, reasons: result.reasons, gaps: result.gaps };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  // Generate summary
  const summary = {
    totalMatched: scored.length,
    eventType,
    city,
    budget: budget ? `₹${Number(budget).toLocaleString('en-IN')}` : 'Not specified',
    date,
    language,
    category,
  };

  recordAiExecution(req, 'matching', 'AI Artist Matching', `${eventType || category || 'General'} in ${city || 'Any City'}`);
  res.json({ matches: scored, summary, source: 'rule-based-engine' });
});

// Helper to attach real matching artists from db to any plan
const attachArtistRecommendations = (suggestedCategories, budget) => {
  const artistRecommendations = [];
  const cats = (suggestedCategories && suggestedCategories.length > 0) ? suggestedCategories : ['Singer'];
  for (const cat of cats.slice(0, 3)) {
    const matches = (db.artists || []).filter((a) => {
      if (a.status !== 'approved') return false;
      const artistCat = (a.category || '').toLowerCase();
      const targetCat = cat.toLowerCase();
      if (!artistCat.includes(targetCat) && !targetCat.includes(artistCat)) return false;
      if (budget && a.startingPrice > Number(budget) / Math.max(cats.length, 1)) return false;
      return true;
    }).sort((a, b) => b.rating - a.rating).slice(0, 2);

    const enrichedMatches = matches.map((a) => {
      const name = a.displayName || a.name || 'Verified Performer';
      const img = a.image || a.images?.[0] || a.profileImage || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=4285F4&color=fff&size=300`;
      return {
        ...toPublicArtist(a),
        displayName: name,
        stageName: name,
        image: img,
        profileImage: img,
      };
    });

    artistRecommendations.push({ category: cat, artists: enrichedMatches });
  }
  return artistRecommendations;
};

// POST /api/ai/plan - AI Event Planner (Azure OpenAI + Gemini + Rule-based Fallback)
router.post('/plan', async (req, res) => {
  const { description, eventType, city, budget, date, audienceSize, language } = req.body;

  if (!description && !eventType) {
    return res.status(400).json({ error: 'Please describe your event or provide event type.' });
  }

  // 1. Try Azure OpenAI Planner First (GPT-4o / GPT-3.5)
  try {
    const azurePlan = await planEventWithAzureOpenAI({
      description,
      eventType,
      city,
      budget,
      date,
      audienceSize,
      language,
    });
    if (azurePlan && (azurePlan.theme || azurePlan.recommendedArtists)) {
      const categories = (azurePlan.recommendedArtists || []).map((a) => a.category).filter(Boolean);
      const suggestedCategories = categories.length ? categories : ['Singer', 'DJ'];
      const plan = {
        interpretedRequirements: {
          eventType: eventType || 'Celebration',
          city: city || 'Hyderabad',
          budget: budget ? `₹${Number(budget).toLocaleString('en-IN')}` : '₹1,50,000',
          audienceSize: audienceSize || 200,
          date: date || 'Upcoming',
        },
        suggestedCategories,
        artistRecommendations: attachArtistRecommendations(suggestedCategories, budget || 150000),
        budgetAllocation: Object.entries(azurePlan.budgetAllocation || {}).map(([category, allocated]) => ({
          category,
          allocated,
          note: 'Optimized via Azure OpenAI',
        })),
        timeline: (azurePlan.runOfShowTimeline || []).map((t) => ({
          time: t.time || 'TBD',
          task: `${t.segment || ''}: ${t.activity || ''}`,
        })),
        technicalRequirements: [
          'Professional PA system and stage lighting',
          'Direct input boxes and microphones per performer rider',
          'Artist green room hospitality and staging',
        ],
        assumptions: azurePlan.curatorTips || ['Curated via Azure OpenAI GPT engine'],
        source: 'azure-openai',
      };
      return res.json({ plan });
    }
  } catch {
    // Continue to Gemini
  }

  // 2. Try Gemini AI Planner Second
  try {
    const geminiResult = await planEventWithGemini({
      description,
      eventType,
      city,
      budget,
      date,
      audienceSize,
      language,
      availableArtists: db.artists,
    });

    if (geminiResult && geminiResult.plan) {
      const plan = geminiResult.plan;
      // Ensure real database artists are attached
      plan.artistRecommendations = attachArtistRecommendations(plan.suggestedCategories, budget);
      return res.json({ plan });
    }
  } catch {
    // Silently fall through to rule-based fallback without leaking errors
  }

  // 2. Rule-Based Planner Fallback
  const desc = (description || '').toLowerCase();

  // Detect event type
  let detectedEventType = eventType;
  if (!detectedEventType || detectedEventType === '__custom__') {
    if (desc.includes('wedding') || desc.includes('marriage') || desc.includes('reception')) detectedEventType = 'Wedding';
    else if (desc.includes('college') || desc.includes('university') || desc.includes('fest')) detectedEventType = 'College Festival';
    else if (desc.includes('corporate') || desc.includes('company') || desc.includes('office')) detectedEventType = 'Corporate Event';
    else if (desc.includes('birthday') || desc.includes('party')) detectedEventType = 'Birthday Party';
    else if (desc.includes('concert') || desc.includes('music festival')) detectedEventType = 'Concert';
    else if (desc.includes('government') || desc.includes('cultural')) detectedEventType = 'Cultural Event';
    else if (desc.includes('brand') || desc.includes('launch') || desc.includes('product')) detectedEventType = 'Brand Launch';
    else detectedEventType = 'Celebration';
  }

  // Detect city
  const cities = ['hyderabad', 'bengaluru', 'bangalore', 'chennai', 'mumbai', 'delhi', 'pune', 'kolkata'];
  let detectedCity = city;
  if (!detectedCity || detectedCity === '__custom__') {
    detectedCity = cities.find((c) => desc.includes(c));
    if (detectedCity === 'bangalore') detectedCity = 'bengaluru';
    if (detectedCity) detectedCity = detectedCity.charAt(0).toUpperCase() + detectedCity.slice(1);
  }

  // Detect audience size
  let detectedAudience = audienceSize;
  if (!detectedAudience) {
    const numMatch = desc.match(/(\d[\d,]*)\s*(people|students|guests|audience|attendees)/);
    if (numMatch) detectedAudience = parseInt(numMatch[1].replace(',', ''), 10);
  }

  // Detect budget
  let detectedBudget = budget;
  if (!detectedBudget) {
    const budgetMatch = desc.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*)\s*(?:lakh|lakhs|k|thousand)?/i);
    if (budgetMatch) {
      let b = parseInt(budgetMatch[1].replace(',', ''), 10);
      if (desc.includes('lakh')) b *= 100000;
      else if (desc.includes('k') || desc.includes('thousand')) b *= 1000;
      detectedBudget = b;
    }
  }

  // Detect language
  const langMap = { telugu: 'Telugu', hindi: 'Hindi', tamil: 'Tamil', kannada: 'Kannada', english: 'English', gujarati: 'Gujarati' };
  let detectedLanguage = language;
  if (!detectedLanguage) {
    for (const [k, v] of Object.entries(langMap)) {
      if (desc.includes(k)) { detectedLanguage = v; break; }
    }
  }

  // Detect performer categories needed
  const suggestedCategories = [];
  if (desc.includes('singer') || desc.includes('vocalist') || desc.includes('singing') || desc.includes('music')) suggestedCategories.push('Singer');
  if (desc.includes('band') || desc.includes('live music')) suggestedCategories.push('Band');
  if (desc.includes('dj') || desc.includes('disc jockey') || desc.includes('electronic')) suggestedCategories.push('DJ');
  if (desc.includes('dance') || desc.includes('dancer')) suggestedCategories.push('Dancer');
  if (desc.includes('comedy') || desc.includes('comedian') || desc.includes('stand-up')) suggestedCategories.push('Comedian');
  if (desc.includes('magic') || desc.includes('illusionist')) suggestedCategories.push('Magician');
  if (desc.includes('classical') || desc.includes('sitar') || desc.includes('instrument')) suggestedCategories.push('Instrumentalist');
  if (desc.includes('cultural') || desc.includes('folk') || desc.includes('troupe')) suggestedCategories.push('Cultural Troupe');

  if (suggestedCategories.length === 0) {
    if (detectedEventType === 'Wedding') suggestedCategories.push('Singer', 'DJ');
    else if (detectedEventType === 'College Festival') suggestedCategories.push('Band', 'DJ', 'Comedian');
    else if (detectedEventType === 'Corporate Event') suggestedCategories.push('Singer', 'Comedian');
    else suggestedCategories.push('Singer');
  }

  // Budget allocation
  const totalBudget = Number(detectedBudget) || 100000;
  const budgetAllocation = [];
  const perCat = Math.round(totalBudget * 0.7 / Math.max(suggestedCategories.length, 1));
  suggestedCategories.forEach((cat) => {
    budgetAllocation.push({ category: cat, allocated: perCat, note: 'Artist performance honorarium' });
  });
  budgetAllocation.push({ category: 'Sound & Lighting', allocated: Math.round(totalBudget * 0.15), note: 'Technical rider setup' });
  budgetAllocation.push({ category: 'Stage Management & Contingency', allocated: Math.round(totalBudget * 0.15), note: 'Logistics and coordination' });

  // Event timeline
  const timeline = [
    { time: 'T-8 weeks', task: 'Confirm event date and venue. Book headliner artist on GoArts.' },
    { time: 'T-6 weeks', task: 'Book supporting performers and confirm stage technical requirements.' },
    { time: 'T-4 weeks', task: 'Finalize guest list and coordinate setlist with artists.' },
    { time: 'T-2 weeks', task: 'Sound check schedules and travel logistics finalized.' },
    { time: 'T-1 week', task: 'Final confirmations and runsheet shared with stage crew.' },
    { time: 'Event Day', task: 'Artist arrival, sound check, stage performance, and milestone release.' },
  ];

  const plan = {
    interpretedRequirements: {
      eventType: detectedEventType || 'Celebration',
      city: detectedCity || 'Not specified',
      budget: detectedBudget ? `₹${Number(detectedBudget).toLocaleString('en-IN')}` : 'Not specified',
      audienceSize: detectedAudience || 'Not specified',
      language: detectedLanguage || 'Not specified',
      date: date || 'Not specified',
    },
    suggestedCategories,
    artistRecommendations: attachArtistRecommendations(suggestedCategories, totalBudget),
    budgetAllocation,
    timeline,
    technicalRequirements: [
      'Professional PA system (appropriate for audience size)',
      'Stage lighting and follow-spots',
      'Artist green room / hospitality rider',
      'Backup power supply and generator backup',
      suggestedCategories.includes('DJ') ? 'DJ console with pioneer mixer and CDJs' : null,
      'Microphones and direct input boxes per artist spec',
    ].filter(Boolean),
    assumptions: [
      'Budget allocations are estimates subject to final artist quote.',
      'GoArts commission (10% to 20%) comes out of the artist price, so it adds nothing to these estimates.',
    ],
    source: 'rule-based-planner (fallback)',
  };

  recordAiExecution(req, 'planner', 'AI Event Planner', `${detectedEventType || 'Event'} in ${detectedCity || 'India'}`);
  res.json({ plan });
});

// POST /api/ai/chat - AI Chat Assistant (Azure OpenAI + Gemini + Rule-based Fallback)
router.post('/chat', async (req, res) => {
  const { message, language = 'English' } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Message cannot be empty.' });
  }

  // 1. Try Azure OpenAI Assistant First
  try {
    const azureRes = await callAzureOpenAI([
      {
        role: 'system',
        content:
          `You are the 24x7 multilingual AI entertainment consultant for GoArts AI (goarts.ai). Respond clearly in ${language}. You handle Artist Search, Event Booking, Quotations, Contracts, and Payments in Indian Rupees (₹), escrow protection (50% advance / 50% post-show), and GoArts exact service categories.`,
      },
      { role: 'user', content: message.trim() },
    ]);
    if (azureRes?.content) {
      return res.json({
        response: azureRes.content,
        language,
        provider: 'azure-openai',
        model: azureRes.model,
        suggestions: ['Find verified singers', 'Explain contract & escrow', 'Check service price ranges'],
      });
    }
  } catch {
    // Continue to Gemini
  }

  // 2. Try Gemini AI Chat Assistant Second
  try {
    const geminiChat = await chatWithGemini({ message: `${message.trim()} (Respond in ${language})` });
    if (geminiChat && geminiChat.response) {
      return res.json({ ...geminiChat, language });
    }
  } catch {
    // Silently fall through to rule-based fallback
  }

  // 2. Rule-Based Chat Assistant Fallback
  const q = message.toLowerCase();
  const langPrefix = {
    Hindi: '[हिंदी सहायक] ',
    Telugu: '[తెలుగు సహాయకుడు] ',
    Tamil: '[தமிழ் உதவியாளர்] ',
    Kannada: '[ಕನ್ನಡ ಸಹಾಯಕ] ',
  }[language] || '';
  let response = '';
  let suggestions = [];

  if (q.includes('price') || q.includes('cost') || q.includes('budget') || q.includes('₹') || q.includes('rs') || q.includes('quote') || q.includes('quotation')) {
    response = `${langPrefix}Here are the official GoArts AI service price ranges and quotation guidelines:\n\n` +
      `Music Category:\n` +
      `• Solo Singer: ₹5,000 – ₹25,000\n` +
      `• Duo Performers: ₹10,000 – ₹50,000\n` +
      `• Music Band: ₹20,000 – ₹2 Lakhs\n` +
      `• Celebrity Singer: ₹1 Lakh – ₹25 Lakhs\n` +
      `• DJ Nights: ₹10,000 – ₹5 Lakhs\n\n` +
      `Entertainment Category:\n` +
      `• Stand-up Comedy: ₹10,000 – ₹2 Lakhs\n` +
      `• Dance Groups: ₹15,000 – ₹3 Lakhs\n` +
      `• Magicians: ₹10,000 – ₹1 Lakh\n` +
      `• Cultural Acts: ₹5,000 – ₹2 Lakhs\n\n` +
      `Artists send formal itemized quotations before you pay 50% advance into escrow.`;
    suggestions = ['Explain contract & escrow', 'Find artists within my budget', 'Plan my full event'];
  } else if (q.includes('contract') || q.includes('agreement') || q.includes('escrow') || q.includes('payment') || q.includes('refund') || q.includes('cancel')) {
    response = `${langPrefix}**GoArts AI Contracts, Quotations & 50/50 Escrow Payments:**\n` +
      `1. **Digital Agreement:** Automatically binds event date, venue, duration, rider specs & total quote.\n` +
      `2. **50% Advance Escrow:** Paid after artist quotes/accepts — held securely by GoArts until the event.\n` +
      `3. **50% Final Balance:** Released only after the performance is completed.\n` +
      `4. **Cancellations:** Free cancellation before confirmation; escrow-protected dispute resolution afterwards.`;
    suggestions = ['Check service price ranges', 'How do I book an artist?', 'Explore open gigs'];
  } else if (q.includes('wedding') || q.includes('shaadi') || q.includes('sangeet')) {
    response = 'For weddings and sangeets, we recommend pairing a **live singer or band** for the core ceremony with a **commercial DJ** for the late-night dance floor. Most families allocate ₹1–3 lakhs for musical talent. Would you like me to match top performers for your city?';
    suggestions = ['Find wedding singers', 'Find wedding DJs', 'Plan my full wedding entertainment'];
  } else if (q.includes('college') || q.includes('fest') || q.includes('festival')) {
    response = 'College fests excel with a **headline rock/fusion band or DJ** alongside a **stand-up comedian** opener. Budgets usually range from ₹50,000 for local college fests to ₹5+ lakhs for arena fests. What is your preferred budget and city?';
    suggestions = ['Find bands for college fest', 'Find comedians', 'Use AI Event Planner'];
  } else if (q.includes('corporate') || q.includes('office') || q.includes('gala')) {
    response = 'Corporate galas and annual days shine with polished performers — **classical instrumentalists**, **playback vocalists**, or **clean corporate comedians**. All GoArts artists can be verified with government credentials and stage riders.';
    suggestions = ['Find corporate performers', 'Find clean comedians', 'Browse all artists'];
  } else if (q.includes('how') && (q.includes('book') || q.includes('booking'))) {
    response = '**Booking on GoArts AI is seamless and secure:**\n1. Browse verified artist profiles or post an open event gig\n2. Submit your booking specs or review artist pitches\n3. Agree on the quotation\n4. Pay 50% advance into protected escrow, and 50% balance after the performance!\n\nBoth client and artist identities are verified for total peace of mind.';
    suggestions = ['Browse verified artists', 'Post an event gig', 'How does pricing work?'];
  } else if (q.includes('cancel') || q.includes('refund')) {
    response = 'You can cancel a booking request anytime before the artist confirms without charges. For confirmed bookings, our milestone escrow policy ensures fair protection for both clients and performers.';
    suggestions = ['View my bookings', 'Contact support'];
  } else if (q.includes('singer') || q.includes('vocalist')) {
    const singers = db.artists.filter((a) => a.category === 'Singer' && a.status === 'approved');
    response = `We have ${singers.length} verified singers on GoArts AI, from Bollywood headliners like Sid Sriram and Anirudh Band to classical vocalists.${singers.length > 0 ? ` Starting prices from ₹${Math.min(...singers.map((s) => s.startingPrice)).toLocaleString('en-IN')}.` : ''}`;
    suggestions = ['Browse all singers', 'Find Bollywood singers', 'Find classical singers'];
  } else if (q.includes('dj')) {
    const djs = db.artists.filter((a) => a.category === 'DJ' && a.status === 'approved');
    response = `We feature ${djs.length} verified DJs specializing in EDM, Bollywood, Club, and Punjabi sets. Ideal for weddings, corporate after-parties, and festivals!`;
    suggestions = ['Browse DJs', 'Find wedding DJs', 'Find EDM DJs'];
  } else {
    response = 'Welcome to **GoArts AI Entertainment Advisor**! I can assist you with:\n- Matching headline and emerging artists to your budget\n- Crafting tailored event blueprints (lineup, timeline, budget split)\n- Explaining verified booking guarantees and milestone escrow\n\nWhat kind of celebration are you organizing?';
    suggestions = ['Find artists for my event', 'How much does it cost?', 'How do I book an artist?', 'Plan my event with AI'];
  }

  res.json({
    response,
    suggestions,
    source: 'rule-based-assistant (fallback)',
    timestamp: new Date().toISOString(),
  });
});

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

// GET /api/ai/audience-analytics/:artistId - 100% Genuine Audience Analytics from live bookings & reviews
router.get('/audience-analytics/:artistId', (req, res) => {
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
        : customAnalytics?.crowdSentimentNote || `${realCompletedCount} completed show(s) recorded — awaiting customer star reviews.`,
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

// POST /api/ai/predict-event - Event demand prediction (role-tailored for Organizer vs Artist)
router.post('/predict-event', authenticate, async (req, res) => {
  const plan = getUserSubscriptionState(req.user);
  if (!plan.isPro) {
    return res.status(403).json({
      error: 'Demand prediction is part of the Pro and Elite plans.',
      requiredPlan: 'pro',
      currentPlan: plan.planId,
    });
  }
  const { city, eventType, date, budget, audienceSize, roleMode, category } = req.body;
  const caller = resolveOptionalUser(req);
  const resolvedRole = roleMode === 'artist' || caller?.role === 'artist' ? 'artist' : 'customer';

  if (!city && !eventType) {
    return res.status(400).json({ error: 'Please provide city or event type for prediction.' });
  }

  // Rule-based demand prediction
  const seasonalDemand = (() => {
    if (!date) return 'Moderate';
    const month = new Date(date).getMonth();
    if ([10, 11, 0].includes(month)) return 'Very High'; // Nov-Jan: wedding season
    if ([1, 2].includes(month)) return 'High'; // Feb-Mar
    if ([3, 4, 5].includes(month)) return 'Low'; // Summer
    if ([6, 7, 8].includes(month)) return 'Moderate'; // Monsoon
    return 'High';
  })();

  const demandScore = { 'Very High': 92, 'High': 76, 'Moderate': 58, 'Low': 35 }[seasonalDemand];

  const cityMultiplier = { 'Hyderabad': 1.2, 'Mumbai': 1.4, 'Delhi': 1.3, 'Bengaluru': 1.25, 'Chennai': 1.1 }[city] || 1.0;
  const eventMultiplier = { 'Wedding': 1.3, 'Concert': 1.2, 'Corporate Event': 1.1, 'College Festival': 0.9 }[eventType] || 1.0;

  const estimatedRevenue = budget
    ? Math.round(Number(budget) * cityMultiplier * eventMultiplier)
    : Math.round(100000 * cityMultiplier * eventMultiplier);

  // Best booking dates
  const bestDates = [];
  const nowDate = new Date();
  for (let i = 1; i <= 90; i += 7) {
    const d = new Date(nowDate.getTime() + i * 24 * 60 * 60 * 1000);
    const dayOfWeek = d.getDay();
    if ([5, 6].includes(dayOfWeek)) { // Fri/Sat are peak
      bestDates.push({
        date: d.toISOString().split('T')[0],
        day: d.toLocaleDateString('en-IN', { weekday: 'long' }),
        demandLevel: i < 30 ? 'High' : 'Moderate',
      });
      if (bestDates.length >= 3) break;
    }
  }

  const recommendations = resolvedRole === 'artist'
    ? [
        demandScore >= 80
          ? `Peak demand window for ${category || eventType || 'live performers'} — keep your calendar blocks updated and pitch early on Open Gigs.`
          : 'Moderate seasonal window — offer competitive package add-ons (soundcheck / acoustic encore) to win quotes.',
        cityMultiplier > 1.1
          ? `${city} commands premium live-act rates — quote confidently near the upper half of your service tier.`
          : 'Balanced regional demand — bundle outstation travel cleanly in your quotation.',
        'Keep your self-managed Audience Analytics & popular songs fresh so organizers shortlist you faster.',
      ]
    : [
        demandScore >= 80 ? 'Book artists at least 8-10 weeks in advance for peak season' : 'Good availability — book 4-6 weeks ahead',
        cityMultiplier > 1.1 ? `${city} is a high-demand market — early booking recommended` : 'Moderate market — standard lead times apply',
        'Use GoArts AI Event Planner to optimize your artist lineup and budget',
      ];

  recordAiExecution(req, 'prediction', `Event Prediction (${resolvedRole})`, `${eventType || 'General'} in ${city || 'India'}`);

  res.json({
    roleMode: resolvedRole,
    prediction: {
      city: city || 'Not specified',
      eventType: eventType || 'General',
      seasonalDemand,
      demandScore,
      demandLabel: demandScore >= 80 ? 'Peak Season' : demandScore >= 60 ? 'Good Season' : demandScore >= 40 ? 'Average' : 'Off-Peak',
      estimatedRevenue: `₹${estimatedRevenue.toLocaleString('en-IN')}`,
      revenueRange: { min: `₹${Math.round(estimatedRevenue * 0.8).toLocaleString('en-IN')}`, max: `₹${Math.round(estimatedRevenue * 1.3).toLocaleString('en-IN')}` },
      bestDates,
      recommendations,
    },
    source: 'goarts-demand-engine',
  });
});

// POST /api/ai/generate-poster - AI poster concept generator (Elite Membership / Admin Only)
router.post('/generate-poster', authenticate, async (req, res) => {
  const sub = getUserSubscriptionState(req.user);
  if (!sub.isElite && !sub.isAdmin) {
    return res.status(403).json({
      error: `Elite ${sub.roleScope === 'customer' ? 'Concierge' : 'Artist'} Plan (₹9,999/month) is required to unlock AI Poster Creator.`,
      requiredPlan: 'elite',
      currentPlan: sub.planId,
      roleScope: sub.roleScope,
    });
  }
  const { eventName, date, venue, artistName, theme, genre, roleMode } = req.body;
  const resolvedRole = roleMode === 'customer' || req.user.role === 'customer' ? 'customer' : 'artist';

  if (!eventName) {
    return res.status(400).json({ error: 'Event name is required.' });
  }

  recordAiExecution(req, 'poster', `AI Poster (${resolvedRole})`, `${eventName}${artistName ? ` · ${artistName}` : ''}`);

  // Try Azure OpenAI first
  try {
    const promptContext = resolvedRole === 'customer'
      ? `Create an Event Organizer Guest Invitation & Lineup Reveal poster concept for Event: ${eventName}, Headliner/Lineup: ${artistName || 'Special Live Lineup'}, Date: ${date || 'TBD'}, Venue: ${venue || 'TBD'}, Theme: ${theme || 'Modern'}, Genre: ${genre || 'Music'}`
      : `Create a Performing Artist promotional booking & showcase poster concept for Artist: ${artistName || req.user.name}, Tour/Show: ${eventName}, Date: ${date || 'TBD'}, Venue: ${venue || 'TBD'}, Theme: ${theme || 'Modern'}, Genre: ${genre || 'Music'}`;
    const azureRes = await callAzureOpenAI([
      { role: 'system', content: 'You are a creative event poster designer. Generate a detailed poster concept as JSON with fields: tagline, colorPalette (array of 3 hex colors), fontStyle, layoutDescription, visualElements, mood.' },
      { role: 'user', content: promptContext },
    ]);
    if (azureRes?.content) {
      const parsed = JSON.parse(azureRes.content.match(/\{[\s\S]*\}/)?.[0] || '{}');
      if (parsed.tagline || parsed.colorPalette) {
        return res.json({ concept: { ...parsed, roleMode: resolvedRole, eventName, artistName, date, venue }, source: 'azure-openai' });
      }
    }
  } catch {}

  // Rule-based poster concept
  const themeMap = {
    'Wedding': { colors: ['#FFD700', '#FFF8E7', '#8B6914'], mood: 'Elegant & Romantic', font: 'Serif Cursive' },
    'Concert': { colors: ['#FF2D78', '#1A1A2E', '#E94560'], mood: 'Electric & Bold', font: 'Heavy Display' },
    'Corporate': { colors: ['#003366', '#FFFFFF', '#0066CC'], mood: 'Professional & Clean', font: 'Sans-Serif Bold' },
    'Festival': { colors: ['#FF6B35', '#F7C59F', '#EFEFD0'], mood: 'Vibrant & Celebratory', font: 'Rounded Display' },
    'Classical': { colors: ['#2C1810', '#D4A853', '#F5F0E8'], mood: 'Timeless & Sophisticated', font: 'Elegant Serif' },
  };

  const themeKey = Object.keys(themeMap).find(k => (theme || genre || '').toLowerCase().includes(k.toLowerCase())) || 'Concert';
  const themeData = themeMap[themeKey];

  res.json({
    concept: {
      roleMode: resolvedRole,
      eventName,
      artistName: artistName || (resolvedRole === 'artist' ? req.user.name : 'Featured Lineup'),
      date: date || 'Date TBD',
      venue: venue || 'Venue TBD',
      tagline: resolvedRole === 'customer'
        ? `${eventName} — You're Invited to an Unforgettable ${genre || 'Live'} Celebration`
        : `${artistName || req.user.name} Live — Booking Premier ${genre || 'Stage'} Performances`,
      colorPalette: themeData.colors,
      fontStyle: themeData.font,
      mood: themeData.mood,
      layoutDescription: resolvedRole === 'customer'
        ? `Guest-first invitation layout in ${themeData.colors[1]}. Headline event title centered at top, featured artist lineup badge below, RSVP/venue card in lower third.`
        : `Performer-first spotlight layout in ${themeData.colors[1]}. Artist stage name prominently at top 1/3, booking showcase title centered, tour/date footer.`,
      visualElements: resolvedRole === 'customer'
        ? ['Guest RSVP spotlight arch', 'Venue skyline frame', 'Celebration confetti & warm lights', 'GoArts Event Concierge seal']
        : ['Dynamic stage spotlight rays', 'Performer silhouette & audio waveform', 'Crowd reaction glow at base', 'Verified Artist badge'],
      printSpecs: { width: '24 inches', height: '36 inches', resolution: '300 DPI', format: 'CMYK' },
    },
    source: 'rule-based-designer',
  });
});

// POST /api/ai/social-content - AI social media content generator (Elite Membership / Admin Only)
router.post('/social-content', authenticate, async (req, res) => {
  const sub = getUserSubscriptionState(req.user);
  if (!sub.isElite && !sub.isAdmin) {
    return res.status(403).json({
      error: `Elite ${sub.roleScope === 'customer' ? 'Concierge' : 'Artist'} Plan (₹9,999/month) is required to unlock AI Social Media Manager.`,
      requiredPlan: 'elite',
      currentPlan: sub.planId,
      roleScope: sub.roleScope,
    });
  }
  const { artistName, eventName, eventDate, venue, platform, tone, genre, roleMode } = req.body;
  const resolvedRole = roleMode === 'customer' || req.user.role === 'customer' ? 'customer' : 'artist';

  if (!artistName && !eventName) {
    return res.status(400).json({ error: 'Artist name or event name required.' });
  }

  recordAiExecution(req, 'social', `AI Social Campaign (${resolvedRole})`, `${eventName || artistName}`);

  const subject = eventName ? `${eventName}${artistName ? ` featuring ${artistName}` : ''}` : `${artistName}'s performance`;
  const eventDateStr = eventDate ? new Date(eventDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : 'soon';

  const platformContent = resolvedRole === 'customer' ? {
    instagram: {
      caption: `INVITE ALERT: ${subject} goes LIVE on ${eventDateStr}${venue ? ` at ${venue}` : ''}!\n\nSave the date, invite your crew, and get ready for an unforgettable evening curated on GoArts AI.\n\nDM / Link in bio for guest passes & schedule.`,
      hashtags: ['#SaveTheDate', '#LiveEvent', `#${(eventName || 'Event').replace(/\s+/g, '')}`, '#GoArtsAI', '#EventInvite', `#${(genre || 'Celebration').replace(/\s+/g, '')}`, '#GoodVibesOnly'],
      postingTime: 'Post 7–10 days before event between 6 PM - 9 PM IST',
      storyIdea: `Guest Poll + Countdown sticker: "Who's ready for ${eventName || 'the big night'}?"`,
    },
    twitter: {
      caption: `Countdowns on! ${subject} is happening ${eventDateStr}${venue ? ` at ${venue}` : ''}. Seats filling fast — curated via @GoArtsAI!`,
      hashtags: ['#LiveEvents', '#GoArtsAI', '#SaveTheDate', '#WeekendPlans'],
      postingTime: 'Best times: Weekdays 12-2 PM or 7-9 PM IST',
      threadIdea: `Thread: "Everything you need to know before arriving at ${eventName || 'our event'}"`,
    },
    linkedin: {
      caption: `Thrilled to host ${subject}${venue ? ` at ${venue}` : ''} on ${eventDateStr}.\n\nCurated and escrow-managed end-to-end with verified performing talent on GoArts AI. Looking forward to welcoming our guests & partners!`,
      hashtags: ['#CorporateEvents', '#EventCuration', '#GoArtsAI', '#LiveEntertainment', '#Hospitality'],
      postingTime: 'Best times: Tuesday-Thursday 9 AM - 12 PM IST',
    },
    youtube: {
      caption: `Official Event Teaser: ${subject} | ${venue || 'Special Venue'} | ${eventDateStr}\n\nJoin us for an extraordinary live showcase of ${genre || 'music & entertainment'}.`,
      hashtags: ['#EventTeaser', '#LiveShowcase', '#GoArtsAI', '#IndiaEvents'],
      thumbnailTip: 'Highlight event date, venue city & guest lineup announcement in bold contrast colors',
    },
  } : {
    instagram: {
      caption: `BOOKING OPEN & LIVE SHOWCASE: ${subject}${venue ? ` @ ${venue}` : ''} (${eventDateStr})!\n\nBringing high-energy ${genre || 'live performance'} to weddings, college fests & corporate galas across India.\n\nBook direct & 50/50 escrow-protected on GoArts AI.`,
      hashtags: [`#${(artistName || req.user.name || '').replace(/\s+/g, '')}`, '#BookArtist', '#GoArtsAI', '#LivePerformer', `#${(genre || 'Music').replace(/\s+/g, '')}`, '#WeddingArtist', '#StageLife'],
      postingTime: 'Post Tuesday-Thursday between 6 PM - 9 PM IST for organizer discovery',
      storyIdea: `Backstage Soundcheck Reel + "Now accepting dates for next month — DM or book via GoArts AI"`,
    },
    twitter: {
      caption: `On stage: ${subject}${venue ? ` @ ${venue}` : ''} (${eventDateStr}). Available for weddings, concerts & corporate galas — book verified on @GoArtsAI!`,
      hashtags: [`#${(artistName || req.user.name || '').replace(/\s+/g, '')}`, '#BookLiveTalent', '#GoArtsAI', '#IndianArtists'],
      postingTime: 'Best times: Weekdays 8-10 AM or 7-9 PM IST',
      threadIdea: `Thread: "Behind the stage rider & crowd moments from ${subject}"`,
    },
    linkedin: {
      caption: `Excited to headline ${subject}${venue ? ` at ${venue}` : ''} on ${eventDateStr}.\n\nCorporate event planners & festival curators can now review our live audience analytics, transparent packages, and instant quotes on GoArts AI.`,
      hashtags: ['#LivePerformer', '#CorporateEntertainment', '#GoArtsAI', '#VerifiedArtist'],
      postingTime: 'Best times: Tuesday-Thursday 9 AM - 12 PM IST',
    },
    youtube: {
      caption: `${subject} — Live Artist Showcase & Booking Highlights | ${venue || 'India Tour'}\n\nInquiries & verified instant booking via GoArts AI.`,
      hashtags: [`#${(artistName || req.user.name || '').replace(/\s+/g, '')}`, '#LivePerformance', '#GoArtsAI', '#ArtistShowcase'],
      thumbnailTip: 'Action spotlight frame on stage + "NOW BOOKING LIVE" badge',
    },
  };

  const selectedPlatform = platform?.toLowerCase() || 'instagram';
  const content = platformContent[selectedPlatform] || platformContent.instagram;

  const contentCalendar = resolvedRole === 'customer'
    ? [
        { week: 'Week 1 (Save The Date)', action: 'Drop event theme teaser & date announcement for guests', platforms: ['instagram', 'twitter'] },
        { week: 'Week 2 (Lineup Reveal)', action: 'Reveal performing artist lineup with GoArts event poster', platforms: ['instagram', 'linkedin'] },
        { week: 'Week 3 (Venue & Schedule)', action: 'Share venue map, gate timings & highlight teaser reel', platforms: ['instagram', 'youtube'] },
        { week: 'Event Week (RSVP Push)', action: 'Daily countdown & VIP guest reminders', platforms: ['instagram', 'twitter'] },
        { week: 'Post-Event (Recap)', action: 'Thank guests & post verified artist review on GoArts', platforms: ['youtube', 'instagram'] },
      ]
    : [
        { week: 'Week 1 (Availability Drop)', action: 'Post open monthly calendar slots for event organizers', platforms: ['instagram', 'linkedin'] },
        { week: 'Week 2 (Showreel Push)', action: 'Publish 9:16 high-energy stage clip with booking CTA', platforms: ['instagram', 'youtube'] },
        { week: 'Week 3 (Client Testimonial)', action: 'Share verified organizer ratings & crowd analytics snapshot', platforms: ['linkedin', 'instagram'] },
        { week: 'Event Week (Soundcheck BTS)', action: 'Show live venue setup & countdown to performance', platforms: ['instagram', 'twitter'] },
        { week: 'Post-Show (Encore Highlight)', action: 'Tag venue & upload crowd reaction clip to boost Talent Score', platforms: ['youtube', 'instagram'] },
      ];

  res.json({
    roleMode: resolvedRole,
    platform: selectedPlatform,
    subject,
    content,
    allPlatforms: platformContent,
    contentCalendar,
    source: 'goarts-social-engine',
  });
});

// GET /api/ai/subscription-plans - Role-aware premium subscription plans
router.get('/subscription-plans', (req, res) => {
  const caller = resolveOptionalUser(req);
  const requestedRole = req.query.role || (caller?.role === 'customer' ? 'customer' : 'artist');
  const catalog = getPlansForRole(requestedRole);

  res.json({
    roleScope: catalog.roleScope,
    plans: catalog.plans,
    artistPlans: catalog.artistPlans,
    customerPlans: catalog.customerPlans,
    revenueStreams: [
      { name: 'Booking Commission', description: '10–20% per confirmed booking (varies by artist plan)', icon: 'Commission' },
      { name: 'Role-Tailored Premium Plans', description: 'Dedicated Basic, Pro & Elite monthly subscriptions for both Artists & Event Organizers', icon: 'Subscription' },
      { name: 'Advertising Revenue', description: 'Targeted ads from music brands, audio equipment, event companies, and fashion brands', icon: 'Advertising' },
      { name: 'Sponsorship Revenue', description: 'Corporate-sponsored festivals, concerts, and cultural events', icon: 'Sponsorship' },
    ],
    source: 'goarts-pricing-engine',
  });
});

// ── AI Video Reel Generator (Elite Membership / Admin Only) ──
router.post('/video-reel/generate', authenticate, async (req, res) => {
  const sub = getUserSubscriptionState(req.user);
  if (!sub.isElite && !sub.isAdmin) {
    return res.status(403).json({
      error: `Elite ${sub.roleScope === 'customer' ? 'Concierge' : 'Artist'} Plan (₹9,999/month) is required to use AI Video Reel Generator.`,
      requiredPlan: 'elite',
      currentPlan: sub.planId,
      roleScope: sub.roleScope,
    });
  }
  const {
    artistName = 'Featured Performer',
    eventTitle = 'Live in Concert',
    genre = 'Live Music',
    vibe = 'Energetic Concert',
    targetDuration = 30, // seconds
    audioTrack = 'Upbeat Electronic & Acoustic Drop',
    roleMode,
  } = req.body;
  const resolvedRole = roleMode === 'customer' || req.user.role === 'customer' ? 'customer' : 'artist';

  recordAiExecution(req, 'video-reel', `AI Video Reel (${resolvedRole})`, `${artistName} — ${eventTitle}`);

  // Role-specific Storyboard and Shot Breakdown
  const storyboard = resolvedRole === 'customer' ? [
    {
      scene: 1,
      timestamp: '00:00 - 00:04',
      name: 'Event Invitation Hook & Venue Reveal',
      cameraMovement: 'Sweeping aerial drone pan into illuminated venue facade',
      visualAction: `Golden typographic reveal: "${eventTitle.toUpperCase()}" inviting guests for an exclusive evening featuring ${artistName}.`,
      overlayText: `YOU'RE INVITED · ${eventTitle.toUpperCase()}`,
      audioCue: 'Warm orchestral build & chime drop',
    },
    {
      scene: 2,
      timestamp: '00:04 - 00:14',
      name: 'Headliner Spotlight & Show Preview',
      cameraMovement: 'Quick-cut concert stage montage & artist entrance',
      visualAction: `Dynamic preview of ${artistName} performing ${genre} under synchronized spotlights.`,
      overlayText: `FEATURING ${artistName.toUpperCase()} · LIVE STAGE`,
      audioCue: 'Headline track rhythm drop',
    },
    {
      scene: 3,
      timestamp: '00:14 - 00:24',
      name: 'Celebration Atmosphere & Guest Experience',
      cameraMovement: 'Smooth gimbal glide across celebrating guests & dance floor',
      visualAction: 'Friends cheering, stage lights, confetti & VIP hospitality moments.',
      overlayText: 'UNFORGETTABLE NIGHT AWAITS',
      audioCue: 'Crowd chorus swell',
    },
    {
      scene: 4,
      timestamp: '00:24 - 00:30',
      name: 'RSVP, Date & Venue Lock Card',
      cameraMovement: 'Elegant slow pull-back with metallic seal',
      visualAction: 'Event date, venue directions & RSVP reminder powered by GoArts AI.',
      overlayText: `SAVE THE DATE · CURATED VIA GOARTS.AI`,
      audioCue: 'Clean fade-out chimes',
    },
  ] : [
    {
      scene: 1,
      timestamp: '00:00 - 00:04',
      name: 'Dynamic Hook & Artist Title Card',
      cameraMovement: 'Fast zoom-in with neon cinematic light streak',
      visualAction: `High-contrast silhouette portrait of ${artistName} transitioning into high-energy stage spotlight.`,
      overlayText: `${artistName.toUpperCase()} — LIVE EXPERIENCE`,
      audioCue: 'Heavy sub-bass riser & vocal snippet',
    },
    {
      scene: 2,
      timestamp: '00:04 - 00:14',
      name: 'Performance Climax & Solo Drop',
      cameraMovement: 'Circular tracking shot around performer / stage rig',
      visualAction: `Rapid-fire montage of live vocals, instrumentals, and ${genre} climax with stage sparks.`,
      overlayText: `UNSTOPPABLE STAGE POWER · ${genre.toUpperCase()}`,
      audioCue: 'Full beat drop & maximum crowd reverb',
    },
    {
      scene: 3,
      timestamp: '00:14 - 00:24',
      name: 'Crowd Reaction & Audience Telemetry',
      cameraMovement: 'Sweeping wide crane shot from audience view',
      visualAction: 'Fans with phone flashlights raised, singing along with standing ovation.',
      overlayText: 'VERIFIED CROWD ENGAGEMENT & ENCORES',
      audioCue: 'Cheering roar blended with driving synth harmony',
    },
    {
      scene: 4,
      timestamp: '00:24 - 00:30',
      name: 'Closing CTA & Instant Booking Card',
      cameraMovement: 'Smooth pull-back into branded card',
      visualAction: 'GoArts AI Verified Badge emblem stamp with instant quotation & escrow booking link.',
      overlayText: `BOOK ${artistName.toUpperCase()} ON GOARTS.AI`,
      audioCue: 'Fade out on signature audio logo chord',
    },
  ];

  res.json({
    success: true,
    reel: {
      id: newId(),
      roleMode: resolvedRole,
      title: resolvedRole === 'customer'
        ? `${eventTitle} — Official Event Teaser Reel (ft. ${artistName})`
        : `${artistName} — ${eventTitle} (Artist Promo Showreel)`,
      artistName,
      genre,
      vibe,
      duration: `${targetDuration}s`,
      aspectRatio: '9:16 (Vertical HD 1080x1920)',
      targetPlatforms: ['Instagram Reels', 'YouTube Shorts', 'TikTok', 'WhatsApp Status'],
      storyboard,
      audioSpecs: {
        track: audioTrack,
        bpm: 128,
        syncPoints: ['00:04 (Drop)', '00:14 (Chorus)', '00:24 (Outro)'],
      },
      exportSettings: {
        codec: 'H.264 / AAC',
        bitrate: '15 Mbps',
        resolution: '1080 x 1920 (Full HD)',
        frameRate: '60 FPS',
      },
      previewVideoUrl: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=800&q=80',
    },
    source: 'goarts-video-reel-engine',
  });
});

// ── Memberships: Request Subscription (Role-Scoped: Artist vs Customer) ──
// Bank transfer fallback: the member gives a reference and an admin checks it.
router.post('/memberships/request', authenticate, lockMembership, async (req, res) => {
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

// ── Artist AI Gig & Event Preparation Assistant ─────────────────
router.post('/gig-prep', authenticate, async (req, res) => {
  const { eventType = 'Wedding Sangeet', durationMinutes = 90, audienceVibe = 'High Energy', genre = 'Bollywood & Tollywood Live Fusion', venueType = 'Outdoor Banquet Lawn', specialRequests = '' } = req.body;

  recordAiExecution(req, 'gig-prep', 'Artist AI Gig Prep', `${eventType} (${durationMinutes} min · ${genre})`);

  const totalMins = Number(durationMinutes) || 90;
  const songCount = Math.max(6, Math.round(totalMins / 5));

  const plan = {
    eventType,
    durationMinutes: totalMins,
    audienceVibe,
    genre,
    venueType,
    specialRequests,
    curatedSetlist: [
      { order: 1, title: 'Atmospheric Intro & Grand Welcome Hook', duration: '4 min', energy: '70%', tempo: 'Mid-Tempo', cue: 'Stage entry with ambient pads & dramatic lighting drop' },
      { order: 2, title: 'Signature Opening Anthem / High-tempo Hit', duration: '5 min', energy: '88%', tempo: 'Upbeat (128 BPM)', cue: 'Dhol accent on drop; crowd standing invitation' },
      { order: 3, title: 'Classic Crowd-pleasing Fusion Medley', duration: '8 min', energy: '82%', tempo: 'Groovy', cue: 'Transition to acoustic keys & percussion bridge' },
      { order: 4, title: 'Emotional Ballad / Couple Special Dedication', duration: '6 min', energy: '65%', tempo: 'Soulful & Slow', cue: 'Warm amber spotlights; invite audience phone flashlights' },
      { order: 5, title: 'Anthemic Call-and-Response Segment', duration: '7 min', energy: '92%', tempo: 'Dance (132 BPM)', cue: 'Band breakdown; vocal chant with left vs right crowd competition' },
      { order: 6, title: 'Peak Dance Floor Banger (Mega Medley)', duration: '12 min', energy: '98%', tempo: 'Full Throttle', cue: 'Full dynamic sound blast; CO2 / haze machines if available' },
      { order: 7, title: 'High-Energy Climax & Grand Finale Encore', duration: '6 min', energy: '100%', tempo: 'Peak Euphoria', cue: 'All instruments crescendo; band introduction & closing bows' },
    ],
    stageRider: {
      audioChannels: [
        'Ch 1: Lead Vocal Microphone (Shure SM58 / Beta 58A Wireless)',
        'Ch 2: Backing Vocal / Instrumentalist Mic',
        'Ch 3-4: Stereo Keyboard / Synthesizer (2x Active DI Boxes)',
        'Ch 5: Acoustic / Electric Guitar DI (Stereo Processor)',
        'Ch 6-7: Percussion / Dholak / Octapad (Stereo Pair)',
        'Ch 8-11: Drum Kit / Bass / Backing Tracks (L & R Balanced)',
      ],
      monitoring: '2x In-Ear Monitor (IEM) wireless mixes + 2x Stage Wedge Monitors (Front L/R)',
      powerAndStaging: '230V clean spike-protected AC power feeds directly on stage riser (minimum 16x12 ft stage).',
      greenRoomHospitality: 'Secure air-conditioned green room, bottled mineral water, hot green tea/lemon, private mirror and charging docks.',
    },
    runOfShowTimeline: [
      { time: 'T - 3 Hours', task: 'Band & Sound Engineer Arrival; Stage Riser Placement & Cable Run' },
      { time: 'T - 2 Hours', task: 'Line Check & Drum/Instrument Tuning; IEM Frequency Calibration' },
      { time: 'T - 75 Mins', task: 'Full Dynamic Soundcheck with Host/FOH Engineer; Final Level Balancing' },
      { time: 'T - 30 Mins', task: 'Artist Green Room Hospitality; Vocal Warm-ups & Setlist Review with Client' },
      { time: 'T - 5 Mins', task: 'FOH Intro Audio Roll; Stage Emcee Artist Introduction' },
      { time: 'Showtime', task: `Live Performance Launch (${totalMins} minutes uninterrupted stage set)` },
      { time: 'Post-Show', task: 'Encore, Fan Photos & Meet-and-Greet with Event Host' },
    ],
    crowdEngagementTips: [
      'Learn the event VIP names (Bride/Groom or Corporate MD) and give a spontaneous shout-out before Song 3.',
      'Split the audience in two halves during the chorus call-and-response to ignite friendly singing competition.',
      'Step down to the stage apron or ramp during the ballad to create an intimate, memorable photo moment.',
      'Keep instrumental intermissions under 15 seconds to maintain unbroken dance floor momentum.',
    ],
  };

  res.json({ success: true, plan });
});

export default router;
