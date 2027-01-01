// GoArts AI - Support: customers and artists write to GoArts, admins answer and settle complaints
import express from 'express';
import { db } from '../db/inMemoryDb.js';
import { authenticate, requireAdmin, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../core/response.js';
import { withLock } from '../core/locks.js';
import {
  OUTCOMES, TOPICS, addMessage, bookingSide, closeRequest, decideComplaint, markRead, needsAdmin,
  openBookingComplaint, openGeneralTicket, ownBooking, viewForAdmin, viewForUser,
} from '../core/support.js';

const router = express.Router();
const isAdminUser = (user) => ['admin', 'super_admin'].includes(user.role);
const byLatest = (a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt);
const all = () => db.supportTickets || [];

// GET /api/support/my - The caller's requests, the topics, and the bookings they can ask about
router.get('/my', authenticate, (req, res) => {
  const bookings = db.bookings
    .map((b) => ({ b, side: bookingSide(b, req.user) }))
    .filter((x) => x.side)
    .sort((x, y) => new Date(y.b.createdAt) - new Date(x.b.createdAt))
    .map(({ b, side }) => ({
      id: b.id, side, eventType: b.eventType, eventDate: b.eventDate, status: b.status,
      otherName: side === 'customer'
        ? db.artists.find((a) => a.id === b.artistId)?.displayName || 'Artist'
        : db.users.find((u) => u.id === b.customerId)?.name || 'Customer',
      isOnHold: b.dispute?.status === 'open',
      willHold: ['confirmed', 'completed'].includes(b.status) && !['performed', 'not_performed'].includes(b.dispute?.outcome),
    }));
  res.json({ topics: TOPICS, bookings, tickets: all().filter((t) => t.userId === req.user.id).sort(byLatest).map(viewForUser) });
});

// POST /api/support - Ask a question, or report a problem with a booking
router.post('/', authenticate, requireRole('customer', 'artist', 'manager'), asyncHandler(async (req, res) => {
  const { bookingId, topic, message } = req.body;
  if (!bookingId) return res.status(201).json({ ticket: viewForUser(await openGeneralTicket(req.user, { topic, message })) });
  ownBooking(bookingId, req.user); // refuse strangers before waiting for the lock
  const { ticket, isNew } = await withLock(`booking:${bookingId}`, () => {
    const { booking, side } = ownBooking(bookingId, req.user);
    return openBookingComplaint({ booking, user: req.user, side, category: topic, message });
  });
  res.status(isNew ? 201 : 200).json({ ticket: viewForUser(ticket), isNew });
}));

// GET /api/support - Everything, for admins: waiting first, Elite members ahead of others
router.get('/', authenticate, requireAdmin, (req, res) => {
  const tickets = all().slice().sort((a, b) =>
    needsAdmin(b) - needsAdmin(a) || (needsAdmin(a) ? Boolean(b.isPriority) - Boolean(a.isPriority) : 0) || byLatest(a, b));
  res.json({ outcomes: OUTCOMES, waiting: tickets.filter(needsAdmin).length, tickets: tickets.map((t) => ({ ...viewForAdmin(t), needsAdmin: needsAdmin(t) })) });
});

// GET /api/support/waiting - Number for the admin menu
router.get('/waiting', authenticate, requireAdmin, (req, res) => res.json({ waiting: all().filter(needsAdmin).length }));

router.post('/:id/messages', authenticate, asyncHandler(async (req, res) => {
  const isAdmin = isAdminUser(req.user);
  const ticket = await addMessage(req.params.id, req.user, isAdmin, req.body.text);
  res.status(201).json({ ticket: isAdmin ? viewForAdmin(ticket) : viewForUser(ticket) });
}));

router.put('/:id/read', authenticate, asyncHandler(async (req, res) => {
  res.json({ ticket: viewForUser(await markRead(req.params.id, req.user)) });
}));

router.put('/:id/close', authenticate, asyncHandler(async (req, res) => {
  const isAdmin = isAdminUser(req.user);
  const ticket = await closeRequest(req.params.id, req.user, isAdmin);
  res.json({ ticket: isAdmin ? viewForAdmin(ticket) : viewForUser(ticket) });
}));

// PUT /api/support/:id/decision - Settle a complaint about a booking that is on hold
router.put('/:id/decision', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const { ticket } = await decideComplaint(req.params.id, req.user, req.body);
  res.json({ ticket: viewForAdmin(ticket) });
}));

export default router;
