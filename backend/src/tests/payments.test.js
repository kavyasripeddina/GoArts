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
  // The shared customer is on Free (3 requests a month), so each booking is moved out of this month.
  await m.updateById('bookings', q.data.booking.id, { createdAt: new Date(Date.now() - 40 * DAY).toISOString() });
  return q.data.booking;
}
const completion = (id, action, token) => call('POST', `/bookings/${id}/completion`, { action }, token);
const showHappened = async (id) => {
  await m.updateById('bookings', id, { eventDate: '2026-12-01' });
  assert.equal((await completion(id, 'performed', performer.token)).status, 200);
  assert.equal((await completion(id, 'confirm', customer.token)).status, 200);
};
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
  await m.updateById('users', other.id, { aadhaarVerified: true });
  artist = await register('artist');
  await m.updateById('artists', m.db.artists.find((a) => a.userId === artist.id).id, { verified: true, aadhaarVerified: true });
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
  await showHappened(b.id);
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
  const newcomer = await register('customer');
  const early = await order({ purpose: 'membership', planId: 'pro' }, newcomer.token);
  assert.equal(early.status, 403, 'nobody pays for a plan before their ID is approved');
  assert.equal(early.data.code, 'ID_VERIFICATION_REQUIRED');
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

const PAYEE = { accountName: 'Test Payee', upiId: 'test.payee@testbank' };
const setTransfer = (body, token = admin) => call('PUT', '/admin/transfer-details', body, token);

