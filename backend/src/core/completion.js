// GoArts AI - A show is complete only when both sides agree
// The artist says the show is done, then the customer confirms it. If the customer does not
// answer, an admin decides. Nothing here completes a booking on the artist's word alone.
import { db, now, updateById } from '../db/inMemoryDb.js';
import { paymentMode } from './demoPayments.js';
import { ConflictError } from './errors.js';
import { withLock } from './locks.js';
import { inr, notify, notifyAdmins } from './notify.js';

const DAY_MS = 24 * 60 * 60 * 1000;
export const REMIND_AFTER_DAYS = 1;
export const ADMIN_AFTER_DAYS = 3;

const isDisputed = (b) => b.dispute?.status === 'open';
const todayInIndia = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
const artistOf = (b) => db.artists.find((a) => a.id === b.artistId);
const customerLink = { link: '/dashboard?tab=bookings' };
const artistLink = { link: '/artist/dashboard?tab=bookings' };

/** Reached on the event day. A running demo may go through the whole flow in one sitting. */
export const isShowDay = (b) =>
  String(b.eventDate).slice(0, 10) <= todayInIndia() || Boolean(b.isDemoPaid && paymentMode() === 'simulated');

const isPaidAndOpen = (b) => b.status === 'confirmed' && ['advance_paid', 'fully_paid'].includes(b.paymentStatus);
export const canMarkPerformed = (b) => isPaidAndOpen(b) && !b.completion?.performedAt && !isDisputed(b) && isShowDay(b);
export const canConfirmShow = (b) => isPaidAndOpen(b) && Boolean(b.completion?.performedAt) && !isDisputed(b);

/** Counts shown on the artist's profile, always taken from the bookings themselves. */
export async function syncArtistCounters(artist) {
  const bookings = db.bookings.filter((b) => b.artistId === artist.id);
  const count = (...statuses) => bookings.filter((b) => statuses.includes(b.status)).length;
  await updateById('artists', artist.id, {
    totalBookings: bookings.length,
    completedBookings: count('completed'),
    cancelledBookings: count('cancelled', 'declined'),
    responseRate: bookings.length ? Math.round(((bookings.length - count('requested')) / bookings.length) * 100) : 0,
  });
}

/** The artist says the show is done. The booking stays confirmed until the customer agrees. */
export async function markPerformed(booking) {
  if (!canMarkPerformed(booking)) {
    throw new ConflictError(
      booking.completion?.performedAt ? 'You have already told the customer that the show is done.'
        : isDisputed(booking) ? 'A problem was reported on this booking. GoArts is looking at it.'
          : !isPaidAndOpen(booking) ? 'Only a confirmed booking with its advance paid can be marked as done.'
            : 'You can mark the show as done from the event date.'
    );
  }
  const saved = await updateById('bookings', booking.id, { completion: { performedAt: now() }, updatedAt: now() });
  await notify(booking.customerId, 'show_done',
    `${artistOf(booking)?.displayName || 'The artist'} says your ${booking.eventType} show is done. Please confirm it happened, or report a problem.`, customerLink);
  return saved;
}

export async function confirmShow(booking) {
  if (!canConfirmShow(booking)) {
    throw new ConflictError(
      isDisputed(booking) ? 'A problem was reported on this booking. GoArts is looking at it.'
        : booking.status === 'completed' ? 'This show is already confirmed.'
          : 'You can confirm the show once the artist says it is done.'
    );
  }
  return completeBooking(booking, { by: 'customer' });
}

/** Completes a booking, so its balance falls due. The caller holds the booking lock and has checked any dispute. */
export async function completeBooking(booking, { by }) {
  const saved = await updateById('bookings', booking.id, {
    status: 'completed',
    completion: { ...(booking.completion || {}), confirmedAt: now(), confirmedBy: by },
    updatedAt: now(),
  });
  const artist = artistOf(booking);
  if (artist) await syncArtistCounters(artist);

  const isPaid = saved.paymentStatus === 'fully_paid';
  const due = Number(saved.quotedPrice || saved.budget || 0) - Number(saved.paidAmount || 0);
  const who = by === 'admin' ? 'GoArts confirmed' : 'You confirmed';
  await notify(saved.customerId, 'booking_completed',
    `${who} that the show with ${artist?.displayName || 'the artist'} happened. ${isPaid ? 'Everything is paid.' : `Please pay the remaining ${inr(due)}.`}`, customerLink);
  await notify(artist?.userId, 'booking_completed',
    `${by === 'admin' ? 'GoArts' : 'The customer'} confirmed your ${saved.eventType} show. ${isPaid ? 'Everything is paid.' : `The customer now pays the remaining ${inr(due)}.`}`, artistLink);
  return saved;
}

/** Hourly: nudges whoever has not answered, and hands unanswered shows to the admins. */
export async function sweepCompletions(at = Date.now()) {
  const today = new Date(at + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  for (const { id } of db.bookings.filter((b) => isPaidAndOpen(b) && !isDisputed(b))) {
    await withLock(`booking:${id}`, async () => {
      const b = db.bookings.find((x) => x.id === id);
      if (!b || !isPaidAndOpen(b) || isDisputed(b)) return;
      const done = b.completion || {};
      const artist = artistOf(b);
      const stamp = (fields) => updateById('bookings', id, { completion: { ...done, ...fields } });

      if (!done.performedAt) {
        if (done.nudgedAt || String(b.eventDate).slice(0, 10) >= today) return;
        await stamp({ nudgedAt: now() });
        await notify(artist?.userId, 'show_reminder',
          `Your ${b.eventType} show was on ${b.eventDate}. If it happened, mark it as done so the customer can confirm and pay the rest.`, artistLink);
        return;
      }
      const days = (at - new Date(done.performedAt).getTime()) / DAY_MS;
      if (days >= ADMIN_AFTER_DAYS && !done.escalatedAt) {
        await stamp({ escalatedAt: now() });
        await notifyAdmins('show_needs_decision',
          `Decision needed: ${artist?.displayName || 'An artist'} says booking #${id.slice(0, 8)} is done, but the customer has not answered for ${ADMIN_AFTER_DAYS} days.`);
        for (const [userId, link] of [[b.customerId, customerLink], [artist?.userId, artistLink]]) {
          await notify(userId, 'show_needs_decision',
            `The ${b.eventType} show on ${b.eventDate} was not confirmed in ${ADMIN_AFTER_DAYS} days, so GoArts will check and decide.`, link);
        }
      } else if (days >= REMIND_AFTER_DAYS && !done.remindedAt && !done.escalatedAt) {
        await stamp({ remindedAt: now() });
        await notify(b.customerId, 'show_reminder',
          `Did your ${b.eventType} show on ${b.eventDate} happen? Please confirm it or report a problem. After ${ADMIN_AFTER_DAYS} days GoArts will decide.`, customerLink);
      }
    });
  }
}
