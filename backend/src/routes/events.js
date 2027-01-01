// GoArts AI - Open Events & Gig Board Routes (Customers post events; artists pitch)
import express from 'express';
import { db, newId, now, saveItem, updateById, deleteById } from '../db/inMemoryDb.js';
import { getArtistSubscriptionState, getUserSubscriptionState } from '../core/subscriptionAccess.js';
import { getArtistLimitBlock, getCustomerLimitBlock } from '../core/planUsage.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { isArtistIdVerified } from '../core/verification.js';
import { lockGig } from '../core/locks.js';
import { notify, inr } from '../core/notify.js';
import {
  artistOf, canReopenBooked, isAdminUser, isPastDate, isRealDate, optionalUser, presentGig,
} from '../core/gigs.js';

const router = express.Router();

const MAX_AMOUNT = 1_000_000_000;
const MAX_TEXT = 2000;
const text = (value, max = MAX_TEXT) => String(value ?? '').trim().slice(0, max);
const findGig = (id) => (db.events || []).find((e) => e.id === id);
const pitchesFor = (gigId, status) =>
  (db.proposals || []).filter((p) => p.eventId === gigId && (!status || p.status === status));
const byNewest = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);
const isOwnerOrAdmin = (gig, user) => gig.customerId === user.id || isAdminUser(user);

/** A plain positive amount, or null. Accepts "50,000" and "₹50000", never "-500". */
const parseAmount = (value) => {
  const clean = String(value ?? '').replace(/[₹,\s]/g, '');
  const amount = Number(clean);
  return clean && Number.isFinite(amount) && amount >= 1 && amount <= MAX_AMOUNT ? Math.round(amount) : null;
};

const notifyArtist = (proposal, type, message, link = '/events?tab=my_pitches') => {
  const artist = db.artists.find((a) => a.id === proposal.artistId);
  return notify(artist?.userId, type, message, { link });
};

// GET /api/events - Browse open gigs (Admins with includeAll=true see all statuses)
router.get('/', (req, res) => {
  const { category, city, minBudget, maxBudget, search, includeAll } = req.query;
  const viewer = optionalUser(req);
  const seesAll = includeAll === 'true' && isAdminUser(viewer);

  let list = (db.events || []).filter((e) => seesAll || (e.status === 'open' && !isPastDate(e.eventDate)));

  if (category && category !== 'All') {
    const wanted = String(category).toLowerCase();
    list = list.filter((e) => (e.category || '').toLowerCase() === wanted);
  }
  if (city) {
    const wanted = String(city).toLowerCase();
    list = list.filter((e) => (e.city || '').toLowerCase().includes(wanted));
  }
  if (minBudget) list = list.filter((e) => e.budget >= Number(minBudget));
  if (maxBudget) list = list.filter((e) => e.budget <= Number(maxBudget));
  if (search) {
    const q = String(search).toLowerCase();
    list = list.filter((e) => [e.title, e.description, e.category].some((v) => (v || '').toLowerCase().includes(q)));
  }

  res.json({ events: list.sort(byNewest).map((e) => presentGig(e, viewer)) });
});

// GET /api/events/my - User's own posted events
router.get('/my', authenticate, (req, res) => {
  const mine = (db.events || []).filter((e) => e.customerId === req.user.id).sort(byNewest);
  res.json({ events: mine.map((e) => presentGig(e, req.user)) });
});

// GET /api/events/my-pitches - Every gig this artist has pitched for, whatever its status now
router.get('/my-pitches', authenticate, requireRole('artist'), (req, res) => {
  const artist = artistOf(req.user);
  const pitches = artist ? (db.proposals || []).filter((p) => p.artistId === artist.id && p.status !== 'withdrawn') : [];
  const gigs = pitches.sort(byNewest).map((p) => findGig(p.eventId)).filter(Boolean);
  res.json({ events: gigs.map((e) => presentGig(e, req.user)) });
});

