// GoArts AI - Online checkout (Razorpay Standard Checkout)
// The server decides the price and whether a payment counts. This file only opens the window.
import { paymentsAPI } from './api';
import { showPaymentDone } from '../components/PaymentDone';

const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
let scriptPromise = null;

export function loadCheckoutScript() {
  if (window.Razorpay) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromise = null;
        script.remove();
        reject(new Error('The payment window could not load. Check your connection or ad blocker and try again.'));
      };
      document.body.appendChild(script);
    });
  }
  return scriptPromise;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pollOrder(orderId, tries) {
  let last = { status: 'pending' };
  for (let i = 0; i < tries; i += 1) {
    if (i > 0) await wait(3000);
    try {
      last = (await paymentsAPI.getOrder(orderId)).data;
      if (last.status !== 'pending') return last;
    } catch { /* try again */ }
  }
  return last;
}

const toPhone = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length === 10 ? `+91${digits}` : digits ? `+${digits}` : '';
};

function openWindow(order, description) {
  return new Promise((resolve) => {
    new window.Razorpay({
      key: order.keyId,
      order_id: order.gatewayOrderId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'GoArts',
      description,
      prefill: { ...order.prefill, contact: toPhone(order.prefill?.contact) },
      theme: { color: '#2F1F86' },
      handler: resolve,
      modal: { confirm_close: true, ondismiss: () => resolve(null) },
    }).open();
  });
}

/**
 * Runs one payment. Resolves with { status, message, booking }, where status is
 * 'paid', 'pending', 'cancelled', 'failed', 'refunded' or 'refund_due'.
 * isShown is true when the person has already been told that it is paid.
 */
export async function payOnline(request, description) {
  const { data: order } = await paymentsAPI.createOrder(request);
  if (order.status) return order; // an earlier payment for this was just found
  if (order.mode === 'simulated') {
    const { data } = await paymentsAPI.simulate(order.orderId);
    if (data.status === 'paid') showPaymentDone(order.amount, description, request.purpose === 'booking', data.payment?.id);
    return { ...data, isShown: data.status === 'paid' };
  }

  await loadCheckoutScript();
  const response = await openWindow(order, description);
  if (!response) {
    const found = await pollOrder(order.orderId, 1);
    return found.status === 'pending'
      ? { status: 'cancelled', message: 'Payment window closed. If money was deducted, it will show here shortly.' }
      : found;
  }
  try {
    const { data } = await paymentsAPI.verify(order.orderId, response);
    if (data.status !== 'pending') return data;
  } catch (err) {
    if (err.response?.status === 400) throw err;
  }
  const result = await pollOrder(order.orderId, 5);
  return result.message ? result : { ...result, message: 'Your payment is being confirmed. Please do not pay again.' };
}