test('P8. Bank transfer requests: no reused reference, and ending a plan removes access', async () => {
  const ask = (ref, who, planId = 'elite') => call('POST', '/ai/memberships/request', { planId, transactionRef: ref }, who.token);
  const off = await ask('UTR-0', customer);
  assert.equal(off.status, 403, 'no transfers until an admin enters the payee details');
  assert.equal(off.data.code, 'TRANSFERS_OFF');
  assert.equal((await setTransfer(PAYEE)).status, 200);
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

// ── Plan benefits follow the plan that was paid for ─────────
const verified = async (role, extra = {}) => {
  const who = await register(role);
  await m.updateById('users', who.id, { aadhaarVerified: true });
  if (role === 'artist') {
    who.artistId = (await call('GET', '/artists/my', null, who.token)).data.artist.id;
    await m.updateById('artists', who.artistId, { verified: true, aadhaarVerified: true, ...extra });
  }
  return who;
};
const buyPlan = async (who, planId) => {
  const o = await order({ purpose: 'membership', planId }, who.token);
  assert.equal(o.status, 201, JSON.stringify(o.data));
  const payment = payAtGateway(o.data.gatewayOrderId);
  assert.equal((await verify(o.data, payment, who.token)).data.status, 'paid');
  return payment.amount / 100;
};
const ask = (who, artistId, n) => call('POST', '/bookings', {
  artistId, eventType: 'Wedding', eventDate: new Date(Date.now() + (100 + n) * DAY).toISOString().slice(0, 10), budget: 30000,
}, who.token);
const postGig = (who, category = 'Singer') => call('POST', '/events', { title: 'Plan gig', category, eventDate: '2029-01-01', budget: 50000 }, who.token);

test('P10. Customer plans: charged price, monthly limits, priority and prediction', async () => {
  const buyer = await verified('customer');
  const star = await verified('artist');
  assert.equal(await buyPlan(star, 'elite'), 9999);

  for (let i = 0; i < 3; i += 1) {
    assert.equal((await ask(buyer, star.artistId, i)).status, 201);
    assert.equal((await postGig(buyer)).status, 201);
  }
  const blocked = await ask(buyer, star.artistId, 3);
  assert.equal(blocked.status, 429);
  assert.match(blocked.data.error, /all 3 booking requests/);
  assert.equal((await postGig(buyer)).status, 429);
  const predict = () => call('POST', '/ai/predict-event', { city: 'Hyderabad', eventType: 'Wedding' }, buyer.token);
  assert.equal((await predict()).status, 403);

  assert.equal(await buyPlan(buyer, 'basic'), 999);
  let mine = await plan(buyer);
  assert.deepEqual([mine.monthlyBookingsUsed, mine.monthlyBookingLimit, mine.monthlyGigsUsed, mine.monthlyGigLimit], [3, 10, 3, 10]);
  for (let i = 3; i < 10; i += 1) {
    assert.equal((await ask(buyer, star.artistId, i)).status, 201);
    assert.equal((await postGig(buyer)).status, 201);
  }
  assert.equal((await ask(buyer, star.artistId, 10)).status, 429);
  assert.equal((await postGig(buyer)).status, 429);
  assert.equal((await predict()).status, 403);

  assert.equal(await buyPlan(buyer, 'pro'), 2999);
  const priority = await ask(buyer, star.artistId, 10);
  assert.equal(priority.status, 201);
  assert.equal(priority.data.booking.isPriority, true);
  assert.equal((await postGig(buyer)).status, 201);
  assert.equal((await predict()).status, 200);
  mine = await plan(buyer);
  assert.equal(mine.monthlyBookingLimit, null);
});

test('P11. Artist plans: commission, pitch limit, gig alerts and placement', async () => {
  const category = `Cat ${crypto.randomUUID().slice(0, 8)}`;
  const free = [];
  for (let i = 0; i < 7; i += 1) free.push(await verified('artist', { category }));
  const pro = await verified('artist', { category });
  const elite = await verified('artist', { category });
  await buyPlan(pro, 'pro');
  await buyPlan(elite, 'elite');
  const host = await verified('customer');
  const alerted = () => m.db.notifications.filter((n) => n.type === 'new_open_gig' && [...free, pro, elite].some((a) => a.id === n.userId)).map((n) => n.userId);

  const gig = (await postGig(host, category)).data.event;
  let ids = alerted();
  assert.equal(ids.length, 7, 'Elite, Pro and five others');
  assert.deepEqual(ids.slice(0, 2), [elite.id, pro.id]);
  await buyPlan(host, 'pro');
  await postGig(host, category);
  ids = alerted();
  assert.equal(ids.length, 16, 'a Pro customer reaches all nine');

  // Commission on an accepted pitch is the artist's plan rate, and the booking does not use up a second customer allowance.
  const pitch = (who, id = gig.id) => call('POST', `/events/${id}/proposals`, { quoteAmount: 10000 }, who.token);
  const proposal = (await pitch(elite)).data.proposal;
  const before = (await plan(host)).monthlyBookingsUsed;
  const accepted = await call('PUT', `/events/${gig.id}/proposals/${proposal.id}/accept`, {}, host.token);
  assert.equal(accepted.status, 200);
  const booking = m.db.bookings.find((b) => b.id === accepted.data.bookingId);
  assert.equal(booking.platformCommission, 1000);
  assert.equal((await plan(host)).monthlyBookingsUsed, before);

  for (let i = 0; i < 3; i += 1) assert.equal((await ask(host, free[0].artistId, i)).status, 201);
  const second = (await postGig(host, category)).data.event;
  assert.equal((await pitch(free[0], second.id)).status, 429);
  assert.equal((await pitch(pro, second.id)).status, 201);

  const featured = (await call('GET', '/artists/featured')).data.artists.map((a) => a.id);
  assert.ok(featured.indexOf(elite.artistId) >= 0 && featured.indexOf(elite.artistId) < featured.indexOf(pro.artistId));
  assert.ok(!featured.includes(free[0].artistId));
});

test('P12. Elite service requests reach the admin and the reply comes back', async () => {
  const member = await verified('customer');
  const send = (body) => call('POST', '/plan-services', body, member.token);
  const body = { type: 'concierge', message: 'Two-day festival in Hyderabad, five artists.' };
  assert.equal((await send(body)).status, 403);
  await buyPlan(member, 'elite');
  assert.equal((await send({ ...body, type: 'brand_partnership' })).status, 400, 'artist-only service');
  assert.equal((await send({ ...body, type: 'constructor' })).status, 400);
  const sent = await send(body);
  assert.equal(sent.status, 201);
  assert.equal((await call('GET', '/plan-services', null, member.token)).status, 403);
  const listed = (await call('GET', '/plan-services', null, admin)).data.requests;
  assert.ok(listed.some((r) => r.id === sent.data.request.id && r.userRole === 'customer'));
  assert.equal((await call('PUT', `/plan-services/${sent.data.request.id}`, { reply: 'We will call you.' }, member.token)).status, 403);
  assert.equal((await call('PUT', `/plan-services/${sent.data.request.id}`, { reply: 'We will call you.' }, admin)).status, 200);
  const mine = (await call('GET', '/plan-services/my', null, member.token)).data.requests;
  assert.equal(mine[0].reply, 'We will call you.');
  assert.equal((await call('GET', '/plan-services/my', null, other.token)).data.requests.length, 0);
});

test('P13. Payee details come only from an admin, are checked, and can be turned off', async () => {
  const shown = async () => (await call('GET', '/payments/transfer-details', null, other.token)).data.details;
  const bank = { accountName: 'Test Payee', accountNumber: '1234 5678 9012', ifsc: 'test0000001' };
  assert.equal((await setTransfer(bank, other.token)).status, 403);
  assert.equal((await call('GET', '/payments/transfer-details')).status, 401);
  for (const bad of [{ upiId: 'nope' }, { ...bank, ifsc: 'X' }, { ...bank, accountNumber: '12' }, { ...bank, accountName: '' }]) {
    assert.equal((await setTransfer({ accountName: 'Test Payee', ...bad })).status, 400, JSON.stringify(bad));
  }
  const alerts = () => m.db.notifications.filter((n) => n.type === 'transfer_details_changed').length;
  const before = alerts();
  assert.equal((await setTransfer(bank)).status, 200);
  assert.equal(alerts(), before + 1);
  assert.deepEqual(await shown(), { upiId: '', accountName: 'Test Payee', accountNumber: '123456789012', ifsc: 'TEST0000001' });
  await m.loadAllFromMongo();
  assert.equal((await shown()).ifsc, 'TEST0000001', 'kept after a restart');
  const ask = (paymentMethod) => call('POST', '/ai/memberships/request', { planId: 'basic', paymentMethod, transactionRef: `T-${paymentMethod}` }, other.token);
  assert.equal((await ask('UPI')).status, 400, 'only the methods that are set up');
  assert.equal((await ask('NetBanking')).status, 201);

  assert.equal((await setTransfer({})).status, 200);
  assert.equal(await shown(), null);
  assert.equal((await ask('NetBanking')).status, 403);
});

const paidBooking = async (price = 40000) => {
  const b = await quotedBooking(price);
  const o = await bookingOrder(b.id, 'advance');
  const paid = await verify(o.data, payAtGateway(o.data.gatewayOrderId), customer.token);
  assert.equal(paid.data.status, 'paid', JSON.stringify(paid.data));
  return paid.data;
};

test('P14. A show completes only when both sides agree, and never before the event date', async () => {
  const { booking: { id } } = await paidBooking();
  const status = (token, body) => call('PUT', `/bookings/${id}/status`, body, token);
  assert.equal((await completion(id, 'performed', performer.token)).status, 409, 'before the event date');
  await m.updateById('bookings', id, { eventDate: '2026-12-01' });
  assert.equal((await completion(id, 'confirm', customer.token)).status, 409, 'nothing to confirm yet');
  assert.equal((await completion(id, 'performed', customer.token)).status, 403);
  assert.equal((await status(performer.token, { status: 'completed' })).status, 403);

  const said = await completion(id, 'performed', performer.token);
  assert.equal(said.data.booking.status, 'confirmed');
  assert.equal((await completion(id, 'performed', performer.token)).status, 409);
  assert.equal((await completion(id, 'confirm', performer.token)).status, 403, 'the artist cannot agree for the customer');
  assert.equal((await bookingOrder(id, 'balance')).status, 400, 'no balance until the customer agrees');
  for (const t of [customer.token, performer.token]) assert.equal((await status(t, { status: 'cancelled' })).status, 409);

  await m.updateById('bookings', id, { dispute: { status: 'open' } });
  assert.equal((await completion(id, 'confirm', customer.token)).status, 409, 'on hold while a problem is open');
  await m.updateById('bookings', id, { dispute: null });
  const agreed = await completion(id, 'confirm', customer.token);
  assert.equal(agreed.data.booking.status, 'completed');
  assert.equal(agreed.data.booking.completion.confirmedBy, 'customer');
  assert.equal((await bookingOrder(id, 'balance')).status, 201);
});

test('P15. No answer means a reminder, then an admin decides. Nothing completes by itself', async () => {
  const { sweepCompletions } = await import('../core/completion.js');
  const { booking: { id } } = await paidBooking();
  const of = () => m.db.bookings.find((b) => b.id === id);
  const seen = (userId, type) => m.db.notifications.filter((n) => n.userId === userId && n.type === type).length;
  await m.updateById('bookings', id, { eventDate: '2026-12-01' });
  await sweepCompletions();
  await sweepCompletions();
  assert.equal(seen(performer.id, 'show_reminder'), 1, 'the artist is nudged once');

  await completion(id, 'performed', performer.token);
  const before = seen(customer.id, 'show_reminder');
  for (const days of [1.1, 1.2]) await sweepCompletions(Date.now() + days * DAY);
  assert.equal(seen(customer.id, 'show_reminder'), before + 1);
  await m.updateById('bookings', id, { dispute: { status: 'open' } });
  await sweepCompletions(Date.now() + 4 * DAY);
  assert.equal(of().completion.escalatedAt, undefined, 'a reported problem is left alone');
  await m.updateById('bookings', id, { dispute: null });
  for (const days of [3.1, 30]) await sweepCompletions(Date.now() + days * DAY);
  assert.ok(of().completion.escalatedAt);
  assert.equal(of().status, 'confirmed');
  assert.equal(seen(customer.id, 'show_needs_decision'), 1);

  const done = await call('PUT', `/bookings/${id}/status`, { status: 'completed' }, admin);
  assert.equal(done.data.booking.completion.confirmedBy, 'admin');
});

test('P16. The customer, the booked artist and admins read the same receipt, and nobody else can', async () => {
  const { booking, payment } = await paidBooking(50001);
  const read = (token) => call('GET', `/payments/${payment.id}/receipt`, null, token);
  const mine = (await read(customer.token)).data.receipt;
  const theirs = (await read(performer.token)).data.receipt;
  assert.match(mine.number, /^GA-\d{8}-[0-9A-F]{8}$/);
  assert.equal(mine.number, theirs.number);
  assert.equal(mine.amount, 25001);
  assert.deepEqual([mine.booking.total, mine.booking.paidSoFar, mine.booking.remaining], [50001, 25001, 25000]);
  assert.equal(mine.booking.commission, undefined, 'commission is between GoArts and the artist');
  assert.equal(theirs.booking.commission + theirs.booking.artistEarnings, 50001);
  assert.equal((await read(admin)).status, 200);
  assert.equal((await read(other.token)).status, 403);
  assert.equal((await call('GET', `/payments/${payment.id}/receipt`)).status, 401);
  assert.ok((await call('GET', '/payments/my', null, customer.token)).data.payments.some((p) => p.id === payment.id));

  await m.saveItem('payments', { id: 'old-record', bookingId: booking.id, customerId: customer.id, amount: 5, status: 'success', createdAt: '2026-01-01T00:00:00.000Z' });
  assert.equal((await call('GET', '/payments/old-record/receipt', null, performer.token)).data.receipt.kind, 'unverified');
});

test('P17. GoArts earns from 10% to 20% on every plan', async () => {
  const { splitPrice } = await import('../core/commission.js');
  const { PLAN_ENTITLEMENTS } = await import('../core/subscriptionAccess.js');
  for (const [plan, { commissionRate }] of Object.entries(PLAN_ENTITLEMENTS)) {
    assert.ok(commissionRate >= 0.1 && commissionRate <= 0.2, plan);
  }
  assert.deepEqual(splitPrice(50000, m.db.artists[0]), { commissionRate: 0.2, platformCommission: 10000, artistEarnings: 40000 });
});