// POST /api/events - Create an open event gig posting
router.post('/', authenticate, async (req, res) => {
  if (req.user.role === 'artist') {
    return res.status(403).json({ error: 'Gigs are posted from a customer account. Artists can pitch for open gigs.' });
  }
  if (!isAdminUser(req.user) && !req.user.aadhaarVerified) {
    return res.status(403).json({
      error: 'Identity Verification Required: Verify your Aadhaar / Government ID and obtain Admin approval before posting event gigs.',
      code: 'CUSTOMER_KYC_REQUIRED',
    });
  }
  const limitBlock = getCustomerLimitBlock(req.user, 'gig');
  if (limitBlock) return res.status(429).json({ error: limitBlock, code: 'PLAN_LIMIT' });

  const { category, city, venue, budget, description, audienceSize, duration } = req.body;
  const title = text(req.body.title, 150);
  const eventDate = text(req.body.eventDate, 10);

  if (!title) return res.status(400).json({ error: 'Event title / requirement is required.' });
  if (!text(category) || category === '__custom__') {
    return res.status(400).json({ error: 'Performer category is required.' });
  }
  if (!eventDate) return res.status(400).json({ error: 'Event date is required.' });
  if (!isRealDate(eventDate)) return res.status(400).json({ error: 'Please choose a valid event date.' });
  if (isPastDate(eventDate)) return res.status(400).json({ error: 'The event date has already passed. Please choose a future date.' });

  const amount = parseAmount(budget);
  if (!amount) return res.status(400).json({ error: 'Please provide a valid numeric budget in ₹.' });

  const resolvedCity = text(city, 80) || text(req.user.city, 80) || 'Hyderabad';
  const wholeNumber = (value, fallback) => parseInt(String(value ?? '').replace(/[^0-9]/g, ''), 10) || fallback;
  const event = {
    id: newId(),
    customerId: req.user.id,
    title,
    category: text(category, 60),
    eventDate,
    city: resolvedCity === '__custom__' ? 'Custom City' : resolvedCity,
    venue: text(venue, 200) || 'To be decided',
    budget: amount,
    description: text(description),
    audienceSize: wholeNumber(audienceSize, 100),
    duration: wholeNumber(duration, 3),
    status: 'open', // 'open' | 'paused' | 'booked' | 'closed' | 'cancelled'
    acceptedProposalId: null,
    bookingId: null,
    createdAt: now(),
    updatedAt: now(),
  };

  await saveItem('events', event);

  const wanted = event.category.toLowerCase();
  const matching = (db.artists || []).filter((a) => {
    const own = (a.category || '').toLowerCase();
    return own && a.status === 'approved' && (own.includes(wanted) || wanted.includes(own));
  });
  // Elite artists hear first, then Pro, and both always hear. Free and Basic artists share five
  // places, unless the customer's own plan (Pro or Elite) alerts everyone.
  const alertEveryone = getUserSubscriptionState(req.user).isPro;
  const rank = (sub) => (sub.isElite ? 2 : sub.isPro ? 1 : 0);
  const ranked = matching
    .map((a) => ({ a, rank: rank(getArtistSubscriptionState(a)) }))
    .sort((x, y) => y.rank - x.rank);
  const standard = ranked.filter((x) => x.rank === 0).slice(0, alertEveryone ? undefined : 5);
  const alerted = [...ranked.filter((x) => x.rank > 0), ...standard].map((x) => x.a);
  for (const a of alerted) await notify(
    a.userId,
    'new_open_gig',
    `New Event Gig Alert: "${event.title}" in ${event.city} for ${event.category}. Budget: ${inr(event.budget)}. Apply now!`,
    { link: `/events?gig=${event.id}` }
  );

  res.status(201).json({ event: presentGig(event, req.user) });
});

// GET /api/events/:id - Get specific event details
router.get('/:id', (req, res) => {
  const viewer = optionalUser(req);
  const event = findGig(req.params.id);
  const artist = artistOf(viewer);
  const isPublic = event?.status === 'open' && !isPastDate(event.eventDate);
  const isInvolved = event && viewer
    && (isOwnerOrAdmin(event, viewer) || (artist && pitchesFor(event.id).some((p) => p.artistId === artist.id)));
  if (!isPublic && !isInvolved) return res.status(404).json({ error: 'This gig is no longer open.' });
  res.json({ event: presentGig(event, viewer) });
});

