// GoArts AI - Booking Routes with Split Payments, Mutual Chat & Verified KYC
import express from 'express';
import { db, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { getUserSubscriptionState } from '../core/subscriptionAccess.js';
import { getArtistLimitBlock, getCustomerLimitBlock } from '../core/planUsage.js';
import { paymentMode } from '../core/demoPayments.js';
import { splitPrice } from '../core/commission.js';
import {
  canConfirmShow, canMarkPerformed, completeBooking, confirmShow, markPerformed, syncArtistCounters,
} from '../core/completion.js';
import { paymentKind } from '../core/receipts.js';
import { lockBooking } from '../core/locks.js';
import { asyncHandler } from '../core/response.js';
import { notify, notifyChatMessage } from '../core/notify.js';
import { reopenGigAfterArtistCancels } from '../core/gigReopen.js';
import env from '../config/env.js';
import { createOrder, flagBookingRefund, getMilestoneBlock, settleSimulated } from '../core/payments.js';
import { HOLD_MESSAGE, isOnHold } from '../core/support.js';
import { isArtistIdVerified } from '../core/verification.js';

const router = express.Router();

// Valid status transitions
const VALID_TRANSITIONS = {
  requested: ['quoted', 'declined', 'cancelled'],
  quoted: ['confirmed', 'declined', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
  declined: [],
};

const canTransition = (from, to) => VALID_TRANSITIONS[from]?.includes(to) || false;

// ── Helpers ────────────────────────────────────────────────
export const enrichBooking = (b) => {
  const customer = db.users.find((u) => u.id === b.customerId);
  const artist = db.artists.find((a) => a.id === b.artistId);
  const artistUser = artist ? db.users.find((u) => u.id === artist.userId) : null;
  const hasReview = db.reviews.some((r) => r.bookingId === b.id);
  const bookingMessages = (db.messages || []).filter((m) => m.bookingId === b.id);
  const bookingPayments = (db.payments || []).filter((p) => p.bookingId === b.id);
  const totalAmount = b.quotedPrice || b.budget || 0;
  const advanceAmount = Math.round(totalAmount * 0.5);

  return {
    ...b,
    paymentStatus: b.paymentStatus || 'unpaid', // 'unpaid' | 'advance_paid' | 'fully_paid'
    paidAmount: b.paidAmount || 0,
    balanceAmount: b.balanceAmount !== undefined ? b.balanceAmount : totalAmount,
    advanceAmount,
    chatEnabled: Boolean(b.chatEnabled),
    chatRequestedBy: b.chatRequestedBy || null,
    messageCount: bookingMessages.length,
    unreadMessages: {
      customer: bookingMessages.filter((m) => m.senderRole === 'artist' && !m.readAt).length,
      artist: bookingMessages.filter((m) => m.senderRole === 'customer' && !m.readAt).length,
    },
    payments: bookingPayments.map((p) => ({ ...p, kind: paymentKind(p) })),
    canMarkPerformed: canMarkPerformed(b),
    canConfirmShow: canConfirmShow(b),
    customer: customer ? {
      id: customer.id,
      name: customer.name,
      city: customer.city,
      isVerified: customer.isVerified || false,
      aadhaarVerified: customer.aadhaarVerified || false,
      ...(['confirmed', 'completed'].includes(b.status) ? { phone: customer.phone } : {}),
    } : null,
    artist: artist ? {
      id: artist.id,
      displayName: artist.displayName,
      category: artist.category,
      image: artist.image,
      city: artist.city,
      rating: artist.rating,
      verified: isArtistIdVerified(artist),
      aadhaarVerified: isArtistIdVerified(artist),
      startingPrice: artist.startingPrice,
    } : null,
    hasReview,
  };
};

// ── Customer endpoints ─────────────────────────────────────

// POST /api/bookings - Create booking request (any authenticated user)
router.post('/', authenticate, async (req, res) => {
  const { artistId, eventType, eventDate, eventLocation, budget, duration, audienceSize, languagePreference, specialRequirements } = req.body;

  if (!artistId || !eventType || !eventDate || !budget) {
    return res.status(400).json({ error: 'artistId, eventType, eventDate, and budget are required.' });
  }

  const artist = db.artists.find((a) => a.id === artistId);
  if (!artist) return res.status(404).json({ error: 'Artist not found or not available for booking.' });

  // Strict KYC Gate: Only verified Customers can book verified Artists
  if (req.user.role !== 'admin') {
    if (!req.user.aadhaarVerified) {
      return res.status(403).json({
        error: 'Identity Verification Required: Please verify your Aadhaar / Government ID and wait for Admin approval before booking artists.',
        code: 'CUSTOMER_KYC_REQUIRED',
      });
    }
    if (!isArtistIdVerified(artist)) {
      return res.status(403).json({
        error: 'Artist Verification Pending: This artist must be Government ID / Aadhaar verified by GoArts Admin before accepting bookings.',
        code: 'ARTIST_KYC_REQUIRED',
      });
    }
  }

  // Monthly allowances: the artist's plan limits what they can receive, the customer's what they can send
  if (req.user.role !== 'admin') {
    const customerBlock = getCustomerLimitBlock(req.user, 'request');
    if (customerBlock) return res.status(429).json({ error: customerBlock, code: 'PLAN_LIMIT' });
    const artistBlock = getArtistLimitBlock(artist);
    if (artistBlock) {
      return res.status(429).json({
        error: `This artist (${artistBlock.planName} plan) has reached their monthly booking limit of ${artistBlock.limit} requests. Artists on Pro or Elite plans have unlimited booking capacity.`,
      });
    }
  }

  // Check for duplicate pending bookings
  const duplicate = db.bookings.find(
    (b) => b.customerId === req.user.id && b.artistId === artistId && b.eventDate === eventDate &&
      ['requested', 'quoted', 'confirmed'].includes(b.status)
  );
  if (duplicate) {
    return res.status(409).json({ error: 'You already have an active booking request with this artist for this date.' });
  }

  // Check artist availability
  if (artist.unavailableDates?.includes(eventDate)) {
    return res.status(409).json({ error: 'The artist is not available on this date. Please choose another date.' });
  }

  // Check for conflicting confirmed booking for artist
  const conflicting = db.bookings.find(
    (b) => b.artistId === artistId && b.eventDate === eventDate && b.status === 'confirmed'
  );
  if (conflicting) {
    return res.status(409).json({ error: 'The artist already has a confirmed booking on this date.' });
  }

  const bookingId = newId();
  const numBudget = Number(budget);
  const isPriority = req.user.role === 'customer' && getUserSubscriptionState(req.user).isPro;
  const booking = {
    id: bookingId,
    customerId: req.user.id,
    artistId,
    status: 'requested',
    paymentStatus: 'unpaid',
    paidAmount: 0,
    balanceAmount: numBudget,
    chatEnabled: false,
    chatRequestedBy: null,
    eventType,
    eventDate,
    eventLocation: eventLocation || { city: '', venue: '', address: '' },
    budget: numBudget,
    quotedPrice: null,
    platformCommission: null,
    artistEarnings: null,
    duration: Number(duration) || 3,
    audienceSize: Number(audienceSize) || 0,
    languagePreference: languagePreference || '',
    specialRequirements: specialRequirements || '',
    artistNote: null,
    cancelReason: null,
    hasReview: false,
    isPriority,
    createdAt: now(),
    updatedAt: now(),
  };

  await saveItem('bookings', booking);

  // Sync artist totalBookings count accurately from database
  const artistTotalCount = db.bookings.filter((b) => b.artistId === artist.id).length;
  artist.totalBookings = artistTotalCount;
  await updateById('artists', artist.id, { totalBookings: artistTotalCount });

  // Notify artist idempotently
  if (artist.userId) {
    await saveItem('notifications', {
      id: newId(),
      userId: artist.userId,
      type: 'new_booking',
      message: `${isPriority ? 'Priority' : 'New'} booking request from ${req.user.name} for ${eventType} on ${eventDate}. Budget: ₹${numBudget.toLocaleString()}`,
      isRead: false,
      createdAt: now(),
    });
  }

  res.status(201).json({ booking: enrichBooking(booking) });
});

// GET /api/bookings/my - User's own bookings (Customer or Artist)
router.get('/my', authenticate, (req, res) => {
  const { status, role, page = 1, limit = 50 } = req.query;

  // Strict lookup of artists belonging to the authenticated user
  const userArtistProfiles = db.artists.filter((a) => a.userId === req.user.id);
  const userArtistIds = userArtistProfiles.map((a) => a.id);

  let bookings = db.bookings.filter((b) => {
    // If explicit role requested:
    if (role === 'customer') {
      return b.customerId === req.user.id;
    }
    if (role === 'artist') {
      return userArtistIds.includes(b.artistId);
    }

    // Admin can see all bookings
    if (req.user.role === 'admin') return true;

    // If user's primary role is artist, include bookings where they are the artist
    if (req.user.role === 'artist') {
      if (userArtistIds.includes(b.artistId)) return true;
      return b.customerId === req.user.id;
    }

    // Default: customer sees bookings they placed
    return b.customerId === req.user.id;
  });

  if (status) bookings = bookings.filter((b) => b.status === status);
  bookings.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const p = Number(page);
  const l = Number(limit);
  const total = bookings.length;
  const paginated = bookings.slice((p - 1) * l, p * l).map(enrichBooking);

  res.json({ bookings: paginated, pagination: { total, page: p, limit: l, pages: Math.ceil(total / l) } });
});

// GET /api/bookings/:id - Single booking
router.get('/:id', authenticate, (req, res) => {
  const booking = db.bookings.find((b) => b.id === req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });

  const artist = db.artists.find((a) => a.id === booking.artistId);
  const isOwner = booking.customerId === req.user.id;
  const isArtist = artist && artist.userId === req.user.id;
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isArtist && !isAdmin) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  res.json({ booking: enrichBooking(booking) });
});

