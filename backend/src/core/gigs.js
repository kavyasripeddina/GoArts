// GoArts AI - Who sees what on the Open Gig Board, and which changes a gig allows
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { db } from '../db/inMemoryDb.js';
import { isArtistIdVerified } from './verification.js';

export const isAdminUser = (user) => user?.role === 'admin' || user?.role === 'super_admin';

/** The signed-in user on a public route, or null. Never blocks the request. */
export function optionalUser(req) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(header.split(' ')[1], env.jwt.secret);
    const session = decoded.jti && (db.sessions || []).find((s) => s.id === decoded.jti);
    if (session?.revokedAt) return null;
    const user = (db.users || []).find((u) => u.id === decoded.id);
    return user?.isActive ? user : null;
  } catch {
    return null;
  }
}

/** Today's date in India, as YYYY-MM-DD. */
export const todayInIndia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isRealDate = (value) =>
  DATE.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

/** Older gigs may hold free-text dates. Those never count as past. */
export const isPastDate = (value) => {
  const day = String(value || '').slice(0, 10);
  return isRealDate(day) && day < todayInIndia();
};

export const artistOf = (user) => (user ? (db.artists || []).find((a) => a.userId === user.id) : null) || null;

/** The booking an accepted pitch created. Gigs accepted before bookingId was stored are matched by their details. */
export function bookingForGig(event) {
  if (event.bookingId) return db.bookings.find((b) => b.id === event.bookingId) || null;
  const accepted = (db.proposals || []).find((p) => p.id === event.acceptedProposalId);
  if (!accepted) return null;
  return (
    db.bookings.find(
      (b) => b.artistId === accepted.artistId && b.eventDate === event.eventDate && b.eventType === event.title
    ) || null
  );
}

/** A booked gig can be opened again only once its booking has fallen through. */
export const canReopenBooked = (event) =>
  event.status === 'booked' && ['cancelled', 'declined'].includes(bookingForGig(event)?.status);

const withArtist = (proposal) => {
  const artist = (db.artists || []).find((a) => a.id === proposal.artistId);
  return {
    ...proposal,
    artist: artist
      ? {
          id: artist.id,
          displayName: artist.displayName,
          category: artist.category,
          image: artist.image,
          city: artist.city,
          rating: artist.rating,
          reviewCount: artist.reviewCount,
          verified: isArtistIdVerified(artist),
          aadhaarVerified: isArtistIdVerified(artist),
        }
      : null,
  };
};

/** Quotes and pitch messages go only to the gig's owner and admins. An artist sees their own pitch. */
export function presentGig(event, viewer = null) {
  const customer = (db.users || []).find((u) => u.id === event.customerId);
  const all = (db.proposals || []).filter((p) => p.eventId === event.id);
  const live = all.filter((p) => p.status !== 'withdrawn');
  const mayReview = Boolean(viewer) && (isAdminUser(viewer) || viewer.id === event.customerId);
  const ownArtist = artistOf(viewer);
  const mine = ownArtist ? live.find((p) => p.artistId === ownArtist.id) || null : null;

  return {
    ...event,
    isPast: isPastDate(event.eventDate),
    proposalCount: live.length,
    proposals: mayReview ? live.map(withArtist) : [],
    myProposal: mine,
    ...(mayReview ? { canReopen: canReopenBooked(event) } : {}),
    customer: customer
      ? {
          id: customer.id,
          name: customer.name,
          city: customer.city,
          isVerified: customer.isVerified,
          aadhaarVerified: customer.aadhaarVerified,
        }
      : null,
  };
}
