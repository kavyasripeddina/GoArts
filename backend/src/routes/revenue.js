// GoArts AI - Unique Revenue Streams Routes (Advertising Campaigns & Corporate Sponsorships)
import express from 'express';
import { db, newId, now, saveItem } from '../db/inMemoryDb.js';

const router = express.Router();

export const AD_BRAND_CATEGORIES = [
  'Music Brands',
  'Audio Equipment Companies',
  'Event Companies',
  'Fashion Brands',
];

export const SPONSORSHIP_TIERS = [
  { id: 'Title Sponsor', suggestedAmount: 500000, benefits: 'Headline festival naming rights, main stage branding & VIP hospitality' },
  { id: 'Co-Sponsor', suggestedAmount: 250000, benefits: 'Co-branding across event promotions, artist reels & ticket passes' },
  { id: 'Stage Partner', suggestedAmount: 100000, benefits: 'Stage backdrop branding & VIP green-room activation booth' },
];

const newestFirst = (a, b) => new Date(b.activatedAt || b.createdAt) - new Date(a.activatedAt || a.createdAt);
const pick = (item, keys) => Object.fromEntries(keys.map((key) => [key, item[key]]));

// GET /api/revenue/streams - Approved ads and sponsorships anyone may see.
// Company totals, amounts and contact details are for admins only: GET /api/admin/revenue-streams
router.get('/streams', (req, res) => {
  const active = (items) => (items || []).filter((item) => item.status === 'active').sort(newestFirst);
  res.json({
    activeAds: active(db.adCampaigns).map((ad) => pick(ad, ['id', 'brandName', 'brandCategory', 'title', 'tagline', 'placement', 'targetCity', 'ctaUrl'])),
    activeSponsorships: active(db.sponsorships).map((s) => pick(s, ['id', 'sponsorName', 'industry', 'eventTitle', 'tier', 'targetCity', 'benefits'])),
    brandCategories: AD_BRAND_CATEGORIES,
    sponsorshipTiers: SPONSORSHIP_TIERS,
  });
});

// POST /api/revenue/ads/request - Submit a Brand Advertising Campaign for Admin verification
router.post('/ads/request', async (req, res) => {
  const {
    brandName,
    brandCategory,
    title,
    tagline = '',
    placement = 'Homepage Spotlight',
    targetCity = 'Pan-India',
    amount,
    durationDays = 30,
    contactEmail,
    ctaUrl = '',
    paymentMethod = 'NetBanking',
    transactionRef,
  } = req.body;

  if (!brandName || !brandCategory || !title || !contactEmail) {
    return res.status(400).json({ error: 'brandName, brandCategory, title, and contactEmail are required.' });
  }

  if (!AD_BRAND_CATEGORIES.includes(brandCategory)) {
    return res.status(400).json({
      error: `brandCategory must be one of: ${AD_BRAND_CATEGORIES.join(', ')}`,
    });
  }

  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount < 5000) {
    return res.status(400).json({ error: 'Advertising campaign budget must be at least ₹5,000.' });
  }

  const campaign = {
    id: newId(),
    brandName: String(brandName).trim(),
    brandCategory,
    title: String(title).trim(),
    tagline: String(tagline).trim(),
    placement,
    targetCity: String(targetCity).trim() || 'Pan-India',
    amount: Math.round(numAmount),
    durationDays: Math.max(7, Math.min(365, Number(durationDays) || 30)),
    contactEmail: String(contactEmail).trim().toLowerCase(),
    ctaUrl: String(ctaUrl).trim(),
    paymentMethod,
    transactionRef: transactionRef ? String(transactionRef).trim() : `AD-${Date.now().toString(36).toUpperCase()}`,
    status: 'pending',
    adminNotes: '',
    requestedAt: now(),
    activatedAt: null,
    createdAt: now(),
    updatedAt: now(),
  };

  await saveItem('adCampaigns', campaign);

  // Notify Admins
  const admins = (db.users || []).filter((u) => u.role === 'admin');
  for (const admin of admins) {
    await saveItem('notifications', {
      id: newId(),
      userId: admin.id,
      type: 'ad_campaign_requested',
      message: `New Brand Ad Request: "${campaign.brandName}" (${campaign.brandCategory}) submitted ₹${campaign.amount.toLocaleString('en-IN')} campaign (${campaign.transactionRef}) for Admin review.`,
      isRead: false,
      createdAt: now(),
    });
  }

  res.status(201).json({
    success: true,
    message: `Advertising campaign submitted for "${campaign.brandName}". GoArts will review it and contact you about payment. Nothing is due now.`,
    campaign,
  });
});

// POST /api/revenue/sponsorships/request - Submit a Corporate Festival / Concert Sponsorship
router.post('/sponsorships/request', async (req, res) => {
  const {
    sponsorName,
    industry = 'Corporate Enterprise',
    eventTitle,
    tier = 'Title Sponsor',
    targetCity = 'Hyderabad',
    amount,
    contactEmail,
    benefits = '',
    paymentMethod = 'NetBanking',
    transactionRef,
  } = req.body;

  if (!sponsorName || !eventTitle || !contactEmail) {
    return res.status(400).json({ error: 'sponsorName, eventTitle, and contactEmail are required.' });
  }

  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount < 25000) {
    return res.status(400).json({ error: 'Sponsorship commitment must be at least ₹25,000.' });
  }

  const sponsorship = {
    id: newId(),
    sponsorName: String(sponsorName).trim(),
    industry: String(industry).trim(),
    eventTitle: String(eventTitle).trim(),
    tier,
    targetCity: String(targetCity).trim() || 'Hyderabad',
    amount: Math.round(numAmount),
    contactEmail: String(contactEmail).trim().toLowerCase(),
    benefits: String(benefits).trim() || 'Main stage branding, VIP hospitality & digital promotion',
    paymentMethod,
    transactionRef: transactionRef ? String(transactionRef).trim() : `SPON-${Date.now().toString(36).toUpperCase()}`,
    status: 'pending',
    adminNotes: '',
    requestedAt: now(),
    activatedAt: null,
    createdAt: now(),
    updatedAt: now(),
  };

  await saveItem('sponsorships', sponsorship);

  const admins = (db.users || []).filter((u) => u.role === 'admin');
  for (const admin of admins) {
    await saveItem('notifications', {
      id: newId(),
      userId: admin.id,
      type: 'sponsorship_requested',
      message: `New Sponsorship Proposal: "${sponsorship.sponsorName}" (${sponsorship.tier}) for "${sponsorship.eventTitle}" — ₹${sponsorship.amount.toLocaleString('en-IN')} (${sponsorship.transactionRef}).`,
      isRead: false,
      createdAt: now(),
    });
  }

  res.status(201).json({
    success: true,
    message: `Sponsorship proposal submitted for "${sponsorship.eventTitle}". GoArts will review it and contact you about payment. Nothing is due now.`,
    sponsorship,
  });
});

export default router;
