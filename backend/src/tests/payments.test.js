// GoArts AI - Razorpay payments, refunds and subscription lifecycle tests
// Runs against a local stand-in for the Razorpay API. No real keys, no real money.
import crypto from 'node:crypto';
import http from 'node:http';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

const KEY_SECRET = 'test_key_secret';
const WEBHOOK_SECRET = 'test_webhook_secret';
const DAY = 24 * 60 * 60 * 1000;

const gateway = { orders: new Map(), payments: new Map(), refunds: [], down: false, rejectRefunds: false, captures: 0 };
let gatewayServer;
let server;
let baseUrl;
let m; // app modules, loaded after the environment is set
let customer;
let other;
let artist;
let admin;

const hmac = (secret, text) => crypto.createHmac('sha256', secret).update(text).digest('hex');

function startGateway() {
  gatewayServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : {};
    const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (gateway.down) return send(500, { error: { description: 'down' } });
    const [, kind, id, action] = req.url.split('/');
    if (kind === 'orders' && req.method === 'POST') {
      if (body.amount > 50000000) return send(400, { error: { description: 'Amount exceeds maximum amount allowed.' } });
      const order = { id: `order_${gateway.orders.size + 1}`, ...body, status: 'created' };
      gateway.orders.set(order.id, order);
      return send(200, order);
    }
    if (kind === 'orders') return send(200, { items: [...gateway.payments.values()].filter((p) => p.order_id === id) });
    const payment = gateway.payments.get(id);
    if (!payment) return send(400, { error: { description: 'The id provided does not exist' } });
    if (action === 'capture') { gateway.captures += 1; payment.status = 'captured'; return send(200, payment); }
    if (action === 'refund') {
      if (gateway.rejectRefunds) return send(400, { error: { description: 'Insufficient balance' } });
      const refund = { id: `rfnd_${gateway.refunds.length + 1}`, payment_id: id, amount: body.amount, status: 'processed' };
      gateway.refunds.push(refund);
      payment.amount_refunded = (payment.amount_refunded || 0) + body.amount;
      return send(200, refund);
    }
    send(200, payment);
  });
  return new Promise((resolve) => gatewayServer.listen(0, '127.0.0.1', resolve));
}

function payAtGateway(gatewayOrderId, extra = {}) {
  const payment = {
    id: `pay_${gateway.payments.size + 1}`, order_id: gatewayOrderId, currency: 'INR', method: 'upi',
    amount: gateway.orders.get(gatewayOrderId).amount, amount_refunded: 0, status: 'captured', ...extra,
  };
  gateway.payments.set(payment.id, payment);
  return payment;
}

