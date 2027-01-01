// GoArts AI - Payment orders, settlement and refunds
// A booking or plan changes only in settleOrder(), and only with a payment the gateway
// reports as captured for the exact order and amount.
import env from '../config/env.js';
import { db, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';
import { AppError, BadRequestError, ConflictError, ForbiddenError, NotFoundError } from './errors.js';
import { canUseDemo, paymentMode } from './demoPayments.js';
import { withLock } from './locks.js';
import { logger } from './logger.js';
import { activateMembership, buildMembership, getPlan, getPurchaseBlock } from './memberships.js';
import { inr, notify, notifyAdmins } from './notify.js';
import {
  GatewayError, captureGatewayPayment, createGatewayOrder, fetchGatewayOrderPayments,
  fetchGatewayPayment, refundGatewayPayment,
} from '../services/razorpay.js';
import { assertAccountVerified, isArtistIdVerified } from './verification.js';

const findOrder = (id) => db.paymentOrders.find((o) => o.id === id);
const lockKey = (o) => (o.purpose === 'booking' ? `booking:${o.bookingId}` : `membership:${o.userId}`);

export const bookingTotal = (b) => Number(b.quotedPrice || b.budget || 0);

/** Advance is half, rounded to a rupee. Balance is whatever is left, so odd totals add up. */
export const milestoneAmount = (booking, milestone) =>
  milestone === 'advance'
    ? Math.round(bookingTotal(booking) * 0.5)
    : bookingTotal(booking) - Number(booking.paidAmount || 0);

/** Returns a reason this milestone cannot be paid now, or null when it can. */
export function getMilestoneBlock(booking, milestone) {
  if (!['advance', 'balance'].includes(milestone)) {
    return "Milestone must be 'advance' (50% before) or 'balance' (50% after).";
  }
  if (['cancelled', 'declined'].includes(booking.status)) return 'Cannot pay for a cancelled or declined booking.';
  if (booking.dispute?.status === 'open') return 'This booking is on hold while GoArts looks into a reported problem. You do not need to pay now.';
  if (bookingTotal(booking) <= 0) return 'Invalid booking amount.';
  const paid = booking.paymentStatus || 'unpaid';
  if (paid === 'fully_paid') return 'Booking is already fully paid.';
  if (milestone === 'advance') {
    if (paid === 'advance_paid') return 'Advance payment has already been completed.';
    if (booking.status === 'requested') {
      return 'The artist has not accepted or quoted this booking request yet. 50% advance payment is only enabled after the artist reviews and accepts your booking.';
    }
    if (!['quoted', 'accepted', 'confirmed'].includes(booking.status)) {
      return 'Advance payment is only enabled after the artist reviews and accepts or quotes the booking.';
    }
    return null;
  }
  if (paid !== 'advance_paid') return '50% advance must be paid before balance can be settled.';
  if (booking.status !== 'completed') return 'Balance can only be paid after the performance is completed.';
  // Practice money and real money never mix on one booking.
  if (booking.isDemoPaid && paymentMode() !== 'simulated') return 'The advance on this booking was a demo payment, so the balance cannot be paid for real. Please make a new booking.';
  if (!booking.isDemoPaid && canUseDemo()) return 'The advance on this booking was a real payment, so the balance cannot be a demo payment.';
  return null;
}

/** Both sides of a booking must be ID-verified by an admin before any money is taken. */
function assertBookingKyc(user, booking) {
  if (user.role === 'admin') return;
  if (!user.aadhaarVerified) {
    throw new AppError('Payment Blocked: Your customer account must be Government ID / Aadhaar verified by Admin before making payments.', 403, 'CUSTOMER_KYC_REQUIRED');
  }
  const artist = db.artists.find((a) => a.id === booking.artistId);
  if (!isArtistIdVerified(artist)) {
    throw new AppError('Payment Blocked: This artist must be Government ID / Aadhaar verified by Admin before receiving escrow payments.', 403, 'ARTIST_KYC_REQUIRED');
  }
}

// ── Orders ─────────────────────────────────────────────────
export async function createOrder(user, { purpose, bookingId, milestone, planId }) {
  const mode = paymentMode();
  const { keyId } = env.payments;
  if (mode === 'unavailable') {
    throw Object.assign(new Error('Online payments are not open yet. Nothing was charged.'), {
      statusCode: 503, code: 'PAYMENTS_NOT_CONFIGURED', expose: true,
    });
  }
  if (!['booking', 'membership'].includes(purpose)) throw new BadRequestError('Invalid payment purpose.');
  const key = purpose === 'booking' ? `booking:${bookingId}` : `membership:${user.id}`;

  const { order, paidPayment } = await withLock(key, async () => {
    let amount;
    if (purpose === 'booking') {
      const booking = db.bookings.find((b) => b.id === bookingId);
      if (!booking) throw new NotFoundError('Booking not found.');
      if (booking.customerId !== user.id) throw new ForbiddenError('Only the customer who made this booking can pay for it.');
      assertBookingKyc(user, booking);
      const block = getMilestoneBlock(booking, milestone);
      if (block) throw new BadRequestError(block);
      amount = milestoneAmount(booking, milestone);
    } else {
      // Nobody should pay for a plan they cannot use yet
      assertAccountVerified(user);
      const block = getPurchaseBlock(user, planId);
      if (block) throw new BadRequestError(block);
      amount = getPlan(user, planId).price;
    }

    const target = purpose === 'booking' ? { bookingId, milestone } : { planId };
    const open = db.paymentOrders.find(
      (o) =>
        o.status === 'created' && o.userId === user.id && o.purpose === purpose && o.gateway === mode &&
        o.keyId === keyId && o.amount === amount && Object.entries(target).every(([k, v]) => o[k] === v)
    );
    if (open) {
      // Reusing the order means one charge at most, even from two tabs.
      if (mode !== 'razorpay') return { order: open };
      const payments = await fetchGatewayOrderPayments(open.gatewayOrderId);
      return { order: open, paidPayment: payments.find((p) => ['captured', 'authorized'].includes(p.status)) };
    }

    const id = newId();
    const amountPaise = Math.round(amount * 100);
    const gatewayOrder = mode === 'razorpay'
      ? await createGatewayOrder({
          amountPaise, receipt: id, notes: { purpose, ...target },
        })
      : { id: `sim_order_${id}` };
    const record = {
      id, purpose, ...target, userId: user.id, amount, amountPaise, currency: 'INR',
      gateway: mode, keyId, gatewayOrderId: gatewayOrder.id, status: 'created', createdAt: now(),
    };
    await saveItem('paymentOrders', record);
    return { order: record };
  });

  if (paidPayment) {
    const result = await settleGatewayPayment(order, paidPayment);
    if (result.status !== 'pending') return { order: findOrder(order.id), result };
  }
  return { order };
}

// ── Settlement ─────────────────────────────────────────────
const refundDue = (reason) => ({ refundStatus: 'due', refundReason: reason });

/** Applies a captured payment to its booking or plan exactly once. */
async function settleOrder(orderId, payment) {
  const order = findOrder(orderId);
  return withLock(lockKey(order), async () => {
    const current = findOrder(orderId);
    const paymentId = `pay_${payment.id}`;
    const saved = db.payments.find((p) => p.id === paymentId);
    if (current.status === 'paid' && saved) return { status: saved.refundStatus ? 'refund_due' : 'paid', payment: saved };

    const record = {
      id: paymentId,
      orderId: current.id,
      purpose: current.purpose,
      bookingId: current.bookingId || null,
      milestone: current.milestone || null,
      planId: current.planId || null,
      customerId: current.userId,
      userId: current.userId,
      amount: current.amount,
      currency: 'INR',
      paymentMethod: payment.method || 'online',
      gateway: current.gateway,
      gatewayOrderId: current.gatewayOrderId,
      gatewayPaymentId: payment.id,
      transactionRef: payment.id,
      status: 'success',
      paidAt: now(),
      createdAt: now(),
    };
    const problem = current.status === 'paid'
      ? 'This order was already paid by another payment.'
      : current.purpose === 'booking'
        ? await applyToBooking(current, record)
        : await applyToMembership(current, record);
    if (problem) Object.assign(record, refundDue(problem));

    await saveItem('payments', record);
    if (current.status !== 'paid') {
      await updateById('paymentOrders', current.id, { status: 'paid', paymentId, paidAt: now() });
    }

    if (problem) {
      logger.warn('Payment received but could not be applied', { orderId: current.id, paymentId, problem });
      await notify(current.userId, 'payment_refund_due',
        `We received ${inr(record.amount)} (Ref: ${record.transactionRef}) but could not apply it: ${problem} GoArts will review it for a refund.`);
      await notifyAdmins('payment_refund_due',
        `Refund review needed: ${inr(record.amount)} (Ref: ${record.transactionRef}). ${problem}`);
    }
    return { status: problem ? 'refund_due' : 'paid', payment: record, problem };
  });
}

async function applyToBooking(order, record) {
  const booking = db.bookings.find((b) => b.id === order.bookingId);
  if (!booking) return 'The booking no longer exists.';
  record.artistId = booking.artistId;
  const { milestone } = order;
  // Already applied by an attempt that stopped before the order was closed.
  if (booking.appliedPayments?.[milestone] === record.id) return null;
  const block = getMilestoneBlock(booking, milestone);
  if (block) return block;
  if (milestoneAmount(booking, milestone) !== order.amount) return 'The booking price changed after checkout started.';

  const total = bookingTotal(booking);
  const paidAmount = Number(booking.paidAmount || 0) + order.amount;
  const isDemo = order.gateway === 'simulated';
  const demo = isDemo ? 'Demo payment, no real money. ' : '';
  await updateById('bookings', booking.id, {
    paymentStatus: milestone === 'advance' ? 'advance_paid' : 'fully_paid',
    paidAmount,
    balanceAmount: total - paidAmount,
    appliedPayments: { ...(booking.appliedPayments || {}), [milestone]: record.id },
    ...(milestone === 'advance' ? { status: 'confirmed', isDemoPaid: isDemo } : {}),
  });

  const artist = db.artists.find((a) => a.id === booking.artistId);
  const customer = db.users.find((u) => u.id === booking.customerId);
  if (milestone === 'advance') {
    await notify(booking.customerId, 'payment_success',
      `${demo}50% advance payment successful: ${inr(order.amount)}. Booking confirmed! Ref: ${record.transactionRef}`);
    await notify(artist?.userId, 'advance_received',
      `${demo}Advance received: ${inr(order.amount)} paid by ${customer?.name || 'the customer'}. Date secured for ${booking.eventDate}!`);
  } else {
    await notify(booking.customerId, 'payment_success',
      `${demo}Final balance payment successful: ${inr(order.amount)}. Total ${inr(total)} paid. Ref: ${record.transactionRef}`);
    await notify(artist?.userId, 'balance_received',
      `${demo}${customer?.name || 'The customer'} has paid the final balance of ${inr(order.amount)}. Your earnings after commission: ${inr(booking.artistEarnings)}.`);
  }
  return null;
}

async function applyToMembership(order, record) {
  const user = db.users.find((u) => u.id === order.userId);
  if (!user) return 'The account no longer exists.';
  const membershipId = `mem_${record.id}`;
  let membership = db.memberships.find((m) => m.id === membershipId);
  if (!membership) {
    const block = getPurchaseBlock(user, order.planId);
    if (block) return block;
    membership = buildMembership(user, order.planId, {
      id: membershipId, amount: order.amount, paymentMethod: record.paymentMethod,
      transactionRef: record.transactionRef, paymentId: record.id, source: order.gateway,
    });
  }
  const active = await activateMembership(membership);
  record.membershipId = active.id;
  await notify(user.id, 'membership_activated',
    `${order.gateway === 'simulated' ? 'Demo payment, no real money' : 'Payment received'}. Your ${active.scopedPlanName} plan is active until ${new Date(active.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}. Ref: ${record.transactionRef}`);
  return null;
}

/** Checks a payment reported by Razorpay against our order, captures it if needed, then settles. */
export async function settleGatewayPayment(order, payment) {
  if (payment.order_id !== order.gatewayOrderId || Number(payment.amount) !== order.amountPaise || payment.currency !== 'INR') {
    logger.error('Gateway payment does not match its order', { orderId: order.id, paymentId: payment.id });
    throw new BadRequestError('This payment does not match the order.');
  }
  let entity = payment;
  if (entity.status === 'authorized') {
    try {
      entity = await captureGatewayPayment(entity.id, order.amountPaise);
    } catch (err) {
      // It may have been captured automatically in the meantime.
      entity = await fetchGatewayPayment(entity.id);
      if (entity.status === 'authorized') throw err;
    }
  }
  if (!['captured', 'refunded'].includes(entity.status)) return { status: entity.status === 'failed' ? 'failed' : 'pending' };
  if (entity.status === 'refunded' && !db.payments.some((p) => p.id === `pay_${entity.id}`)) return { status: 'refunded' };
  return settleOrder(order.id, entity);
}

/** Asks Razorpay whether an open order was paid. Covers closed tabs and missed webhooks. */
export async function reconcileOrder(order) {
  if (order.status === 'paid') {
    const payment = db.payments.find((p) => p.id === order.paymentId);
    return { status: payment?.refundStatus ? 'refund_due' : 'paid', payment };
  }
  if (order.gateway !== 'razorpay' || order.keyId !== env.payments.keyId) return { status: 'pending' };
  const payments = await fetchGatewayOrderPayments(order.gatewayOrderId);
  const paid = payments.find((p) => p.status === 'captured') || payments.find((p) => p.status === 'authorized');
  return paid ? settleGatewayPayment(order, paid) : { status: 'pending' };
}

export async function reconcileOpenOrders() {
  const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
  for (const order of db.paymentOrders.filter((o) => o.status === 'created' && o.gateway === 'razorpay')) {
    if (new Date(order.createdAt).getTime() < cutoff) continue;
    try {
      await reconcileOrder(order);
    } catch (err) {
      logger.warn('Payment reconciliation failed', { orderId: order.id, error: err.message });
    }
  }
}

export async function settleSimulated(order) {
  if (paymentMode() !== 'simulated' || order.gateway !== 'simulated') {
    throw new ForbiddenError('Simulated payments are turned off.');
  }
  return settleOrder(order.id, { id: `SIM-${order.id}`, method: 'simulated' });
}

// ── Refunds ────────────────────────────────────────────────
/** Flags money already paid on a cancelled booking so an admin can decide the refund. */
export async function flagBookingRefund(booking, reason) {
  const paid = db.payments.filter(
    (p) => p.bookingId === booking.id && p.status === 'success' && !p.refundStatus && p.gateway !== 'simulated'
  );
  if (!paid.length) return 0;
  for (const p of paid) await updateById('payments', p.id, refundDue(reason));
  const amount = paid.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  await notify(booking.customerId, 'refund_under_review',
    `Your payment of ${inr(amount)} for the cancelled booking #${booking.id.slice(0, 8)} is being reviewed for a refund.`);
  await notifyAdmins('payment_refund_due',
    `Refund review needed: ${inr(amount)} paid on cancelled booking #${booking.id.slice(0, 8)}.`);
  return amount;
}

const withPaymentLock = (payment, fn) =>
  withLock(`refund:${payment.id}`, () => fn(db.payments.find((p) => p.id === payment.id)));

async function markRefunded(payment, amount, extra = {}) {
  const updated = await updateById('payments', payment.id, {
    refundStatus: 'refunded', refundedAmount: amount, refundedAt: now(), ...extra,
  });
  await notify(payment.customerId, 'payment_refunded',
    `Refund of ${inr(amount)} has been issued for payment ${payment.transactionRef}.`);
  return updated;
}

export async function refundPayment(paymentRef, { action = 'refund', amount, note = '' }) {
  return withPaymentLock(paymentRef, async (payment) => {
    if (!['due', 'processing'].includes(payment.refundStatus)) {
      throw new ConflictError('This payment is not waiting for a refund.');
    }
    const cleanNote = String(note || '').trim().slice(0, 250);

    // A refund may already exist at Razorpay, for example after a timeout on our side.
    if (payment.gateway === 'razorpay') {
      const live = await fetchGatewayPayment(payment.gatewayPaymentId);
      if (Number(live.amount_refunded) > 0) return markRefunded(payment, Number(live.amount_refunded) / 100);
      if (payment.refundStatus === 'processing' && payment.refundId) {
        throw new ConflictError('Razorpay is still processing this refund.');
      }
    }

    if (action === 'decline') {
      if (!cleanNote) throw new BadRequestError('Please give a reason for not refunding.');
      const updated = await updateById('payments', payment.id, { refundStatus: 'declined', refundNote: cleanNote });
      await notify(payment.customerId, 'refund_declined',
        `No refund will be made for payment ${payment.transactionRef}. Reason: ${cleanNote}`);
      return updated;
    }
    if (action !== 'refund') throw new BadRequestError('Action must be refund or decline.');

    const refundAmount = amount === undefined || amount === '' ? payment.amount : Number(amount);
    if (!Number.isFinite(refundAmount) || refundAmount < 1 || refundAmount > payment.amount) {
      throw new BadRequestError(`Refund must be between ₹1 and ${inr(payment.amount)}.`);
    }

    if (payment.gateway !== 'razorpay') {
      if (!cleanNote) throw new BadRequestError('This payment was not made through Razorpay. Refund it yourself, then enter the transfer reference here.');
      return markRefunded(payment, refundAmount, { refundNote: cleanNote, refundMethod: 'manual' });
    }

    await updateById('payments', payment.id, { refundStatus: 'processing', refundNote: cleanNote });
    let refund;
    try {
      refund = await refundGatewayPayment(payment.gatewayPaymentId, Math.round(refundAmount * 100), { paymentId: payment.id });
    } catch (err) {
      if (err instanceof GatewayError && err.rejected) await updateById('payments', payment.id, { refundStatus: 'due' });
      throw err;
    }
    if (refund.status === 'processed') return markRefunded(payment, refundAmount, { refundId: refund.id });
    if (refund.status === 'failed') {
      await updateById('payments', payment.id, { refundStatus: 'due' });
      throw new GatewayError('Razorpay could not process this refund.', { rejected: true });
    }
    return updateById('payments', payment.id, { refundStatus: 'processing', refundId: refund.id, refundedAmount: 0 });
  });
}

/** Applies refund.processed and refund.failed webhooks. */
export async function applyRefundEvent(refund, processed) {
  const payment = db.payments.find((p) => p.gatewayPaymentId === refund.payment_id);
  if (!payment) return;
  await withPaymentLock(payment, async (p) => {
    if (p.refundStatus === 'refunded' && processed) return;
    if (processed) await markRefunded(p, Number(refund.amount) / 100, { refundId: refund.id });
    else {
      await updateById('payments', p.id, { refundStatus: 'due', refundId: null, refundedAmount: 0 });
      await notifyAdmins('payment_refund_due', `Refund failed at Razorpay for payment ${p.transactionRef}. Please try again.`);
    }
  });
}
