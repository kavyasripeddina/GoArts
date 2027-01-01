// GoArts AI - What an account has used of its monthly plan allowance
import { db } from '../db/inMemoryDb.js';
import { getArtistSubscriptionState, getUserSubscriptionState } from './subscriptionAccess.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Start of the current calendar month in India, whatever time zone the server runs in. */
export function monthStart(at = Date.now()) {
  const ist = new Date(at + IST_OFFSET_MS);
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - IST_OFFSET_MS;
}

const thisMonth = (item) => new Date(item.createdAt).getTime() >= monthStart();
const isLive = (booking) => !['cancelled', 'declined'].includes(booking.status);

export const artistBookingsUsed = (artistId) =>
  (db.bookings || []).filter((b) => b.artistId === artistId && isLive(b) && thisMonth(b)).length;

/** Requests the customer sent. Bookings that came from their own open gig count as the gig, not again here. */
export const customerRequestsUsed = (userId) =>
  (db.bookings || []).filter((b) => b.customerId === userId && !b.eventId && isLive(b) && thisMonth(b)).length;

/** Gig posts count even after they are closed, so that reposting does not reset the allowance. */
export const customerGigsUsed = (userId) =>
  (db.events || []).filter((e) => e.customerId === userId && thisMonth(e)).length;

/** Returns why the artist cannot take on another booking this month, or null when they can. */
export function getArtistLimitBlock(artist) {
  const { monthlyBookingLimit: limit, planName } = getArtistSubscriptionState(artist);
  if (limit === null || artistBookingsUsed(artist.id) < limit) return null;
  return { limit, planName };
}

/** Returns a message when a customer's plan does not allow another request or gig this month. */
export function getCustomerLimitBlock(user, kind) {
  if (user.role !== 'customer') return null;
  const sub = getUserSubscriptionState(user);
  const [limit, used, label] = kind === 'gig'
    ? [sub.monthlyGigLimit, customerGigsUsed(user.id), 'open gig posts']
    : [sub.monthlyBookingLimit, customerRequestsUsed(user.id), 'booking requests'];
  if (limit === null || used < limit) return null;
  const next = sub.planId === 'free' ? 'Basic gives you 10 a month, and Pro and Elite are unlimited.' : 'Pro and Elite are unlimited.';
  return `You have used all ${limit} ${label} in your ${sub.planName} plan this month. ${next}`;
}
