// GoArts AI - Online payment routes (Razorpay Standard Checkout)
import express from 'express';
import env from '../config/env.js';
import { db } from '../db/inMemoryDb.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../core/response.js';
import { BadRequestError, NotFoundError } from '../core/errors.js';
import { logger } from '../core/logger.js';
import {
  applyRefundEvent, createOrder, reconcileOrder, settleGatewayPayment, settleSimulated,
} from '../core/payments.js';
import { fetchGatewayPayment, isCheckoutSignatureValid, isWebhookSignatureValid } from '../services/razorpay.js';
import { getReceipt, myPayments } from '../core/receipts.js';
import { enrichBooking } from './bookings.js';
import { demoEndsAt, paymentMode } from '../core/demoPayments.js';
import { getTransferDetails } from '../core/transferDetails.js';

const router = express.Router();

const ownOrder = (req, id) => {
  const order = db.paymentOrders.find((o) => o.id === id && o.userId === req.user.id);
  if (!order) throw new NotFoundError('Payment order not found.');
  return order;
};

const MESSAGES = {
  paid: 'Payment successful.',
  pending: 'Your payment is being confirmed. This page will update once it is done.',
  failed: 'The payment did not go through. No booking or plan was changed.',
  refunded: 'This payment was refunded.',
};

const sendResult = (res, order, result) => {
  const booking = order.bookingId ? db.bookings.find((b) => b.id === order.bookingId) : null;
  res.status(result.status === 'pending' ? 202 : 200).json({
    success: result.status === 'paid',
    status: result.status,
    message: MESSAGES[result.status]
      || `We received your payment but could not apply it. GoArts will review it for a refund. ${result.problem || ''}`.trim(),
    payment: result.payment || null,
    booking: booking ? enrichBooking(booking) : null,
  });
};

// GET /api/payments/config - What the checkout screens need to know. No secrets.
router.get('/config', (req, res) => {
  const mode = paymentMode();
  res.json({ mode, testMode: mode === 'simulated' || env.payments.testKeys, demoUntil: demoEndsAt() });
});

// GET /api/payments/transfer-details - Where to send a transfer, or null while transfers are off
router.get('/transfer-details', authenticate, (req, res) => {
  res.json({ details: getTransferDetails() });
});

// GET /api/payments/my - Everything the signed-in person has paid
router.get('/my', authenticate, (req, res) => res.json({ payments: myPayments(req.user.id) }));

// GET /api/payments/:id/receipt - The payer, the booked artist and admins see the same proof
router.get('/:id/receipt', authenticate, asyncHandler(async (req, res) => {
  res.json({ receipt: getReceipt(req.params.id, req.user) });
}));

// POST /api/payments/orders - Price is always worked out here, never taken from the browser
router.post('/orders', authenticate, asyncHandler(async (req, res) => {
  const { purpose, bookingId, milestone, planId } = req.body;
  const { order, result } = await createOrder(req.user, { purpose, bookingId, milestone, planId });
  if (result) return sendResult(res, order, result);
  res.status(201).json({
    mode: order.gateway,
    orderId: order.id,
    ...(order.gateway === 'razorpay' ? { keyId: env.payments.keyId, gatewayOrderId: order.gatewayOrderId } : {}),
    amount: order.amount,
    amountPaise: order.amountPaise,
    currency: order.currency,
    prefill: { name: req.user.name, email: req.user.email, contact: req.user.phone || '' },
  });
}));

// POST /api/payments/orders/:id/verify - Called when checkout reports success
router.post('/orders/:id/verify', authenticate, asyncHandler(async (req, res) => {
  const order = ownOrder(req, req.params.id);
  const { razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
  if (!paymentId || !isCheckoutSignatureValid(order.gatewayOrderId, paymentId, signature)) {
    throw new BadRequestError('Payment could not be verified.');
  }
  let result;
  try {
    result = await settleGatewayPayment(order, await fetchGatewayPayment(paymentId));
  } catch (err) {
    if (err.statusCode < 500 && !err.rejected) throw err;
    // The signature is genuine, so the webhook or the reconcile job will finish this.
    logger.warn('Payment verified but not settled yet', { orderId: order.id, error: err.message });
    result = { status: 'pending' };
  }
  sendResult(res, order, result);
}));

// GET /api/payments/orders/:id - Current state, checked with Razorpay while still open
router.get('/orders/:id', authenticate, asyncHandler(async (req, res) => {
  const order = ownOrder(req, req.params.id);
  sendResult(res, order, await reconcileOrder(order));
}));

// POST /api/payments/orders/:id/simulate - Demo mode and tests only. Moves no money.
router.post('/orders/:id/simulate', authenticate, asyncHandler(async (req, res) => {
  const order = ownOrder(req, req.params.id);
  sendResult(res, order, await settleSimulated(order));
}));

// POST /api/payments/webhook - Mounted in server.js with the raw body
export const paymentWebhook = asyncHandler(async (req, res) => {
  if (!env.payments.webhookSecret) return res.status(503).json({ error: 'Webhook secret is not configured.' });
  if (!Buffer.isBuffer(req.body) || !isWebhookSignatureValid(req.body, req.headers['x-razorpay-signature'])) {
    return res.status(400).json({ error: 'Invalid webhook signature.' });
  }
  const event = JSON.parse(req.body.toString('utf8'));
  const payment = event.payload?.payment?.entity;
  const refund = event.payload?.refund?.entity;

  if (['payment.captured', 'payment.authorized', 'order.paid'].includes(event.event) && payment) {
    const order = db.paymentOrders.find((o) => o.gatewayOrderId === payment.order_id);
    if (order) await settleGatewayPayment(order, payment);
  } else if (['refund.processed', 'refund.failed'].includes(event.event) && refund) {
    await applyRefundEvent(refund, event.event === 'refund.processed');
  }
  res.json({ received: true });
});

export default router;