// POST /api/events/:id/proposals - Artist pitches to perform at the event
router.post('/:id/proposals', authenticate, requireRole('artist'), lockGig, async (req, res) => {
  const event = findGig(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  if (event.status !== 'open' || isPastDate(event.eventDate)) {
    return res.status(400).json({ error: 'This event gig is no longer accepting proposals.' });
  }

  const artist = artistOf(req.user);
  if (!artist) return res.status(404).json({ error: 'Artist profile not found.' });

  if (!isArtistIdVerified(artist)) {
    return res.status(403).json({
      error: 'Identity Verification Required: Verify your Aadhaar / Government ID and obtain Admin approval before pitching for gigs.',
      code: 'ARTIST_KYC_REQUIRED',
    });
  }

  const limit = getArtistLimitBlock(artist);
  if (limit) {
    return res.status(429).json({
      error: `You have reached the ${limit.limit} bookings a month in your ${limit.planName} plan, so you can't pitch for more gigs this month. Pro and Elite are unlimited.`,
      code: 'PLAN_LIMIT',
    });
  }

  const existing = pitchesFor(event.id).find((p) => p.artistId === artist.id && p.status !== 'withdrawn');
  if (existing) return res.status(409).json({ error: 'You have already submitted a proposal for this event.' });

  const { quoteAmount, pitchMessage, artistLocation } = req.body;
  const amount = parseAmount(quoteAmount);
  if (!amount) return res.status(400).json({ error: 'Please enter a valid quote amount in ₹.' });

  const proposal = {
    id: newId(),
    eventId: event.id,
    artistId: artist.id,
    quoteAmount: amount,
    pitchMessage: text(pitchMessage) || 'Hi, I am thrilled to perform at your event! You can check my profile and ratings.',
    artistLocation: text(artistLocation, 200) || artist.city || '',
    status: 'pending', // 'pending' | 'accepted' | 'declined' | 'not_selected' | 'withdrawn'
    createdAt: now(),
  };
  await saveItem('proposals', proposal);

  await notify(
    event.customerId,
    'new_gig_proposal',
    `New Artist Pitch: ${artist.displayName} applied to perform at "${event.title}" for ${inr(amount)}!`,
    { link: `/events?tab=my_events&pitches=${event.id}` }
  );

  res.status(201).json({ proposal, message: 'Proposal submitted successfully!' });
});

// DELETE /api/events/:id/proposals/mine - Artist withdraws a pitch nobody has accepted yet
router.delete('/:id/proposals/mine', authenticate, requireRole('artist'), lockGig, async (req, res) => {
  const artist = artistOf(req.user);
  const proposal = artist && pitchesFor(req.params.id, 'pending').find((p) => p.artistId === artist.id);
  if (!proposal) return res.status(404).json({ error: 'There is no waiting pitch to withdraw.' });
  await updateById('proposals', proposal.id, { status: 'withdrawn' });
  res.json({ success: true, message: 'Your pitch was withdrawn.' });
});

// PUT /api/events/:id/proposals/:proposalId/decline - Gig owner turns one pitch down
router.put('/:id/proposals/:proposalId/decline', authenticate, lockGig, async (req, res) => {
  const event = findGig(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  if (!isOwnerOrAdmin(event, req.user)) return res.status(403).json({ error: 'Access denied.' });
  const proposal = pitchesFor(event.id, 'pending').find((p) => p.id === req.params.proposalId);
  if (!proposal) return res.status(404).json({ error: 'This pitch is no longer waiting for an answer.' });

  await updateById('proposals', proposal.id, { status: 'declined' });
  await notifyArtist(proposal, 'gig_declined', `Your pitch for "${event.title}" was not chosen this time.`);
  res.json({ success: true, message: 'Pitch declined.', event: presentGig(event, req.user) });
});

// PUT /api/events/:id/proposals/:proposalId/accept - Gig owner accepts a pitch, which creates the booking
router.put('/:id/proposals/:proposalId/accept', authenticate, lockGig, async (req, res) => {
  if (!isAdminUser(req.user) && !req.user.aadhaarVerified) {
    return res.status(403).json({
      error: 'Identity Verification Required: Please complete Admin Aadhaar verification before confirming an artist booking.',
      code: 'CUSTOMER_KYC_REQUIRED',
    });
  }
  const event = findGig(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  if (!isOwnerOrAdmin(event, req.user)) return res.status(403).json({ error: 'Access denied.' });
  if (event.status === 'booked') return res.status(409).json({ error: 'You have already accepted an artist for this gig.' });
  if (!['open', 'paused'].includes(event.status) || (event.adminHold && !isAdminUser(req.user))) {
    return res.status(409).json({ error: 'This gig is not open, so a pitch cannot be accepted.' });
  }
  if (isPastDate(event.eventDate)) return res.status(409).json({ error: 'The date of this gig has already passed.' });

  const proposal = pitchesFor(event.id).find((p) => p.id === req.params.proposalId);
  if (!proposal) return res.status(404).json({ error: 'Proposal not found.' });
  if (proposal.status !== 'pending') return res.status(409).json({ error: 'This pitch is no longer available.' });

  const artist = db.artists.find((a) => a.id === proposal.artistId);
  if (!isArtistIdVerified(artist)) {
    return res.status(409).json({ error: 'This artist is not available for booking right now.' });
  }
  const isTaken = artist.unavailableDates?.includes(event.eventDate)
    || db.bookings.some((b) => b.artistId === artist.id && b.eventDate === event.eventDate && b.status === 'confirmed');
  if (isTaken) return res.status(409).json({ error: 'This artist is already booked or unavailable on your event date.' });

  const price = Number(proposal.quoteAmount);
  const { commissionRate } = getArtistSubscriptionState(artist);
  const commission = Math.round(price * commissionRate);
  const booking = {
    id: newId(),
    eventId: event.id,
    customerId: event.customerId, // the gig's owner, also when an admin accepts for them
    artistId: artist.id,
    status: 'quoted', // the customer can pay the 50% advance straight away
    paymentStatus: 'unpaid',
    paidAmount: 0,
    balanceAmount: price,
    chatEnabled: true, // both sides have agreed, so chat opens at once
    chatRequestedBy: 'both',
    eventType: event.title,
    eventDate: event.eventDate,
    eventLocation: { city: event.city, venue: event.venue, address: event.venue },
    budget: event.budget,
    quotedPrice: price,
    commissionRate,
    platformCommission: commission,
    artistEarnings: price - commission,
    duration: event.duration || 3,
    audienceSize: event.audienceSize || 100,
    languagePreference: '',
    specialRequirements: event.description,
    artistNote: proposal.pitchMessage,
    cancelReason: null,
    createdAt: now(),
    updatedAt: now(),
  };

  await saveItem('bookings', booking);
  await updateById('proposals', proposal.id, { status: 'accepted' });
  const booked = await updateById('events', event.id, {
    status: 'booked', acceptedProposalId: proposal.id, bookingId: booking.id,
  });
  await updateById('artists', artist.id, {
    totalBookings: db.bookings.filter((b) => b.artistId === artist.id).length,
  });

  await notify(
    artist.userId,
    'gig_accepted',
    `Proposal Accepted! Your pitch for "${event.title}" was accepted. Booking created and chat is open.`,
    { bookingId: booking.id, link: `/artist/dashboard?tab=bookings&chat=${booking.id}` }
  );
  for (const other of pitchesFor(event.id, 'pending')) {
    await updateById('proposals', other.id, { status: 'not_selected' });
    await notifyArtist(other, 'gig_declined', `"${event.title}" has been booked with another artist.`);
  }
  if (event.customerId !== req.user.id) {
    await notify(
      event.customerId, 'booking_quoted',
      `GoArts accepted ${artist.displayName}'s pitch for "${event.title}" for you. Pay the 50% advance to confirm.`,
      { bookingId: booking.id, link: '/dashboard?tab=bookings' }
    );
  }

  res.json({
    success: true,
    message: 'Proposal accepted and booking created!',
    event: presentGig(booked, req.user),
    bookingId: booking.id,
  });
});

// PUT /api/events/:id/status - Admin or gig owner opens, pauses or closes a gig
router.put('/:id/status', authenticate, lockGig, async (req, res) => {
  const event = findGig(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event gig not found.' });

  const isAdmin = isAdminUser(req.user);
  if (!isOwnerOrAdmin(event, req.user)) {
    return res.status(403).json({ error: 'Access denied. Only Admin or event owner can update gig status.' });
  }

  const { status } = req.body;
  if (!['open', 'paused', 'closed', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status. Allowed: open, paused, closed, cancelled.' });
  }
  if (event.adminHold && !isAdmin) {
    return res.status(403).json({ error: 'GoArts has put this gig on hold. Please contact support to open it again.' });
  }
  if (event.status === 'booked' && !canReopenBooked(event)) {
    return res.status(409).json({ error: 'This gig has a live booking. Cancel the booking first to change the gig.' });
  }
  if (status === 'open' && isPastDate(event.eventDate)) {
    return res.status(409).json({ error: 'The date of this gig has already passed, so it cannot be opened.' });
  }

  const changes = { status };
  if (isAdmin) changes.adminHold = status !== 'open' && event.customerId !== req.user.id;
  if (event.status === 'booked') {
    // The booking fell through: the chosen pitch is spent, and the others are back in the running.
    Object.assign(changes, { acceptedProposalId: null, bookingId: null });
    await updateById('proposals', event.acceptedProposalId, { status: 'withdrawn' });
    for (const p of pitchesFor(event.id, 'not_selected')) await updateById('proposals', p.id, { status: 'pending' });
  }
  const updated = await updateById('events', event.id, changes);

  if (isAdmin) {
    await saveItem('auditLogs', {
      id: newId(),
      adminId: req.user.id,
      action: `event_gig_${status}`,
      targetType: 'event',
      targetId: event.id,
      details: { title: event.title, status },
      createdAt: now(),
    });
    if (event.customerId !== req.user.id) {
      await notify(
        event.customerId, 'gig_status',
        status === 'open' ? `Your gig "${event.title}" is open again.` : `GoArts has ${status} your gig "${event.title}".`,
        { link: '/events?tab=my_events' }
      );
    }
  }

  res.json({ message: `Gig status updated to ${status}.`, event: presentGig(updated, req.user) });
});

// DELETE /api/events/:id - Admin or gig owner permanently deletes a gig. A booking made from it stays.
router.delete('/:id', authenticate, lockGig, async (req, res) => {
  const event = findGig(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event gig not found.' });

  const isAdmin = isAdminUser(req.user);
  if (!isOwnerOrAdmin(event, req.user)) {
    return res.status(403).json({ error: 'Access denied. Only Admin or event owner can delete this gig.' });
  }
  const reason = text(req.body?.reason || req.query?.reason, 500) || 'Removed by Admin moderation';

  for (const p of pitchesFor(event.id)) {
    if (p.status === 'pending') {
      await notifyArtist(p, 'gig_declined', `"${event.title}" was removed, so your pitch is closed.`, '/events');
    }
    await deleteById('proposals', p.id);
  }
  await deleteById('events', event.id);

  if (isAdmin) {
    await saveItem('auditLogs', {
      id: newId(),
      adminId: req.user.id,
      action: 'event_gig_deleted',
      targetType: 'event',
      targetId: event.id,
      details: { title: event.title, reason },
      createdAt: now(),
    });
    if (event.customerId !== req.user.id) {
      await notify(event.customerId, 'gig_status', `GoArts removed your gig "${event.title}". Reason: ${reason}`, { link: '/events?tab=my_events' });
    }
  }

  res.json({ message: `Event gig "${event.title}" deleted successfully.`, deletedEventId: event.id });
});

export default router;
