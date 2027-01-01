// GoArts AI - Support questions and complaints, and holding a booking while an admin looks into one
// Each person has their own private conversation with GoArts. A complaint about a live booking puts that
// booking on hold (booking.dispute) until an admin decides or the person who reported it withdraws.
import { db, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from './errors.js';
import { withLock } from './locks.js';
import { notify, notifyAdmins } from './notify.js';
import { flagBookingRefund } from './payments.js';
import { getUserSubscriptionState } from './subscriptionAccess.js';

export const MAX_TEXT = 2000;
const MIN_TEXT = 10;
const MAX_OPEN = 5;
const MAX_MESSAGES = 200;

/** What a person can write about. Booking topics depend on which side of the booking they are on. */
export const TOPICS = {
  general: {
    question: 'I have a question',
    payment: 'Payment or refund',
    account: 'My account or ID check',
    report_person: 'Report a fake or abusive person',
    not_working: 'Something is not working',
    other: 'Something else',
  },
  customer: {
    no_show: 'The artist did not come',
    incomplete: 'The show was cut short or not as agreed',
    payment: 'Problem with a payment',
    fraud: 'Fraud, or asked to pay outside GoArts',
    behaviour: 'Rude or unsafe behaviour',
    other: 'Something else',
  },
  artist: {
    not_confirmed: 'I performed but the customer does not agree',
    not_paid: 'The customer is not paying',
    event_changed: 'The event was cancelled or changed',
    fraud: 'Fraud, or asked to deal outside GoArts',
    behaviour: 'Rude or unsafe behaviour',
    other: 'Something else',
  },
};
const COMPLAINT_TOPICS = ['report_person'];

export const OUTCOMES = {
  performed: 'The performance took place',
  not_performed: 'The performance did not take place',
  continue: 'The booking continues as before',
};

export const isOnHold = (booking) => booking?.dispute?.status === 'open';
export const HOLD_MESSAGE = 'This booking is on hold while GoArts looks into a reported problem.';

const findTicket = (id) => (db.supportTickets || []).find((t) => t.id === id);
const findBooking = (id) => db.bookings.find((b) => b.id === id);
const artistOf = (booking) => db.artists.find((a) => a.id === booking.artistId);
const ticketsFor = (bookingId) => (db.supportTickets || []).filter((t) => t.bookingId === bookingId);
const shortId = (booking) => `#${booking.id.slice(0, 8)}`;
const home = (userId) => (db.users.find((u) => u.id === userId)?.role === 'artist' ? '/artist/dashboard' : '/dashboard');
const ticketLink = (ticket) => `${home(ticket.userId)}?tab=support&ticket=${ticket.id}`;
const adminLink = (ticket) => `/admin?tab=support&ticket=${ticket.id}`;

export function bookingSide(booking, user) {
  if (booking.customerId === user.id) return 'customer';
  return artistOf(booking)?.userId === user.id ? 'artist' : null;
}

const sideUserId = (booking, side) => (side === 'customer' ? booking.customerId : artistOf(booking)?.userId);

// Live bookings can be held. After an admin has settled whether the show took place, that stands.
const canHold = (booking) =>
  ['confirmed', 'completed'].includes(booking.status) && !['performed', 'not_performed'].includes(booking.dispute?.outcome);

export function cleanText(value, { min = 1, label = 'message' } = {}) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min) {
    throw new BadRequestError(min > 1 ? `Please write your ${label} in a sentence or two.` : `Please write a ${label}.`);
  }
  if (text.length > MAX_TEXT) throw new BadRequestError(`Please keep your ${label} under ${MAX_TEXT} characters.`);
  return text;
}

const newMessage = (from, sender, text) => ({ id: newId(), from, senderId: sender.id, senderName: sender.name, text, createdAt: now() });

function buildTicket(user, { kind, topic, topicLabel, side = null, booking = null, isResponse = false, text }) {
  return {
    id: newId(), userId: user.id, kind, topic, topicLabel, side, bookingId: booking?.id || null, isResponse,
    isPriority: getUserSubscriptionState(user).isElite,
    status: 'open', // 'open' = GoArts answers next, 'answered' = the person answers next, 'closed'
    outcome: null, closedBy: null, hasUnreadReply: false,
    messages: [newMessage('user', user, text)],
    createdAt: now(), lastMessageAt: now(),
  };
}

