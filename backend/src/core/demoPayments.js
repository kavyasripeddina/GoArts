// GoArts AI - Practice payments for presentations. An admin switches them on; they move no money.
// They work only while no Razorpay keys are set, and switch themselves off after a day.
import env from '../config/env.js';
import { db, now, saveItem } from '../db/inMemoryDb.js';

const DOC_ID = 'demo_payments';
export const DEMO_HOURS = 24;

export const canUseDemo = () => env.payments.mode === 'unavailable';

/** When the demo ends, or null while it is off. */
export function demoEndsAt() {
  if (!canUseDemo()) return null;
  const until = (db.systemSettings || []).find((s) => s.id === DOC_ID)?.until;
  return until && new Date(until).getTime() > Date.now() ? until : null;
}

/** When the demo that is running now was switched on, or null while it is off. */
export const demoStartedAt = () =>
  (demoEndsAt() ? db.systemSettings.find((s) => s.id === DOC_ID).startedAt || null : null);

/** 'razorpay', 'simulated' or 'unavailable', as it stands right now. */
export const paymentMode = () => (demoEndsAt() ? 'simulated' : env.payments.mode);

export async function setDemo(on, adminId) {
  const startedAt = on ? demoStartedAt() || now() : null;
  const until = on ? new Date(Date.now() + DEMO_HOURS * 60 * 60 * 1000).toISOString() : null;
  await saveItem('systemSettings', { id: DOC_ID, startedAt, until, updatedBy: adminId, updatedAt: now() });
}

// Plans, shows and reviews that came from a demo payment count only while the demo is on.
const demoOver = () => paymentMode() !== 'simulated';
export const isLapsedDemoPlan = (membership) => membership.source === 'simulated' && demoOver();
export const publicBookings = () =>
  (demoOver() ? (db.bookings || []).filter((b) => !b.isDemoPaid) : db.bookings || []);
export function publishedReviews() {
  const reviews = (db.reviews || []).filter((r) => r.isPublished);
  if (!demoOver()) return reviews;
  const demoIds = new Set((db.bookings || []).filter((b) => b.isDemoPaid).map((b) => b.id));
  return demoIds.size ? reviews.filter((r) => !demoIds.has(r.bookingId)) : reviews;
}
