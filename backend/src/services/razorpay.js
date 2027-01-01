// GoArts AI - Razorpay REST client and signature checks
import crypto from 'node:crypto';
import env from '../config/env.js';

export class GatewayError extends Error {
  constructor(message, { statusCode = 502, rejected = false } = {}) {
    super(message);
    this.statusCode = statusCode;
    this.code = 'PAYMENT_GATEWAY_ERROR';
    // true when Razorpay definitely refused the request, so nothing happened.
    this.rejected = rejected;
    this.expose = true; // the message is written for users
  }
}

async function call(method, path, body) {
  const { keyId, keySecret, apiBase } = env.payments;
  let res;
  let data;
  try {
    res = await fetch(`${apiBase}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
    data = await res.json();
  } catch {
    throw new GatewayError('Could not reach the payment gateway. Please try again in a moment.');
  }
  if (!res.ok) {
    if (res.status === 401) {
      throw new GatewayError('The payment gateway keys were not accepted. Please contact GoArts support.', { rejected: true });
    }
    const rejected = res.status >= 400 && res.status < 500;
    throw new GatewayError(data?.error?.description || 'The payment gateway returned an error.', {
      rejected,
      statusCode: rejected ? 400 : 502,
    });
  }
  return data;
}

export const createGatewayOrder = ({ amountPaise, receipt, notes }) =>
  call('POST', '/orders', { amount: amountPaise, currency: 'INR', receipt, notes });

export const fetchGatewayPayment = (paymentId) => call('GET', `/payments/${encodeURIComponent(paymentId)}`);

export const fetchGatewayOrderPayments = async (orderId) =>
  (await call('GET', `/orders/${encodeURIComponent(orderId)}/payments`)).items || [];

export const captureGatewayPayment = (paymentId, amountPaise) =>
  call('POST', `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountPaise, currency: 'INR' });

export const refundGatewayPayment = (paymentId, amountPaise, notes) =>
  call('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, { amount: amountPaise, notes });

function hmacMatches(payload, secret, signature) {
  if (!secret || typeof signature !== 'string') return false;
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(payload).digest('hex'));
  const received = Buffer.from(signature);
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

export const isCheckoutSignatureValid = (orderId, paymentId, signature) =>
  hmacMatches(`${orderId}|${paymentId}`, env.payments.keySecret, signature);

export const isWebhookSignatureValid = (rawBody, signature) =>
  hmacMatches(rawBody, env.payments.webhookSecret, signature);