async function call(method, path, body, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function webhook(event, payload, secret = WEBHOOK_SECRET) {
  const body = JSON.stringify({ event, payload });
  const res = await fetch(`${baseUrl}/payments/webhook`, {
    method: 'POST', body,
    headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': hmac(secret, body) },
  });
  return res.status;
}

const verify = (order, payment, token, signature) =>
  call('POST', `/payments/orders/${order.orderId}/verify`, {
    razorpay_payment_id: payment.id,
    razorpay_signature: signature || hmac(KEY_SECRET, `${order.gatewayOrderId}|${payment.id}`),
  }, token);

const register = async (role) => {
  const r = await call('POST', '/auth/register', {
    name: `Pay ${role} ${crypto.randomUUID()}`, email: `${role}_${crypto.randomUUID()}@goartstest.ai`, password: 'GoArts_Test#2026$', role, city: 'Hyderabad',
    ...(role === 'artist' ? { category: 'Singer', startingPrice: 20000 } : {}),
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return { token: r.data.token, id: r.data.user.id };
};

let day = 0;
let performer; // a Free artist takes 3 requests a month, so each booking gets its own
async function quotedBooking(price = 40000) {
  day += 1;
  performer = await register('artist');
  const performerId = (await call('GET', '/artists/my', null, performer.token)).data.artist.id;
  await m.updateById('artists', performerId, { verified: true, aadhaarVerified: true });
  const eventDate = new Date(Date.now() + day * DAY).toISOString().slice(0, 10);
  const b = await call('POST', '/bookings', { artistId: performerId, eventType: 'Wedding', eventDate, budget: price }, customer.token);
  assert.equal(b.status, 201, JSON.stringify(b.data));
  const q = await call('PUT', `/bookings/${b.data.booking.id}/status`, { status: 'quoted', quotedPrice: price }, performer.token);
  assert.equal(q.status, 200);
  return q.data.booking;
}
const order = (body, token = customer.token) => call('POST', '/payments/orders', body, token);
const bookingOrder = (id, milestone, token) => order({ purpose: 'booking', bookingId: id, milestone }, token);
const getBooking = async (id) => (await call('GET', `/bookings/${id}`, null, customer.token)).data.booking;
const paymentsFor = (id) => m.db.payments.filter((p) => p.bookingId === id);
const plan = async (who) => (await call('GET', '/ai/memberships/my', null, who.token)).data;

before(async () => {
  await startGateway();
  Object.assign(process.env, {
    RAZORPAY_KEY_ID: 'rzp_test_local', RAZORPAY_KEY_SECRET: KEY_SECRET, RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    RAZORPAY_API_BASE: `http://127.0.0.1:${gatewayServer.address().port}`,
  });
  const mongo = await import('../db/mongo.js');
  const testDb = await mongo.connectMongo();
  if (testDb?.databaseName !== 'goarts_test') throw new Error('Tests aborted: not connected to goarts_test.');
  for (const c of await testDb.listCollections({}, { nameOnly: true }).toArray()) await testDb.collection(c.name).deleteMany({});
  m = {
    ...mongo, ...(await import('../db/inMemoryDb.js')), ...(await import('../server.js')),
    ...(await import('../core/memberships.js')), ...(await import('../core/payments.js')),
  };
  await new Promise((resolve) => { server = m.app.listen(0, resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  await m.saveItem('users', {
    id: m.newId(), name: 'Pay Admin', email: 'pay-admin@goartstest.ai', role: 'admin', isActive: true,
    password: await bcrypt.hash('GoArts_Test#2026$', 10), createdAt: m.now(),
  });
  admin = (await call('POST', '/auth/login', { email: 'pay-admin@goartstest.ai', password: 'GoArts_Test#2026$' })).data.token;
  customer = await register('customer');
  await m.updateById('users', customer.id, { aadhaarVerified: true });
  other = await register('customer');
  artist = await register('artist');
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  gatewayServer.close();
  await m.closeMongo();
});

test('P1. Booking is paid only after a genuine payment, and odd totals add up', async () => {
  const b = await quotedBooking(40001);
  assert.equal((await call('POST', `/bookings/${b.id}/pay`, { milestone: 'advance' }, customer.token)).status, 409, 'simulated route is off');
  assert.equal((await call('PUT', `/bookings/${b.id}/status`, { status: 'confirmed' }, customer.token)).status, 400, 'cannot confirm without paying');
  assert.equal((await bookingOrder(b.id, 'advance', other.token)).status, 403);

  const o = await order({ purpose: 'booking', bookingId: b.id, milestone: 'advance', amount: 1 });
  assert.equal(o.status, 201);
  assert.equal(o.data.amountPaise, 2000100, 'browser cannot set the price');
  assert.equal(o.data.keySecret, undefined);
  const pay = payAtGateway(o.data.gatewayOrderId);

  assert.equal((await verify(o.data, pay, customer.token, 'f'.repeat(64))).status, 400, 'forged signature');
  assert.equal((await verify(o.data, pay, other.token)).status, 404, 'someone else\'s order');
  assert.equal((await getBooking(b.id)).paymentStatus, 'unpaid');

  const ok = await verify(o.data, pay, customer.token);
  assert.equal(ok.data.status, 'paid');
  assert.equal(ok.data.booking.status, 'confirmed');
  assert.equal(ok.data.booking.paidAmount, 20001);
  assert.equal(ok.data.booking.balanceAmount, 20000);

  assert.equal((await bookingOrder(b.id, 'balance')).status, 400, 'balance before the show');
  assert.equal((await call('PUT', `/bookings/${b.id}/status`, { status: 'completed' }, performer.token)).status, 200);
  const bal = await bookingOrder(b.id, 'balance');
  assert.equal(bal.data.amount, 20000);
  const done = await verify(bal.data, payAtGateway(bal.data.gatewayOrderId), customer.token);
  assert.equal(done.data.booking.paymentStatus, 'fully_paid');
  assert.equal(done.data.booking.paidAmount, 40001);
  assert.equal(done.data.booking.balanceAmount, 0);
});

test('P1b. Checkout does not open until both sides are ID-verified', async () => {
  const booking = await quotedBooking();
  const artistId = booking.artistId;
  const unverified = { verified: false, aadhaarVerified: false };
  const verified = { verified: true, aadhaarVerified: true };
  const expectBlocked = async (code) => {
    const res = await bookingOrder(booking.id, 'advance');
    assert.equal(res.status, 403);
    assert.equal(res.data.code, code);
  };
  await m.updateById('artists', artistId, unverified);
  await expectBlocked('ARTIST_KYC_REQUIRED');
  await m.updateById('artists', artistId, verified);
  await m.updateById('users', customer.id, { isVerified: true, aadhaarVerified: false });
  await expectBlocked('CUSTOMER_KYC_REQUIRED');
  await m.updateById('users', customer.id, { isVerified: true, aadhaarVerified: true });
  assert.equal((await bookingOrder(booking.id, 'advance')).status, 201);
});

test('P2. Webhook settles a payment when the browser was closed, once only', async () => {
  const b = await quotedBooking();
  const o = await bookingOrder(b.id, 'advance');
  const pay = payAtGateway(o.data.gatewayOrderId);
  const payload = { payment: { entity: pay } };
  assert.equal(await webhook('payment.captured', payload, 'wrong'), 400);
  assert.equal((await getBooking(b.id)).paymentStatus, 'unpaid');

  const results = await Promise.all([
    webhook('payment.captured', payload), webhook('order.paid', payload), verify(o.data, pay, customer.token),
  ]);
  assert.deepEqual([results[0], results[1], results[2].status], [200, 200, 200]);
  assert.equal(paymentsFor(b.id).length, 1);
  assert.equal((await getBooking(b.id)).paidAmount, 20000);
  assert.equal(await webhook('payment.captured', { payment: { entity: { ...pay, order_id: 'order_unknown' } } }), 200);
});

test('P3. Wrong amount is refused, authorized payments are captured, failed ones change nothing', async () => {
  const b = await quotedBooking();
  const o = await bookingOrder(b.id, 'advance');
  const small = payAtGateway(o.data.gatewayOrderId, { amount: 100 });
  assert.equal((await verify(o.data, small, customer.token)).status, 400);
  gateway.payments.delete(small.id);
  const failed = payAtGateway(o.data.gatewayOrderId, { status: 'failed' });
  assert.equal((await verify(o.data, failed, customer.token)).data.status, 'failed');
  assert.equal((await getBooking(b.id)).paymentStatus, 'unpaid');

  const held = payAtGateway(o.data.gatewayOrderId, { status: 'authorized' });
  const before = gateway.captures;
  assert.equal((await verify(o.data, held, customer.token)).data.status, 'paid');
  assert.equal(gateway.captures, before + 1);
});

test('P4. Double clicks share one order; a gateway outage is pending, then reconciles', async () => {
  const b = await quotedBooking();
  const [x, y] = await Promise.all([bookingOrder(b.id, 'advance'), bookingOrder(b.id, 'advance')]);
  assert.equal(x.data.gatewayOrderId, y.data.gatewayOrderId);
  const pay = payAtGateway(x.data.gatewayOrderId);
  gateway.down = true;
  const r = await verify(x.data, pay, customer.token);
  assert.equal(r.status, 202);
  assert.equal(r.data.status, 'pending');
  gateway.down = false;
  await m.reconcileOpenOrders();
  assert.equal((await getBooking(b.id)).paymentStatus, 'advance_paid');

  const c = await quotedBooking();
  const first = await bookingOrder(c.id, 'advance');
  payAtGateway(first.data.gatewayOrderId);
  const again = await bookingOrder(c.id, 'advance');
  assert.equal(again.data.status, 'paid', 'an unseen payment is applied instead of charging again');
});

test('P5. Cancelling a paid booking queues a refund that an admin issues', async () => {
  const b = await quotedBooking();
  const o = await bookingOrder(b.id, 'advance');
  const pay = payAtGateway(o.data.gatewayOrderId);
  await verify(o.data, pay, customer.token);
  await call('PUT', `/bookings/${b.id}/status`, { status: 'cancelled' }, performer.token);
  const [p] = paymentsFor(b.id);
  assert.equal(p.refundStatus, 'due');
  assert.equal(gateway.refunds.length, 0, 'money never moves without an admin');
  const queue = await call('GET', '/admin/payments/refunds', null, admin);
  assert.ok(queue.data.payments.some((q) => q.id === p.id));

  assert.equal((await call('PUT', `/admin/payments/${p.id}/refund`, {}, customer.token)).status, 403);
  assert.equal((await call('PUT', `/admin/payments/${p.id}/refund`, { amount: 999999 }, admin)).status, 400);
  gateway.rejectRefunds = true;
  assert.equal((await call('PUT', `/admin/payments/${p.id}/refund`, {}, admin)).status, 400);
  gateway.rejectRefunds = false;
  assert.equal(paymentsFor(b.id)[0].refundStatus, 'due', 'a refused refund can be tried again');

  const [r1, r2] = await Promise.all([
    call('PUT', `/admin/payments/${p.id}/refund`, { amount: 15000 }, admin),
    call('PUT', `/admin/payments/${p.id}/refund`, { amount: 15000 }, admin),
  ]);
  assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
  assert.equal(gateway.refunds.length, 1);
  assert.equal(paymentsFor(b.id)[0].refundedAmount, 15000);
  const ledger = (await call('GET', '/admin/bookings', null, admin)).data.bookings.find((x) => x.id === b.id);
  assert.equal(ledger.escrowStatus, 'Refunded');
});

test('P6. Money arriving after a cancellation is kept for refund, not applied', async () => {
  const b = await quotedBooking();
  const o = await bookingOrder(b.id, 'advance');
  await call('PUT', `/bookings/${b.id}/status`, { status: 'cancelled' }, performer.token);
  const r = await verify(o.data, payAtGateway(o.data.gatewayOrderId), customer.token);
  assert.equal(r.data.status, 'refund_due');
  assert.equal((await getBooking(b.id)).status, 'cancelled');
  assert.equal(paymentsFor(b.id)[0].refundStatus, 'due');
});

test('P7. A plan starts on payment, renews without losing days, and expires', async () => {
  const buy = async (planId) => {
    const o = await order({ purpose: 'membership', planId }, artist.token);
    if (o.status !== 201) return o;
    return verify(o.data, payAtGateway(o.data.gatewayOrderId), artist.token);
  };
  assert.equal((await plan(artist)).currentPlan, 'free');
  assert.equal((await buy('pro')).data.status, 'paid');
  let mine = await plan(artist);
  assert.equal(mine.currentPlan, 'pro');
  assert.equal(mine.daysLeft, 30);
  assert.equal(mine.canRenew, false);
  assert.equal((await buy('pro')).status, 400, 'cannot pay twice for the same period');
  assert.equal((await buy('basic')).status, 400, 'cannot downgrade mid-period');

  // Five days left: a reminder is not due yet, renewal is open and keeps those days.
  const active = () => m.db.memberships.find((x) => x.userId === artist.id && x.status === 'active');
  await m.updateById('memberships', active().id, { expiresAt: new Date(Date.now() + 5 * DAY).toISOString() });
  assert.equal((await buy('pro')).data.status, 'paid');
  assert.equal((await plan(artist)).daysLeft, 35);

  assert.equal((await buy('elite')).data.status, 'paid');
  mine = await plan(artist);
  assert.equal(mine.currentPlan, 'elite');
  assert.equal(m.db.memberships.filter((x) => x.userId === artist.id && x.status === 'active').length, 1);

  await m.updateById('memberships', active().id, { expiresAt: new Date(Date.now() + 2 * DAY).toISOString() });
  await m.sweepMemberships();
  await m.sweepMemberships();
  assert.equal(m.db.notifications.filter((n) => n.userId === artist.id && n.type === 'membership_expiring').length, 1);

  await m.updateById('memberships', active().id, { expiresAt: new Date(Date.now() - 1000).toISOString() });
  assert.equal((await plan(artist)).currentPlan, 'free', 'access ends at once, before any background job');
  assert.equal((await call('POST', '/ai/generate-poster', { eventName: 'x' }, artist.token)).status, 403);
  await m.sweepMemberships();
  assert.equal(m.db.users.find((u) => u.id === artist.id).subscriptionTier, 'free');
  assert.equal(m.db.memberships.filter((x) => x.userId === artist.id && x.status === 'active').length, 0);
});

test('P8. Bank transfer requests: no reused reference, and ending a plan removes access', async () => {
  const ask = (ref, who, planId = 'elite') => call('POST', '/ai/memberships/request', { planId, transactionRef: ref }, who.token);
  assert.equal((await ask('', customer)).status, 400);
  const first = await ask('UTR-1', customer);
  assert.equal(first.status, 201);
  assert.equal((await ask('utr-1', other)).status, 409);
  const review = (id, status) => call('PUT', `/admin/memberships/${id}/review`, { status }, admin);
  const id = first.data.membership.id;
  assert.equal((await review(id, 'active')).status, 200);
  const ends = (await plan(customer)).expiresAt;
  assert.equal((await review(id, 'active')).status, 200);
  assert.equal((await plan(customer)).expiresAt, ends, 'approving twice does not extend the plan');
  assert.equal((await review(id, 'rejected')).status, 200);
  assert.equal((await plan(customer)).currentPlan, 'free');
});

test('P9. Payments survive a restart, and gateway limits are explained', async () => {
  const paid = m.db.payments.length;
  const open = m.db.paymentOrders.length;
  await m.loadAllFromMongo();
  assert.equal(m.db.payments.length, paid);
  assert.equal(m.db.paymentOrders.length, open);

  const b = await quotedBooking(1200000);
  const big = await bookingOrder(b.id, 'advance');
  assert.equal(big.status, 400);
  assert.match(big.data.error, /maximum amount/);
});
