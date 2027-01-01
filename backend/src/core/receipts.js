// GoArts AI - Proof of payment that the customer, the artist and admins read from the same record
import crypto from 'node:crypto';
import { db } from '../db/inMemoryDb.js';
import { isRealPayment } from './adminMetrics.js';
import { ForbiddenError, NotFoundError } from './errors.js';

const sum = (list, pick) => list.reduce((total, x) => total + Number(pick(x) || 0), 0);
const paidOn = (p) => p.paidAt || p.createdAt;

/** 'real', 'demo', 'test' (Razorpay test keys), or 'unverified' for records no gateway stands behind. */
export function paymentKind(p) {
  if (p.gateway === 'simulated') return 'demo';
  if (isRealPayment(p)) return 'real';
  return p.gateway === 'razorpay' ? 'test' : 'unverified';
}

/** Same payment, same number, for everyone who opens it. */
export function receiptNumber(p) {
  const day = new Date(new Date(paidOn(p)).getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10).replaceAll('-', '');
  return `GA-${day}-${crypto.createHash('sha256').update(p.id).digest('hex').slice(0, 8).toUpperCase()}`;
}

const TITLES = { advance: '50% advance', balance: 'Remaining 50%' };

export function getReceipt(paymentId, user) {
  const p = db.payments.find((x) => x.id === paymentId && x.status === 'success');
  if (!p) throw new NotFoundError('Payment not found.');
  const booking = p.bookingId ? db.bookings.find((b) => b.id === p.bookingId) : null;
  const artist = booking && db.artists.find((a) => a.id === booking.artistId);
  const isPayer = (p.customerId || p.userId || booking?.customerId) === user.id;
  const isArtist = Boolean(artist && artist.userId === user.id);
  const isAdmin = ['admin', 'super_admin'].includes(user.role);
  if (!isPayer && !isArtist && !isAdmin) throw new ForbiddenError('This receipt belongs to another account.');

  const payer = db.users.find((u) => u.id === (p.customerId || p.userId || booking?.customerId));
  const membership = p.membershipId && db.memberships.find((m) => m.id === p.membershipId);
  const receipt = {
    id: p.id,
    number: receiptNumber(p),
    kind: paymentKind(p),
    amount: Number(p.amount),
    paidAt: paidOn(p),
    method: p.gateway === 'simulated' ? 'Demo' : p.paymentMethod || 'Online',
    reference: p.transactionRef || p.gatewayPaymentId || p.id,
    paidBy: payer?.name || 'Customer',
    title: booking ? TITLES[p.milestone] || 'Booking payment' : `${membership?.scopedPlanName || 'GoArts'} plan, 30 days`,
    refund: p.refundStatus ? { status: p.refundStatus, amount: Number(p.refundedAmount || 0) } : null,
    booking: null,
  };
  if (booking) {
    const total = Number(booking.quotedPrice || booking.budget || 0);
    const upToNow = db.payments.filter((x) => x.bookingId === booking.id && x.status === 'success' &&
      (!x.refundStatus || x.id === p.id || x.refundStatus === 'declined') && new Date(paidOn(x)) <= new Date(paidOn(p)));
    const paidSoFar = sum(upToNow, (x) => x.amount);
    receipt.booking = {
      id: booking.id,
      artist: artist?.displayName || 'Artist',
      eventType: booking.eventType,
      eventDate: booking.eventDate,
      city: booking.eventLocation?.city || '',
      total,
      paidSoFar,
      remaining: Math.max(0, total - paidSoFar),
      ...(isArtist || isAdmin ? { commission: booking.platformCommission, artistEarnings: booking.artistEarnings } : {}),
    };
  }
  return receipt;
}

/** Everything one person has paid, newest first. */
export const myPayments = (userId) => db.payments
  .filter((p) => p.status === 'success' && (p.userId || p.customerId) === userId)
  .sort((a, b) => new Date(paidOn(b)) - new Date(paidOn(a)))
  .map((p) => ({
    id: p.id, purpose: p.purpose || 'booking', planId: p.planId || null, milestone: p.milestone || null,
    amount: Number(p.amount), paidAt: paidOn(p), kind: paymentKind(p), number: receiptNumber(p),
  }));
