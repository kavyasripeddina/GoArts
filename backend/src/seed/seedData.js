// GoArts AI - Admin Account & Demo Seed Data
// Run with `npm run seed`. In production it only creates the admin account.
import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import env from '../config/env.js';
import { connectMongo, closeMongo } from '../db/mongo.js';
import { db, newId, now, clearDb, syncAllToMongo, loadAllFromMongo } from '../db/inMemoryDb.js';
import { computeArtistProfileScore } from '../core/platformStats.js';
import { createAdminUser, ensureAdminAccount, resolveAdminPassword, resolveDemoPassword } from './adminAccount.js';

const HASH_ROUNDS = 10;

// Demo artist images (using Unsplash for realistic demo)
const artistImages = {
  anirudh: 'https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?w=800&q=80',
  poorna: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=800&q=80',
  sidsriram: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&q=80',
  dsp: 'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?w=800&q=80',
  singer: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&q=80',
  singer2: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&q=80',
  singer3: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=400&q=80',
  band: 'https://images.unsplash.com/photo-1506157786151-b8491531f063?w=400&q=80',
  band2: 'https://images.unsplash.com/photo-1524368535928-5b5e00ddc76b?w=400&q=80',
  dj: 'https://images.unsplash.com/photo-1571266028243-e4733b0f0bb0?w=400&q=80',
  dj2: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&q=80',
  dancer: 'https://images.unsplash.com/photo-1547153760-18fc86324498?w=800&q=80',
  dancer2: 'https://images.unsplash.com/photo-1518834107812-67b0b7c58434?w=400&q=80',
  comedian: 'https://images.unsplash.com/photo-1527224538127-2104bb71c51b?w=400&q=80',
  classical: 'https://images.unsplash.com/photo-1555354140-fca0b5527f31?w=400&q=80',
  magician: 'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?w=400&q=80',
  cultural: 'https://images.unsplash.com/photo-1515023115689-589c33041d3c?w=400&q=80',
};