// PUT /api/bookings/:id/status - Update status (artist, customer, or admin)
router.put('/:id/status', authenticate, lockBooking, async (req, res) => {
  const booking = db.bookings.find((b) => b.id === req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });

  const artist = db.artists.find((a) => a.id === booking.artistId);
  const customer = db.users.find((u) => u.id === booking.customerId);
  const isArtist = artist && artist.userId === req.user.id;
  const isCustomer = booking.customerId === req.user.id;
  const isAdmin = req.user.role === 'admin';

  const { status, quotedPrice, artistNote, cancelReason } = req.body;

  if (!status) return res.status(400).json({ error: 'Status is required.' });
  if (!canTransition(booking.status, status)) {
    return res.status(400).json({ error: `Cannot transition from '${booking.status}' to '${status}'.` });
  }

  // While a complaint is open the booking changes only through the admin's decision in Support
  if (isOnHold(booking) && (isCustomer || isArtist || isAdmin)) {
    return res.status(409).json({ error: isAdmin ? `${HOLD_MESSAGE} Record your decision under Support.` : HOLD_MESSAGE, code: 'BOOKING_ON_HOLD' });
  }

  // Authorization check per status transition
  if (['quoted', 'declined'].includes(status) && !isArtist && !isAdmin) {
    return res.status(403).json({ error: 'Only the artist or admin can send quotes or decline requests.' });
  }
  if (status === 'confirmed' && !isCustomer && !isArtist && !isAdmin) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  if (status === 'completed' && !isAdmin) {
    return res.status(403).json({ error: 'A show is completed when the artist says it is done and the customer confirms it.' });
  }
  if (status === 'cancelled' && !isCustomer && !isArtist && !isAdmin) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  // Strict KYC Gate: Artists must be verified by Admin before quoting or confirming bookings
  if (!isAdmin && isArtist && ['quoted', 'confirmed'].includes(status)) {
    if (!isArtistIdVerified(artist)) {
      return res.status(403).json({
        error: 'Identity Verification Required: Verify your Aadhaar / Government ID and obtain Admin approval before taking or confirming bookings.',
        code: 'ARTIST_KYC_REQUIRED',
      });
    }
  }

  // A date is only secured by a received advance, never by a status change alone
  if (status === 'confirmed' && !isAdmin && (booking.paymentStatus || 'unpaid') === 'unpaid') {
    return res.status(400).json({ error: 'The booking is confirmed automatically once the customer pays the 50% advance.' });
  }

  // After the show is said to be done, walking away is not an answer
  if (status === 'cancelled' && !isAdmin && booking.completion?.performedAt) {
    return res.status(409).json({ error: 'The artist has said this show is done, so it can no longer be cancelled. The customer can confirm it or report a problem.' });
  }

  if (status === 'completed') {
    const saved = await completeBooking(booking, { by: 'admin' });
    return res.json({ booking: enrichBooking(saved), gigReopened: false });
  }

  // Quotation validation
  if (status === 'quoted') {
    const numPrice = Number(quotedPrice || booking.budget);
    if (isNaN(numPrice) || numPrice <= 0) {
      return res.status(400).json({ error: 'Quotation price must be a valid positive amount.' });
    }
    booking.quotedPrice = numPrice;
    Object.assign(booking, splitPrice(numPrice, artist));
    booking.balanceAmount = numPrice - (booking.paidAmount || 0);
    booking.quotation = {
      amount: numPrice,
      currency: 'INR',
      note: artistNote || '',
      quotedAt: now(),
    };
  }

  booking.status = status;
  if (artistNote) booking.artistNote = artistNote;
  if (cancelReason) booking.cancelReason = cancelReason;
  booking.updatedAt = now();

  await updateById('bookings', booking.id, booking);
  if (artist) await syncArtistCounters(artist);

  if (status === 'cancelled') {
    await flagBookingRefund(booking, `Booking cancelled by the ${isCustomer ? 'customer' : isArtist ? 'artist' : 'admin'}.`);
  }

  // An artist who drops out of a gig puts it back on the board. If the customer cancels, they decide themselves.
  const reopenedGig = ['cancelled', 'declined'].includes(status) && isArtist && !isCustomer
    ? await reopenGigAfterArtistCancels(booking)
    : null;

  // Send notifications with idempotency checks
  if (reopenedGig) {
    await notify(
      booking.customerId,
      'booking_cancelled',
      `${artist.displayName || 'The artist'} cancelled your booking for "${reopenedGig.title}"${cancelReason ? ` (${cancelReason})` : ''}. Your gig is open again, so artists can pitch.`,
      { link: `/events?tab=my_events&pitches=${reopenedGig.id}` }
    );
  } else if (status === 'cancelled') {
    if (isCustomer) {
      if (artist?.userId) {
        await saveItem('notifications', {
          id: newId(),
          userId: artist.userId,
          type: 'booking_cancelled',
          message: `Booking #${booking.id.slice(0, 8)} (${booking.eventType} on ${booking.eventDate}) was cancelled by customer ${customer?.name || ''}. Reason: ${cancelReason || 'Cancelled by client.'}`,
          isRead: false,
          createdAt: now(),
        });
      }
    } else {
      await saveItem('notifications', {
        id: newId(),
        userId: booking.customerId,
        type: 'booking_cancelled',
        message: `Your booking request with ${artist?.displayName || 'the artist'} was cancelled. Reason: ${cancelReason || 'Artist cancelled.'}`,
        isRead: false,
        createdAt: now(),
      });
    }
  } else if (status === 'quoted') {
    const existingQuoteNotif = db.notifications.find(
      (n) => n.userId === booking.customerId && n.type === 'booking_quoted' && !n.isRead && n.message.includes(`₹${booking.quotedPrice?.toLocaleString()}`)
    );
    if (!existingQuoteNotif) {
      await saveItem('notifications', {
        id: newId(),
        userId: booking.customerId,
        type: 'booking_quoted',
        message: `${artist?.displayName || 'The artist'} sent you a quotation of ₹${booking.quotedPrice?.toLocaleString()}! Accept & pay 50% advance to confirm.`,
        isRead: false,
        createdAt: now(),
      });
    }
  } else if (status === 'confirmed') {
    if (artist?.userId) {
      await saveItem('notifications', {
        id: newId(),
        userId: artist.userId,
        type: 'booking_confirmed',
        message: `Booking confirmed! ${customer?.name || 'Customer'} confirmed the date for ${booking.eventType} on ${booking.eventDate}.`,
        isRead: false,
        createdAt: now(),
      });
    }
    await saveItem('notifications', {
      id: newId(),
      userId: booking.customerId,
      type: 'booking_confirmed',
      message: `Your booking with ${artist?.displayName || 'the artist'} is confirmed!`,
      isRead: false,
      createdAt: now(),
    });
  } else if (status === 'declined') {
    await saveItem('notifications', {
      id: newId(),
      userId: booking.customerId,
      type: 'booking_declined',
      message: `Your booking request was declined by ${artist?.displayName || 'the artist'}.`,
      isRead: false,
      createdAt: now(),
    });
  }

  res.json({ booking: enrichBooking(booking), gigReopened: Boolean(reopenedGig) });
});

