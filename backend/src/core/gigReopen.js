// GoArts AI - Gig alerts for artists, and putting a gig back on the board when its booking falls through
import { db, updateById } from '../db/inMemoryDb.js';
import { getArtistSubscriptionState, getUserSubscriptionState } from './subscriptionAccess.js';
import { bookingForGig, isPastDate } from './gigs.js';
import { withLock } from './locks.js';
import { inr, notify } from './notify.js';

/** Tells artists in the gig's category about it. Elite artists hear first, then Pro, and both always hear.
 *  Free and Basic artists share five places, unless the customer's own plan (Pro or Elite) alerts everyone. */
export async function alertArtists(event, { skipArtistIds = [], intro = 'New Event Gig Alert' } = {}) {
  const wanted = event.category.toLowerCase();
  const rank = (sub) => (sub.isElite ? 2 : sub.isPro ? 1 : 0);
  const ranked = (db.artists || [])
    .filter((a) => {
      const own = (a.category || '').toLowerCase();
      return own && a.status === 'approved' && !skipArtistIds.includes(a.id) && (own.includes(wanted) || wanted.includes(own));
    })
    .map((a) => ({ a, rank: rank(getArtistSubscriptionState(a)) }))
    .sort((x, y) => y.rank - x.rank);
  const alertEveryone = getUserSubscriptionState(event.customerId).isPro;
  const standard = ranked.filter((x) => x.rank === 0).slice(0, alertEveryone ? undefined : 5);
  for (const { a } of [...ranked.filter((x) => x.rank > 0), ...standard]) {
    await notify(
      a.userId,
      'new_open_gig',
      `${intro}: "${event.title}" in ${event.city} for ${event.category}. Budget: ${inr(event.budget)}. Apply now!`,
      { link: `/events?gig=${event.id}` }
    );
  }
}

/** Takes a booked gig off its fallen-through booking. The chosen pitch is spent, and the artists who lost out
 *  to it are back in the running and told so. Pitches the customer declined themselves stay declined. */
export async function releaseGig(event, changes) {
  const back = (db.proposals || []).filter((p) => p.eventId === event.id && p.status === 'not_selected');
  await updateById('proposals', event.acceptedProposalId, { status: 'withdrawn' });
  for (const p of back) await updateById('proposals', p.id, { status: 'pending' });
  const updated = await updateById('events', event.id, { ...changes, acceptedProposalId: null, bookingId: null });

  if (updated.status === 'open') {
    for (const p of back) {
      const artist = db.artists.find((a) => a.id === p.artistId);
      await notify(
        artist?.userId,
        'gig_reopened',
        `"${event.title}" is open again. Your pitch of ${inr(p.quoteAmount)} is back with the customer.`,
        { link: '/events?tab=my_pitches' }
      );
    }
  }
  return { updated, backInRunning: back.map((p) => p.artistId) };
}

/** When the booked artist cancels, the gig goes straight back on the board. Returns the gig, or null when the
 *  booking did not come from a gig or the event date has passed. */
export async function reopenGigAfterArtistCancels(booking) {
  const findGig = () =>
    (db.events || []).find((e) => e.status === 'booked' && bookingForGig(e)?.id === booking.id);
  const gig = findGig();
  if (!gig) return null;
  return withLock(`gig:${gig.id}`, async () => {
    const event = findGig(); // the customer may have deleted or reopened it while we waited
    if (!event || isPastDate(event.eventDate)) return null;
    const { updated, backInRunning } = await releaseGig(event, { status: 'open' });
    await alertArtists(updated, { skipArtistIds: [booking.artistId, ...backInRunning], intro: 'Gig open again' });
    return updated;
  });
}