export async function seedDatabase(force = false) {
  if (process.env.NODE_ENV === 'production') {
    console.log('Production mode: Demo seeding is disabled.');
    return;
  }

  if (!force && db.users.some((u) => u.email === env.admin.email)) {
    console.log('📦 Database already seeded, skipping...');
    return;
  }

  // Keep the current admin's id and, when ADMIN_PASSWORD is not set, their password.
  // Resolved before anything is cleared, so a rejected password leaves the data alone.
  const existingAdmin = db.users.find((u) => u.email === env.admin.email);
  const adminPasswordHash =
    existingAdmin && !env.admin.password
      ? existingAdmin.password
      : await bcrypt.hash(resolveAdminPassword(), HASH_ROUNDS);
  const demoPasswordHash = await bcrypt.hash(resolveDemoPassword(), HASH_ROUNDS);

  // Preserve any user-created accounts, artists, bookings, and notifications
  const seedEmails = [
    env.admin.email, 'admin@goarts.ai', 'priya@example.com', 'rahul@example.com', 'anita@example.com',
    'kiran@example.com', 'deepa@example.com', 'anirudh.band@goarts.ai', 'poorna.dance@goarts.ai',
    'sidsriram.live@goarts.ai', 'dsp.live@goarts.ai', 'kavya@example.com', 'ravi.band@example.com',
    'arjun@example.com', 'djphantom@example.com', 'meera@example.com', 'vikram@example.com',
    'nataraj@example.com', 'aarav@example.com', 'sufi@example.com', 'raghav@example.com',
    'djmaya@example.com', 'lakshmi@example.com',
  ];
  const userAccounts = db.users.filter((u) => !seedEmails.includes(u.email?.toLowerCase()));
  const userArtists = db.artists.filter((a) => userAccounts.some((u) => u.id === a.userId));
  const userBookings = db.bookings.filter((b) => userAccounts.some((u) => u.id === b.customerId) || userArtists.some((a) => a.id === b.artistId));
  const userNotifs = db.notifications.filter((n) => userAccounts.some((u) => u.id === n.userId));
  const userMessages = db.messages.filter((m) => userBookings.some((b) => b.id === m.bookingId));
  const userPayments = db.payments.filter((p) => userBookings.some((b) => b.id === p.bookingId));
  const userReviews = (db.reviews || []).filter((r) => userBookings.some((b) => b.id === r.bookingId) || userAccounts.some((u) => u.id === r.customerId));
  const userEvents = (db.events || []).filter((e) => userAccounts.some((u) => u.id === e.customerId));
  const userProposals = (db.proposals || []).filter((p) => userEvents.some((e) => e.id === p.eventId) || userArtists.some((a) => a.id === p.artistId));
  const userMemberships = (db.memberships || []).filter((m) => userAccounts.some((u) => u.id === m.userId));
  const userAdCampaigns = [...(db.adCampaigns || [])];
  const userSponsorships = [...(db.sponsorships || [])];
  const userVerifications = (db.verifications || []).filter((v) => userAccounts.some((u) => u.id === v.userId) || userArtists.some((a) => a.id === v.artistId));

  clearDb();

  // Restore preserved user records
  for (const u of userAccounts) db.users.push(u);
  for (const a of userArtists) db.artists.push(a);
  for (const b of userBookings) db.bookings.push(b);
  for (const n of userNotifs) db.notifications.push(n);
  for (const m of userMessages) db.messages.push(m);
  for (const p of userPayments) db.payments.push(p);
  for (const r of userReviews) db.reviews.push(r);
  for (const e of userEvents) db.events.push(e);
  for (const p of userProposals) db.proposals.push(p);
  for (const m of userMemberships) db.memberships.push(m);
  for (const ad of userAdCampaigns) db.adCampaigns.push(ad);
  for (const sp of userSponsorships) db.sponsorships.push(sp);
  for (const v of userVerifications) db.verifications.push(v);

  console.log('🌱 Seeding GoArts AI database with realtime artists (Anirudh Band, Poorna Dance Troupe, Sid Sriram)...');

  // ── Admin ──────────────────────────────────────────────────
  const adminId = existingAdmin?.id || newId();
  db.users.push(createAdminUser(adminId, adminPasswordHash));

  // ── Demo Customers ─────────────────────────────────────────
  const customers = [
    { name: 'Priya Sharma', email: 'priya@example.com', phone: '+91-9876543210', city: 'Hyderabad' },
    { name: 'Rahul Verma', email: 'rahul@example.com', phone: '+91-9876543211', city: 'Bengaluru' },
    { name: 'Anita Reddy', email: 'anita@example.com', phone: '+91-9876543212', city: 'Chennai' },
    { name: 'Kiran Patel', email: 'kiran@example.com', phone: '+91-9876543213', city: 'Mumbai' },
    { name: 'Deepa Nair', email: 'deepa@example.com', phone: '+91-9876543214', city: 'Delhi' },
  ];

  const customerIds = [];
  for (const c of customers) {
    const cId = newId();
    customerIds.push(cId);
    db.users.push({
      id: cId,
      email: c.email,
      password: demoPasswordHash,
      role: 'customer',
      name: c.name,
      phone: c.phone,
      city: c.city,
      isActive: true,
      isVerified: true,
      createdAt: now(),
      updatedAt: now(),
    });
  }

  // ── Demo Artists ───────────────────────────────────────────
  const artistDefs = [
    {
      name: 'Anirudh Ravichander',
      email: 'anirudh.band@goarts.ai',
      displayName: 'The Anirudh Band - Rockstar Live Experience',
      bio: 'Sensation of modern Indian cinema music. Full live concert arena band delivering electrifying rock, pop, and chart-topping anthems with world-class lighting & sound production.',
      category: 'Band',
      genres: ['Rock', 'Pop', 'Film Score', 'Electronic'],
      languages: ['Tamil', 'Telugu', 'Hindi', 'English'],
      city: 'Chennai',
      startingPrice: 1800000,
      rating: 4.98,
      reviewCount: 342,
      image: artistImages.anirudh,
      verified: true,
      featured: true,
      eventTypes: ['Concert', 'College Festival', 'Arena Tour', 'Mega Wedding'],
      audienceSize: '1000-50000',
      experience: 12,
      tags: ['Anirudh', 'Rockstar', 'Arena Live', 'Concert Headliner'],
    },
    {
      name: 'Poorna Dance Ensemble',
      email: 'poorna.dance@goarts.ai',
      displayName: 'Poorna Dance Troupe - Cinematic & Classical Fusion',
      bio: 'South India’s premier celebrity performance troupe led by renowned choreographer Poorna. Masterful synthesis of Kuchipudi, contemporary acrobatics, and high-energy cinematic choreography.',
      category: 'Dancer',
      genres: ['Kuchipudi Fusion', 'Cinematic Dance', 'Contemporary', 'Semi-Classical'],
      languages: ['Telugu', 'Hindi', 'English', 'Tamil'],
      city: 'Hyderabad',
      startingPrice: 150000,
      rating: 4.95,
      reviewCount: 198,
      image: artistImages.poorna,
      verified: true,
      featured: true,
      eventTypes: ['Wedding', 'Award Ceremony', 'Corporate Gala', 'Cultural Event'],
      audienceSize: '100-10000',
      experience: 14,
      tags: ['Poorna Dance', 'Cinematic Fusion', 'Kuchipudi', 'Celebrity Troupe'],
    },
    {
      name: 'Sid Sriram',
      email: 'sidsriram.live@goarts.ai',
      displayName: 'Sid Sriram - Soul & Carnatic Live',
      bio: 'Grammy-recognized, global touring artist fusing traditional South Indian Carnatic music with modern soul, R&B, and playback melodies that evoke goosebumps in every listener.',
      category: 'Singer',
      genres: ['Carnatic', 'Soul', 'Indie', 'Playback Melodies'],
      languages: ['Telugu', 'Tamil', 'Malayalam', 'English'],
      city: 'Hyderabad',
      startingPrice: 850000,
      rating: 4.96,
      reviewCount: 412,
      image: artistImages.sidsriram,
      verified: true,
      featured: true,
      eventTypes: ['Concert', 'Premium Wedding', 'College Festival', 'Cultural Event'],
      audienceSize: '200-15000',
      experience: 11,
      tags: ['Sid Sriram', 'Soul Vocalist', 'Carnatic Live', 'Playback Star'],
    },
    {
      name: 'Devi Sri Prasad (DSP)',
      email: 'dsp.live@goarts.ai',
      displayName: 'DSP Live Arena Band - Rockstar Devi Sri Prasad',
      bio: 'The undisputed king of high-voltage musical entertainment. 18-piece live arena band featuring explosive drums, mass beats, and unmatched crowd engagement across India and worldwide.',
      category: 'Band',
      genres: ['Commercial Pop', 'Folk Rock', 'Mass Beats', 'High Voltage'],
      languages: ['Telugu', 'Tamil', 'Hindi'],
      city: 'Hyderabad',
      startingPrice: 1400000,
      rating: 4.92,
      reviewCount: 280,
      image: artistImages.dsp,
      verified: true,
      featured: true,
      eventTypes: ['Concert', 'Arena Show', 'Celebrity Wedding', 'Sangeet Mega Night'],
      audienceSize: '500-40000',
      experience: 16,
      tags: ['DSP', 'Devi Sri Prasad', 'Mass Energy', 'Live Arena Band'],
    },
    {
      name: 'Arjun Mehta',
      email: 'arjun@example.com',
      displayName: 'Arjun Mehta - Bollywood Vocalist',
      bio: 'Award-winning Bollywood playback singer with 15 years of stage experience. Has performed at 500+ weddings and corporate events across India.',
      category: 'Singer',
      serviceType: 'Solo Singer',
      genres: ['Bollywood', 'Ghazal', 'Sufi'],
      languages: ['Hindi', 'Urdu', 'Punjabi'],
      city: 'Hyderabad',
      startingPrice: 25000,
      rating: 4.8,
      reviewCount: 124,
      image: artistImages.singer,
      verified: true,
      featured: true,
      eventTypes: ['Wedding', 'Corporate Event', 'Concert'],
      audienceSize: '50-5000',
      experience: 15,
      tags: ['Bollywood', 'Live Music', 'Stage Performance'],
    },
    {
      name: 'Kavya Krishnan',
      email: 'kavya@example.com',
      displayName: 'Kavya Krishnan - Carnatic Fusion',
      bio: 'Classical Carnatic vocalist trained at Chennai Music Academy. Blends classical tradition with contemporary fusion for diverse audiences.',
      category: 'Singer',
      serviceType: 'Solo Singer',
      genres: ['Carnatic', 'Classical', 'Fusion'],
      languages: ['Telugu', 'Tamil', 'Kannada', 'Sanskrit'],
      city: 'Chennai',
      startingPrice: 20000,
      rating: 4.9,
      reviewCount: 89,
      image: artistImages.singer2,
      verified: true,
      featured: true,
      eventTypes: ['Cultural Event', 'Concert', 'College Festival'],
      audienceSize: '100-2000',
      experience: 12,
      tags: ['Carnatic', 'Classical', 'Fusion'],
    },
    {
      name: 'Ravi & The Rhythm Collective',
      email: 'ravi.band@example.com',
      displayName: 'Ravi & The Rhythm Collective',
      bio: 'A 6-piece band specializing in Bollywood hits, retro classics, and original compositions. High energy performances for weddings and corporate events.',
      category: 'Band',
      genres: ['Bollywood', 'Retro', 'Pop', 'Rock'],
      languages: ['Hindi', 'English', 'Punjabi'],
      city: 'Mumbai',
      startingPrice: 120000,
      rating: 4.7,
      reviewCount: 67,
      image: artistImages.band,
      verified: true,
      featured: true,
      eventTypes: ['Wedding', 'Corporate Event', 'Hotel Event'],
      audienceSize: '100-10000',
      experience: 10,
      tags: ['Live Band', 'Bollywood', 'Corporate'],
    },
    {
      name: 'DJ Phantom',
      email: 'djphantom@example.com',
      displayName: 'DJ Phantom - Electronic Music Artist',
      bio: 'Internationally trained DJ with residencies at top clubs in Goa, Mumbai, and Bengaluru. Specializes in EDM, house, and Bollywood mashups.',
      category: 'DJ',
      genres: ['EDM', 'House', 'Techno', 'Bollywood Mashup'],
      languages: ['Hindi', 'English'],
      city: 'Bengaluru',
      startingPrice: 55000,
      rating: 4.6,
      reviewCount: 156,
      image: artistImages.dj,
      verified: true,
      featured: true,
      eventTypes: ['College Festival', 'Corporate Event', 'Night Club', 'Private Party'],
      audienceSize: '200-50000',
      experience: 8,
      tags: ['DJ', 'EDM', 'Electronic', 'Club'],
    },
    {
      name: 'Meera Dance Academy',
      email: 'meera@example.com',
      displayName: 'Meera Dance Academy - Bharatanatyam',
      bio: 'Premier Bharatanatyam troupe with 20+ trained dancers. Stunning classical and contemporary dance performances for all occasions.',
      category: 'Dancer',
      genres: ['Bharatanatyam', 'Classical', 'Contemporary'],
      languages: ['Tamil', 'Telugu', 'Kannada'],
      city: 'Chennai',
      startingPrice: 60000,
      rating: 4.9,
      reviewCount: 78,
      image: artistImages.dancer,
      verified: true,
      featured: false,
      eventTypes: ['Cultural Event', 'Wedding', 'Government Event', 'Concert'],
      audienceSize: '100-5000',
      experience: 20,
      tags: ['Bharatanatyam', 'Classical Dance', 'Troupe'],
    },
    {
      name: 'Vikram Sharma Comedy',
      email: 'vikram@example.com',
      displayName: 'Vikram Sharma - Stand-up Comedian',
      bio: 'Featured on Comedy Premium League and Amazon MiniTV. Razor-sharp wit with clean corporate humor and crowd interaction.',
      category: 'Comedian',
      genres: ['Stand-up', 'Corporate Comedy', 'Observational'],
      languages: ['Hindi', 'English', 'Hinglish'],
      city: 'Delhi',
      startingPrice: 80000,
      rating: 4.7,
      reviewCount: 203,
      image: artistImages.comedian,
      verified: true,
      featured: true,
      eventTypes: ['Corporate Event', 'College Festival', 'Private Party', 'Brand Launch'],
      audienceSize: '50-3000',
      experience: 9,
      tags: ['Comedy', 'Stand-up', 'Corporate'],
    },
    {
      name: 'Sufi Strings Ensemble',
      email: 'sufi@example.com',
      displayName: 'Sufi Strings Ensemble',
      bio: 'Soulful Sufi music collective featuring tabla, sarangi, and vocals. Creates an ethereal atmosphere perfect for weddings and spiritual events.',
      category: 'Band',
      genres: ['Sufi', 'Qawwali', 'Folk'],
      languages: ['Urdu', 'Hindi', 'Punjabi'],
      city: 'Hyderabad',
      startingPrice: 75000,
      rating: 4.8,
      reviewCount: 45,
      image: artistImages.band2,
      verified: true,
      featured: false,
      eventTypes: ['Wedding', 'Cultural Event', 'Hotel Event'],
      audienceSize: '50-2000',
      experience: 18,
      tags: ['Sufi', 'Qawwali', 'Live Music'],
    },
    {
      name: 'Nataraj Cultural Troupe',
      email: 'nataraj@example.com',
      displayName: 'Nataraj Cultural Troupe',
      bio: 'Multi-disciplinary cultural performance group showcasing folk dances from Andhra Pradesh, Telangana, and Tamil Nadu. Government certified.',
      category: 'Cultural Troupe',
      genres: ['Folk Dance', 'Classical', 'Cultural'],
      languages: ['Telugu', 'Tamil', 'Kannada'],
      city: 'Hyderabad',
      startingPrice: 90000,
      rating: 4.6,
      reviewCount: 33,
      image: artistImages.cultural,
      verified: true,
      featured: false,
      eventTypes: ['Government Event', 'Cultural Event', 'Corporate Event', 'College Festival'],
      audienceSize: '500-20000',
      experience: 25,
      tags: ['Folk Dance', 'Cultural', 'Government'],
    },
    {
      name: 'DJ Maya',
      email: 'djmaya@example.com',
      displayName: 'DJ Maya - Bollywood Beats Queen',
      bio: 'South India\'s premier female DJ specializing in wedding soundscapes, sangeet nights, and high-octane dance floors.',
      category: 'DJ',
      genres: ['Bollywood', 'Sangeet', 'Item Songs', 'Retro'],
      languages: ['Hindi', 'Telugu', 'Tamil'],
      city: 'Hyderabad',
      startingPrice: 40000,
      rating: 4.8,
      reviewCount: 201,
      image: artistImages.dj2,
      verified: true,
      featured: true,
      eventTypes: ['Wedding', 'Sangeet', 'Private Party', 'Hotel Event'],
      audienceSize: '50-5000',
      experience: 7,
      tags: ['DJ', 'Wedding', 'Bollywood', 'Sangeet'],
    },
    {
      name: 'Aarav The Illusionist',
      email: 'aarav@example.com',
      displayName: 'Aarav The Illusionist',
      bio: 'India\'s youngest master illusionist. Stage magic, close-up magic, and mind-bending mentalism for corporate and private events.',
      category: 'Magician',
      genres: ['Stage Magic', 'Close-up Magic', 'Mentalism'],
      languages: ['Hindi', 'English', 'Telugu'],
      city: 'Bengaluru',
      startingPrice: 30000,
      rating: 4.5,
      reviewCount: 89,
      image: artistImages.magician,
      verified: false,
      featured: false,
      eventTypes: ['Corporate Event', 'Birthday Party', 'Brand Launch', 'College Festival'],
      audienceSize: '20-2000',
      experience: 6,
      tags: ['Magic', 'Illusion', 'Mentalism'],
    },
    {
      name: 'Lakshmi Navratri Dancers',
      email: 'lakshmi@example.com',
      displayName: 'Lakshmi Navratri Dancers',
      bio: 'Vibrant Garba and Dandiya dance troupe bringing the spirit of Gujarat to every celebration. Costume-change performances available.',
      category: 'Dancer',
      genres: ['Garba', 'Dandiya', 'Folk Dance'],
      languages: ['Gujarati', 'Hindi', 'English'],
      city: 'Mumbai',
      startingPrice: 50000,
      rating: 4.7,
      reviewCount: 112,
      image: artistImages.dancer2,
      verified: true,
      featured: false,
      eventTypes: ['Wedding', 'Navratri Event', 'Cultural Event', 'Corporate Event'],
      audienceSize: '100-5000',
      experience: 14,
      tags: ['Garba', 'Dandiya', 'Folk Dance'],
    },
    {
      name: 'Sitar Maestro Raghav',
      email: 'raghav@example.com',
      displayName: 'Pandit Raghav Kumar - Sitar',
      bio: 'Disciple of the Imdadkhani gharana. Breathtaking sitar recitals for concert halls, hotel events, and intimate gatherings.',
      category: 'Instrumentalist',
      genres: ['Hindustani Classical', 'Ragas', 'Fusion'],
      languages: ['Hindi', 'English'],
      city: 'Delhi',
      startingPrice: 55000,
      rating: 4.9,
      reviewCount: 41,
      image: artistImages.classical,
      verified: true,
      featured: false,
      eventTypes: ['Concert', 'Hotel Event', 'Cultural Event', 'Corporate Event'],
      audienceSize: '20-1000',
      experience: 22,
      tags: ['Classical', 'Sitar', 'Hindustani'],
    },
  ];

  const artistUserIds = [];
  const artistIds = [];

  for (const a of artistDefs) {
    const userId = newId();
    artistUserIds.push(userId);
    db.users.push({
      id: userId,
      email: a.email,
      password: demoPasswordHash,
      role: 'artist',
      name: a.name,
      phone: `+91-98765${Math.floor(10000 + Math.random() * 90000)}`,
      isActive: true,
      isVerified: true,
      createdAt: new Date(Date.now() - Math.random() * 90 * 86400000).toISOString(),
      updatedAt: now(),
    });

    const artistId = newId();
    artistIds.push(artistId);

    const isEstablished = ['The Anirudh Band - Rockstar Live Experience', 'Poorna Dance Troupe - Cinematic & Classical Fusion', 'Sid Sriram - Soul & Carnatic Live', 'DSP Live Arena Band - Rockstar Devi Sri Prasad'].includes(a.displayName);
    const artistTier = isEstablished ? 'established' : 'emerging';
    const verificationStatus = isEstablished ? 'celebrity_verified' : (a.verified ? 'verified' : 'unverified');

    const evaluationMetrics = isEstablished
      ? {
          identityScore: 100,
          recognition: 'National & Film Industry Recognized / Chart Headliner',
          officialPresence: {
            verifiedSocial: true,
            instagram: `@${a.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
            spotify: 'Verified Artist Profile (5M+ Monthly Listeners)',
            streamsCount: '50M+ Verified Plays',
          },
          performanceScale: 'Arena Concerts & Stadium Tours (1,000 - 50,000 capacity)',
          pastPerformances: '500+ Headline Shows & Mega Festivals Worldwide',
          popularityIndex: 99,
        }
      : {
          talentScore: 0,
          audienceEngagement: 0,
          repertoireBreadth: 'Multi-genre (Live Vocals, Acoustic, Covers & Fusion)',
          skillLevel: 'Performing Artist & Stage Musician',
          liveGigsCount: 0,
          reviewScore: 0,
          portfolioReels: ['Live Stage Performance Reel', 'Acoustic Studio Session'],
        };

    const artistRecord = {
      id: artistId,
      userId,
      displayName: a.displayName,
      bio: a.bio,
      category: a.category,
      artistTier,
      verificationStatus,
      evaluationMetrics,
      genres: a.genres,
      languages: a.languages,
      city: a.city,
      startingPrice: a.startingPrice,
      rating: 0,
      reviewCount: 0,
      image: a.image,
      images: [a.image],
      verified: a.verified,
      featured: a.featured,
      status: 'approved',
      eventTypes: a.eventTypes,
      audienceSize: a.audienceSize,
      experience: a.experience,
      tags: a.tags,
      profileScore: 0,
      totalBookings: 0,
      completedBookings: 0,
      cancelledBookings: 0,
      responseRate: 0,
      socialLinks: { instagram: `@${a.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`, youtube: '', facebook: '' },
      technicalRequirements: 'PA system, stage lighting, green room.',
      packages: [
        { name: 'Standard', price: a.startingPrice, duration: '2 hours', description: 'Standard performance package' },
        { name: 'Premium', price: Math.round(a.startingPrice * 1.6), duration: '4 hours', description: 'Extended premium performance with soundcheck' },
      ],
      createdAt: new Date(Date.now() - ((artistIds.length % 6) + 1) * 15 * 86400000).toISOString(),
      updatedAt: now(),
      // Availability
      unavailableDates: [],
    };
    artistRecord.profileScore = computeArtistProfileScore(artistRecord);
    db.artists.push(artistRecord);
  }

  // ── Authentic Live Counters (Zero Synthetic Bookings, Payments, or Fake Reviews) ──
  // Synchronize artist counters strictly from genuine live database bookings & reviews
  db.artists.forEach((artist) => {
    const artBookings = db.bookings.filter((b) => b.artistId === artist.id);
    const artReviews = db.reviews.filter((r) => r.artistId === artist.id && r.isPublished);
    artist.totalBookings = artBookings.length;
    artist.completedBookings = artBookings.filter((b) => b.status === 'completed').length;
    artist.cancelledBookings = artBookings.filter((b) => ['cancelled', 'declined'].includes(b.status)).length;
    artist.reviewCount = artReviews.length;
    artist.rating = artReviews.length > 0
      ? Number((artReviews.reduce((s, r) => s + r.rating, 0) / artReviews.length).toFixed(1))
      : 0;
    artist.responseRate = artBookings.length > 0
      ? Math.round((artBookings.filter((b) => b.status !== 'requested').length / artBookings.length) * 100)
      : 0;
    if (artist.artistTier !== 'established' && artist.evaluationMetrics) {
      artist.evaluationMetrics.liveGigsCount = artist.completedBookings;
      artist.evaluationMetrics.reviewScore = artist.rating;
    }
  });

  // Set Aadhaar / Govt ID Verified status on seed users & artists
  db.users.forEach((u) => {
    u.aadhaarVerified = true;
    u.aadhaarData = {
      idType: 'Aadhaar (UIDAI)',
      legalName: u.name,
      maskedNumber: `XXXX-XXXX-${Math.floor(1000 + Math.random() * 9000)}`,
      verifiedAt: now(),
    };
  });

  db.artists.forEach((a) => {
    a.aadhaarVerified = true;
    a.verified = true;
    a.aadhaarData = {
      idType: 'Aadhaar (UIDAI)',
      legalName: a.displayName,
      maskedNumber: `XXXX-XXXX-${Math.floor(1000 + Math.random() * 9000)}`,
      verifiedAt: now(),
    };
  });

  console.log(`✅ Seeded (Zero Fake Financials): ${db.users.length} users, ${db.artists.length} artists, ${db.bookings.length} live bookings, ${db.events.length} open events, ${db.reviews.length} reviews`);
  await syncAllToMongo();
  console.log('🍃 All seed data synchronized to MongoDB Compass!');
}

// ── `npm run seed` ───────────────────────────────────────────
async function runSeed() {
  const resetPassword = process.argv.includes('--reset-password');
  // Refuse before connecting when the configured password is missing or unsafe.
  if (env.isProd || resetPassword) resolveAdminPassword({ required: true });

  if (!(await connectMongo())) throw new Error('Could not connect to MongoDB.');
  await loadAllFromMongo();

  if (!env.isProd) await seedDatabase(false);
  await ensureAdminAccount({ resetPassword });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSeed()
    .catch((err) => {
      console.error(`❌ Seed stopped: ${err.message}`);
      process.exitCode = 1;
    })
    .finally(closeMongo);
}