// POST /api/bookings/:id/completion - The artist says the show is done ('performed'), the customer agrees ('confirm')
router.post('/:id/completion', authenticate, lockBooking, asyncHandler(async (req, res) => {
  const booking = db.bookings.find((b) => b.id === req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  const artist = db.artists.find((a) => a.id === booking.artistId);
  const { action } = req.body;
  if (!['performed', 'confirm'].includes(action)) return res.status(400).json({ error: "Action must be 'performed' or 'confirm'." });

  const isAllowed = action === 'performed' ? artist?.userId === req.user.id : booking.customerId === req.user.id;
  if (!isAllowed) {
    return res.status(403).json({ error: action === 'performed' ? 'Only the artist can say the show is done.' : 'Only the customer can confirm the show.' });
  }
  const saved = action === 'performed' ? await markPerformed(booking) : await confirmShow(booking);
  res.json({ booking: enrichBooking(saved) });
}));

// POST /api/bookings/:id/pay - Simulated milestone payment for local demos and tests.
// Real payments go through /api/payments, where Razorpay confirms the money arrived.
router.post('/:id/pay', authenticate, asyncHandler(async (req, res) => {
  const booking = db.bookings.find((b) => b.id === req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  if (booking.customerId !== req.user.id) return res.status(403).json({ error: 'Access denied.' });

  const { milestone } = req.body;
  const block = getMilestoneBlock(booking, milestone);
  if (block) return res.status(400).json({ error: block });
  if (paymentMode() !== 'simulated') {
    return res.status(409).json({ error: 'Please pay through the online checkout.' });
  }

  const { order } = await createOrder(req.user, { purpose: 'booking', bookingId: booking.id, milestone });
  const result = await settleSimulated(order);
  if (result.status !== 'paid') return res.status(409).json({ error: result.problem || 'Payment could not be applied.' });
  res.json({
    success: true,
    message: `${milestone === 'advance' ? '50% Advance' : '50% Balance'} payment completed successfully.`,
    payment: result.payment,
    booking: enrichBooking(db.bookings.find((b) => b.id === booking.id)),
  });
}));

// ── Mutual Agreement Direct Chat Endpoints ───────────────────
const MAX_MESSAGE = 2000;
const chatLink = (role, bookingId) => `${role === 'artist' ? '/artist/dashboard' : '/dashboard'}?tab=bookings&chat=${bookingId}`;

/** Loads the booking and works out which side of the chat the caller is on. */
const loadChat = (req, res, next) => {
  const booking = db.bookings.find((b) => b.id === req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  const artist = db.artists.find((a) => a.id === booking.artistId);
  const side = booking.customerId === req.user.id ? 'customer' : artist && artist.userId === req.user.id ? 'artist' : null;
  const isAdmin = ['admin', 'super_admin'].includes(req.user.role);
  if (!side && !(isAdmin && req.method === 'GET')) return res.status(403).json({ error: 'Access denied.' });

  const otherSide = side === 'customer' ? 'artist' : 'customer';
  const otherUser = db.users.find((u) => u.id === (side === 'customer' ? artist?.userId : booking.customerId));
  const myName = side === 'artist' ? artist.displayName || req.user.name : req.user.name;
  req.chat = { booking, side, otherSide, otherUser, myName };
  next();
};

// POST /api/bookings/:id/chat/request - Request or agree to chat
router.post('/:id/chat/request', authenticate, lockBooking, loadChat, async (req, res) => {
  const { booking, side, otherSide, otherUser, myName } = req.chat;

  if (booking.chatEnabled) {
    return res.json({
      success: true, chatEnabled: true, message: 'Chat is already active between both parties.', booking: enrichBooking(booking),
    });
  }
  if (['cancelled', 'declined'].includes(booking.status)) {
    return res.status(409).json({ error: `This booking was ${booking.status}, so a new chat cannot be started.` });
  }
  if (!otherUser) return res.status(409).json({ error: 'The other person no longer has a GoArts account.' });

  const isAgreement = booking.chatRequestedBy === otherSide;
  const alreadyAsked = booking.chatRequestedBy === side;
  if (!alreadyAsked) {
    booking.chatEnabled = isAgreement;
    booking.chatRequestedBy = isAgreement ? 'both' : side;
    booking.updatedAt = now();
    await updateById('bookings', booking.id, booking);

    const message = isAgreement
      ? `Chat Connected! ${myName} accepted your chat request. You can now chat directly!`
      : `Direct Chat Request: ${myName} wants to connect with you for booking #${booking.id.slice(0, 8)}. Click to accept!`;
    await notify(otherUser.id, isAgreement ? 'chat_unlocked' : 'chat_request', message, {
      bookingId: booking.id, link: chatLink(otherSide, booking.id),
    });
    if (isAgreement) await clearChatAlerts(req.user.id, booking.id);
  }

  res.json({
    success: true,
    chatEnabled: isAgreement,
    message: isAgreement ? 'Both parties agreed! Chat has been unlocked.' : 'Chat request sent! Waiting for counterpart to accept.',
    booking: enrichBooking(booking),
  });
});

/** Opening a chat also clears its alerts from the bell. */
async function clearChatAlerts(userId, bookingId) {
  const alerts = db.notifications.filter(
    (n) => n.userId === userId && n.bookingId === bookingId && !n.isRead
      && ['new_chat_message', 'chat_unlocked', 'chat_request'].includes(n.type)
  );
  for (const n of alerts) await updateById('notifications', n.id, { isRead: true });
}

// GET /api/bookings/:id/messages - Get booking chat messages. Admins may read a chat; each opening is logged.
router.get('/:id/messages', authenticate, loadChat, async (req, res) => {
  const { booking, side } = req.chat;
  if (!side) {
    await saveItem('auditLogs', {
      id: newId(), adminId: req.user.id, action: 'chat_viewed', targetType: 'booking', targetId: booking.id,
      details: { eventType: booking.eventType }, createdAt: now(),
    });
  }
  const messages = (db.messages || [])
    .filter((m) => m.bookingId === booking.id)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  res.json({ messages });
});

// PUT /api/bookings/:id/messages/read - The caller has seen everything the other side sent so far
router.put('/:id/messages/read', authenticate, loadChat, async (req, res) => {
  const { booking, side } = req.chat;
  const unread = (db.messages || []).filter((m) => m.bookingId === booking.id && m.senderRole !== side && !m.readAt);
  for (const m of unread) await updateById('messages', m.id, { readAt: now() });
  await clearChatAlerts(req.user.id, booking.id);
  res.json({ success: true, read: unread.length });
});

// POST /api/bookings/:id/messages - Send a chat message
router.post('/:id/messages', authenticate, lockBooking, loadChat, async (req, res) => {
  const { booking, side, otherSide, otherUser, myName } = req.chat;
  if (!booking.chatEnabled) {
    return res.status(403).json({ error: 'Chat is locked until both customer and artist agree to connect.' });
  }
  if (!otherUser) return res.status(409).json({ error: 'The other person no longer has a GoArts account.' });

  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (!text) return res.status(400).json({ error: 'Message text cannot be empty.' });
  if (text.length > MAX_MESSAGE) {
    return res.status(400).json({ error: `Messages can be up to ${MAX_MESSAGE} characters. Please send this in parts.` });
  }

  // A retry after a lost connection carries the same clientId, so the message is not sent twice.
  const clientId = typeof req.body.clientId === 'string' ? req.body.clientId.slice(0, 64) : null;
  const sent = clientId && (db.messages || []).find(
    (m) => m.bookingId === booking.id && m.senderId === req.user.id && m.clientId === clientId
  );
  if (sent) return res.json({ message: sent });

  const message = {
    id: newId(),
    bookingId: booking.id,
    senderId: req.user.id,
    senderRole: side,
    senderName: myName,
    text,
    clientId,
    readAt: null,
    createdAt: now(),
  };
  await saveItem('messages', message);

  const preview = text.length > 60 ? `${text.slice(0, 60)}...` : text;
  await notifyChatMessage(otherUser.id, booking, `${myName}: "${preview}"`, chatLink(otherSide, booking.id));

  res.status(201).json({ message });
});

// POST /api/bookings/:id/review - Leave review
router.post('/:id/review', authenticate, lockBooking, async (req, res) => {
  const booking = db.bookings.find((b) => b.id === req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  if (booking.customerId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Only the client who created this booking can leave a review.' });
  }

  // Reviews can only be left after the performance has been marked completed
  if (booking.status !== 'completed' && req.user.role !== 'admin') {
    return res.status(400).json({ error: 'Reviews can only be submitted after the performance is completed.' });
  }

  const existing = db.reviews.find((r) => r.bookingId === booking.id);
  if (existing) return res.status(409).json({ error: 'You have already submitted a review for this booking.' });

  const { rating, comment } = req.body;
  const numRating = Number(rating);
  if (!numRating || isNaN(numRating) || numRating < 1 || numRating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
  }

  booking.hasReview = true;
  await updateById('bookings', booking.id, booking);

  const review = {
    id: newId(),
    bookingId: booking.id,
    customerId: req.user.id,
    customerName: req.user.name,
    customerAadhaarVerified: req.user.aadhaarVerified || false,
    artistId: booking.artistId,
    rating: numRating,
    comment: String(comment || '').trim() || 'Wonderful experience and outstanding performance!',
    isPublished: true,
    createdAt: now(),
    updatedAt: now(),
  };
  await saveItem('reviews', review);

  // Update artist rating
  const artist = db.artists.find((a) => a.id === booking.artistId);
  if (artist) {
    const artistReviews = db.reviews.filter((r) => r.artistId === artist.id && r.isPublished);
    artist.rating = +(artistReviews.reduce((s, r) => s + r.rating, 0) / artistReviews.length).toFixed(1);
    artist.reviewCount = artistReviews.length;
    await updateById('artists', artist.id, { rating: artist.rating, reviewCount: artist.reviewCount });
  }

  res.status(201).json({
    review,
    artistRating: artist?.rating ?? numRating,
    reviewCount: artist?.reviewCount ?? 1,
  });
});

export default router;