function assertRoomForMore(user) {
  const open = (db.supportTickets || []).filter((t) => t.userId === user.id && t.status === 'open' && !t.bookingId).length;
  if (open >= MAX_OPEN) {
    throw new ConflictError(`You already have ${MAX_OPEN} requests waiting for an answer. Please add to one of those.`);
  }
}

const topicLabel = (group, topic) => {
  if (!Object.hasOwn(TOPICS[group], topic || '')) throw new BadRequestError('Please choose what this is about.');
  return TOPICS[group][topic];
};

export async function openGeneralTicket(user, { topic, message }) {
  const label = topicLabel('general', topic);
  const text = cleanText(message, { min: MIN_TEXT });
  return withLock(`support:${user.id}`, async () => {
    assertRoomForMore(user);
    const kind = COMPLAINT_TOPICS.includes(topic) ? 'complaint' : 'question';
    const ticket = buildTicket(user, { kind, topic, topicLabel: label, text });
    await saveItem('supportTickets', ticket);
    await notifyAdmins('support_request', `${user.name} asked for help: ${label}.`, { link: adminLink(ticket) });
    return ticket;
  });
}

/** Opens a complaint about a booking and puts a live booking on hold. Call with the booking lock held.
 *  A person has one open complaint per booking: asking again returns it. If the other side already reported
 *  this booking, the new ticket is this person's side of the same case. */
export async function openBookingComplaint({ booking, user, side, category, message }) {
  const existing = ticketsFor(booking.id).find((t) => t.userId === user.id && t.status !== 'closed');
  // An older question from before the booking was confirmed must not stop a real complaint from holding it.
  if (existing && (isOnHold(booking) || !canHold(booking))) return { ticket: existing, isNew: false };
  const label = topicLabel(side, category);
  const text = cleanText(message, { min: MIN_TEXT });
  const isResponse = isOnHold(booking);
  const ticket = buildTicket(user, { kind: 'complaint', topic: category, topicLabel: label, side, booking, isResponse, text });
  await saveItem('supportTickets', ticket);

  const holds = !isResponse && canHold(booking);
  if (holds) {
    await updateById('bookings', booking.id, {
      dispute: { status: 'open', ticketId: ticket.id, openedBy: side, openedAt: now() },
    });
    const otherId = sideUserId(booking, side === 'customer' ? 'artist' : 'customer');
    await notify(otherId, 'booking_on_hold',
      `The ${side} reported a problem with booking ${shortId(booking)} (${booking.eventType}). It is on hold until GoArts decides. Please tell us your side.`,
      { bookingId: booking.id, link: `${home(otherId)}?tab=support&report=${booking.id}` });
  }
  await notifyAdmins('support_complaint',
    isResponse
      ? `${user.name} gave their side about booking ${shortId(booking)}.`
      : `Complaint from ${user.name}: ${label}. Booking ${shortId(booking)}${holds ? ' is on hold until you decide' : ''}.`,
    { bookingId: booking.id, link: adminLink(ticket) });
  return { ticket, isNew: true };
}

export async function addMessage(ticketId, sender, isAdmin, value) {
  const text = cleanText(value);
  return withLock(`ticket:${ticketId}`, async () => {
    const ticket = findTicket(ticketId);
    if (!ticket || (!isAdmin && ticket.userId !== sender.id)) throw new NotFoundError('Request not found.');
    if (ticket.messages.length >= MAX_MESSAGES) throw new ConflictError('This conversation is full. Please start a new request.');
    const updated = await updateById('supportTickets', ticket.id, {
      messages: [...ticket.messages, newMessage(isAdmin ? 'admin' : 'user', sender, text)],
      lastMessageAt: now(),
      // Writing on a closed request opens the conversation again. It does not put a booking back on hold.
      ...(isAdmin ? { status: 'answered', hasUnreadReply: true } : { status: 'open', hasUnreadReply: false }),
    });
    if (isAdmin) {
      await notify(ticket.userId, 'support_reply', `GoArts replied to your request "${ticket.topicLabel}".`, { link: ticketLink(ticket) });
    } else if (ticket.status !== 'open') {
      await notifyAdmins('support_request', `${sender.name} wrote again about "${ticket.topicLabel}".`, { link: adminLink(ticket) });
    }
    return updated;
  });
}

export async function markRead(ticketId, user) {
  const ticket = findTicket(ticketId);
  if (!ticket || ticket.userId !== user.id) throw new NotFoundError('Request not found.');
  const link = ticketLink(ticket);
  for (const n of db.notifications.filter((x) => x.userId === user.id && !x.isRead && x.link === link)) {
    await updateById('notifications', n.id, { isRead: true });
  }
  return ticket.hasUnreadReply ? updateById('supportTickets', ticket.id, { hasUnreadReply: false }) : ticket;
}

const closeTicket = (id, changes) =>
  withLock(`ticket:${id}`, () => updateById('supportTickets', id, { status: 'closed', closedAt: now(), ...changes }));

/** Runs fn holding the booking lock when the ticket is about a booking. */
async function withTicketBooking(ticketId, fn) {
  const ticket = findTicket(ticketId);
  if (!ticket) throw new NotFoundError('Request not found.');
  if (!ticket.bookingId) return fn(ticket, null);
  return withLock(`booking:${ticket.bookingId}`, () => fn(findTicket(ticketId), findBooking(ticket.bookingId)));
}

const isHoldingTicket = (ticket, booking) => isOnHold(booking) && booking.dispute.ticketId === ticket.id;

/** The person is satisfied, or an admin has nothing more to do. Closing the complaint that holds a booking
 *  lifts the hold, so only the person who reported it may do that. Admins record a decision instead. */
export function closeRequest(ticketId, user, isAdmin) {
  return withTicketBooking(ticketId, async (ticket, booking) => {
    if (!isAdmin && ticket.userId !== user.id) throw new NotFoundError('Request not found.');
    if (ticket.status === 'closed') return ticket;
    const holding = isHoldingTicket(ticket, booking);
    if (isAdmin && isOnHold(booking)) throw new ConflictError('This booking is on hold. Record a decision to close the complaint.');
    if (holding) {
      await updateById('bookings', booking.id, { dispute: { ...booking.dispute, status: 'resolved', outcome: 'continue', resolvedAt: now(), resolvedBy: 'reporter' } });
      for (const t of ticketsFor(booking.id).filter((x) => x.isResponse && x.status !== 'closed')) {
        await closeTicket(t.id, { closedBy: 'reporter', outcome: 'continue' });
      }
      const otherId = sideUserId(booking, ticket.side === 'customer' ? 'artist' : 'customer');
      await notify(otherId, 'booking_hold_lifted',
        `The ${ticket.side} withdrew the problem they reported on booking ${shortId(booking)}. The booking continues as before.`,
        { bookingId: booking.id, link: `${home(otherId)}?tab=bookings` });
      await notifyAdmins('support_complaint', `${user.name} withdrew the complaint about booking ${shortId(booking)}.`, { link: adminLink(ticket) });
    }
    return closeTicket(ticket.id, {
      closedBy: isAdmin ? 'admin' : 'user', ...(holding ? { outcome: 'continue' } : {}), ...(isAdmin ? {} : { hasUnreadReply: false }),
    });
  });
}

/** Brings the artist's counters in line with their bookings. */
async function syncArtistCounters(booking) {
  const artist = artistOf(booking);
  if (!artist) return;
  const all = db.bookings.filter((b) => b.artistId === artist.id);
  await updateById('artists', artist.id, {
    totalBookings: all.length,
    completedBookings: all.filter((b) => b.status === 'completed').length,
    cancelledBookings: all.filter((b) => ['cancelled', 'declined'].includes(b.status)).length,
  });
}

/** An admin settles a held booking. Both sides are told the decision and the note. */
export function decideComplaint(ticketId, admin, { outcome, note }) {
  if (!Object.hasOwn(OUTCOMES, outcome || '')) throw new BadRequestError('Please choose a decision.');
  const text = cleanText(note, { min: MIN_TEXT, label: 'note' });
  return withTicketBooking(ticketId, async (ticket, booking) => {
    if (!booking) throw new NotFoundError('The booking for this complaint no longer exists.');
    if (!isOnHold(booking)) throw new ConflictError('This booking is not on hold, so there is nothing to decide.');

    let updated = await updateById('bookings', booking.id, {
      dispute: { ...booking.dispute, status: 'resolved', outcome, resolvedAt: now(), resolvedBy: 'admin', note: text },
    });
    if (outcome === 'performed' && booking.status !== 'completed') {
      updated = await updateById('bookings', booking.id, { status: 'completed' });
      await syncArtistCounters(updated);
    }
    if (outcome === 'not_performed') {
      updated = await updateById('bookings', booking.id, {
        status: 'cancelled', cancelReason: 'GoArts decided that the performance did not take place.',
      });
      await syncArtistCounters(updated);
      await flagBookingRefund(updated, 'GoArts decided that the performance did not take place.');
    }

    const message = `GoArts decision on booking ${shortId(booking)}: ${OUTCOMES[outcome].toLowerCase()}. ${text}`;
    for (const t of ticketsFor(booking.id).filter((x) => x.status !== 'closed')) {
      await withLock(`ticket:${t.id}`, () => {
        const current = findTicket(t.id);
        return updateById('supportTickets', t.id, {
          status: 'closed', closedAt: now(), closedBy: 'admin', outcome, hasUnreadReply: true, lastMessageAt: now(),
          messages: [...current.messages, newMessage('admin', admin, `Decision: ${OUTCOMES[outcome]}.\n\n${text}`)],
        });
      });
    }
    for (const side of ['customer', 'artist']) {
      const userId = sideUserId(booking, side);
      await notify(userId, 'complaint_decided', message, { bookingId: booking.id, link: `${home(userId)}?tab=bookings` });
    }
    await saveItem('auditLogs', {
      id: newId(), adminId: admin.id, action: 'complaint_decided', targetType: 'booking', targetId: booking.id,
      details: { outcome, note: text, ticketId: ticket.id }, createdAt: now(),
    });
    return { ticket: findTicket(ticketId), booking: updated };
  });
}

// ── What each reader sees ──────────────────────────────────
function bookingSummary(booking) {
  if (!booking) return null;
  return {
    id: booking.id, eventType: booking.eventType, eventDate: booking.eventDate, city: booking.eventLocation?.city || '',
    status: booking.status, customerId: booking.customerId,
    customerName: db.users.find((u) => u.id === booking.customerId)?.name || 'Customer',
    artistName: artistOf(booking)?.displayName || 'Artist',
  };
}

/** For the person who wrote in. Admins appear as "GoArts", not by name. */
export function viewForUser(ticket) {
  const booking = ticket.bookingId ? findBooking(ticket.bookingId) : null;
  return {
    ...ticket,
    messages: ticket.messages.map(({ senderId, ...m }) => (m.from === 'admin' ? { ...m, senderName: 'GoArts' } : m)),
    booking: bookingSummary(booking),
    isOnHold: isOnHold(booking),
    isHolding: Boolean(booking) && isHoldingTicket(ticket, booking),
  };
}

const contact = (userId) => {
  const u = db.users.find((x) => x.id === userId);
  return { id: userId, name: u?.name || 'Deleted account', email: u?.email || '', phone: u?.phone || '', role: u?.role || '' };
};

export function viewForAdmin(ticket) {
  const booking = ticket.bookingId ? findBooking(ticket.bookingId) : null;
  return {
    ...ticket,
    person: contact(ticket.userId),
    booking: booking && {
      ...bookingSummary(booking),
      total: booking.quotedPrice || booking.budget || 0,
      paidAmount: booking.paidAmount || 0,
      isDemoPaid: Boolean(booking.isDemoPaid),
      chatEnabled: Boolean(booking.chatEnabled),
      messageCount: (db.messages || []).filter((m) => m.bookingId === booking.id).length,
      dispute: booking.dispute || null,
    },
    otherSide: booking && ticket.side ? contact(sideUserId(booking, ticket.side === 'customer' ? 'artist' : 'customer')) : null,
    otherTickets: booking
      ? ticketsFor(booking.id).filter((t) => t.id !== ticket.id).map((t) => ({
        id: t.id, side: t.side, name: contact(t.userId).name, topicLabel: t.topicLabel, text: t.messages[0].text, status: t.status, createdAt: t.createdAt,
      }))
      : [],
    isOnHold: isOnHold(booking),
  };
}

/** True while an admin still has something to do: a message to answer or a held booking to settle. */
export const needsAdmin = (ticket) =>
  ticket.status === 'open' || (ticket.status === 'answered' && Boolean(ticket.bookingId) && isOnHold(findBooking(ticket.bookingId)));

/** The booking a person wants to report, if it is theirs. */
export function ownBooking(bookingId, user) {
  const booking = findBooking(bookingId);
  if (!booking) throw new NotFoundError('Booking not found.');
  const side = bookingSide(booking, user);
  if (!side) throw new ForbiddenError('You can only report a problem with your own booking.');
  return { booking, side };
}
