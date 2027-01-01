// GoArts AI - Practice payments for presentations: switch, labels, limits, and staying out of real figures
import crypto from 'node:crypto';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

const PASSWORD = 'GoArts_Test#2026$';
let m; let env; let server; let baseUrl; let admin; let customer; let artist; let artistId;

async function call(method, path, body, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const register = async (role) => {
  const r = await call('POST', '/auth/register', {
    name: `Demo ${role}`, email: `${role}_${crypto.randomUUID()}@goartstest.ai`, password: PASSWORD, role, city: 'Hyderabad',
    ...(role === 'artist' ? { category: 'Singer', startingPrice: 20000 } : {}),
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  await m.updateById('users', r.data.user.id, { aadhaarVerified: true });
  return { token: r.data.token, id: r.data.user.id };
};
const demo = (on, token = admin) => call('PUT', '/admin/demo-payments', { on }, token);
const pay = async (body, token = customer.token) => {
  const o = await call('POST', '/payments/orders', body, token);
  return o.status === 201 ? call('POST', `/payments/orders/${o.data.orderId}/simulate`, {}, token) : o;
};
const completion = (id, action, token) => call('POST', `/bookings/${id}/completion`, { action }, token);
const setStatus = (id, status, token, extra = {}) => call('PUT', `/bookings/${id}/status`, { status, ...extra }, token);
let day = 0;
const quoted = async () => {
  day += 1;
  const b = await call('POST', '/bookings', { artistId, eventType: 'Wedding', eventDate: `2029-02-${10 + day}`, budget: 40000 }, customer.token);
  assert.equal(b.status, 201, JSON.stringify(b.data));
  assert.equal((await setStatus(b.data.booking.id, 'quoted', artist.token, { quotedPrice: 40000 })).status, 200);
  return b.data.booking.id;
};
const plan = async () => (await call('GET', '/ai/memberships/my', null, customer.token)).data;

before(async () => {
  const mongo = await import('../db/mongo.js');
  const testDb = await mongo.connectMongo();
  if (testDb?.databaseName !== 'goarts_test') throw new Error('Tests aborted: not connected to goarts_test.');
  for (const c of await testDb.listCollections({}, { nameOnly: true }).toArray()) await testDb.collection(c.name).deleteMany({});
  m = { ...mongo, ...(await import('../db/inMemoryDb.js')), ...(await import('../server.js')) };
  env = (await import('../config/env.js')).default;
  env.payments.mode = 'unavailable'; // the state of a live server with no Razorpay keys
  await new Promise((resolve) => { server = m.app.listen(0, resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  await m.saveItem('users', {
    id: m.newId(), name: 'Demo Admin', email: 'demo-admin@goartstest.ai', role: 'admin', isActive: true,
    password: await bcrypt.hash(PASSWORD, 10), createdAt: m.now(),
  });
  admin = (await call('POST', '/auth/login', { email: 'demo-admin@goartstest.ai', password: PASSWORD })).data.token;
  customer = await register('customer');
  artist = await register('artist');
  artistId = (await call('GET', '/artists/my', null, artist.token)).data.artist.id;
  await m.updateById('artists', artistId, { verified: true, aadhaarVerified: true });
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await m.closeMongo();
});

test('D1. Off by default, and only an admin can switch it', async () => {
  assert.equal((await call('GET', '/payments/config')).data.mode, 'unavailable');
  const id = await quoted();
  assert.equal((await pay({ purpose: 'booking', bookingId: id, milestone: 'advance' })).status, 503);
  assert.equal((await demo(true, customer.token)).status, 403);
  assert.equal((await demo('yes')).status, 400);
  const on = await demo(true);
  assert.equal(on.data.on, true);
  assert.equal((await call('GET', '/payments/config')).data.mode, 'simulated');
});

test('D2. A booking goes from request to fully paid, labelled as demo, and shows in admin figures only while the demo is on', async () => {
  const totals = async () => {
    const o = (await call('GET', '/admin/overview', null, admin)).data;
    return [o.grossBookingValue, o.platformRevenue, o.totalEscrowHeld, o.revenueStreams.subscriptionRevenue];
  };
  const publicRevenue = async () => (await call('GET', '/revenue/streams')).data.summary.totalEcosystemRevenue;
  const start = await totals();
  assert.deepEqual(start, [0, 0, 0, 0]);
  const id = await quoted();
  const advance = await pay({ purpose: 'booking', bookingId: id, milestone: 'advance' });
  assert.equal(advance.data.status, 'paid', JSON.stringify(advance.data));
  assert.equal(advance.data.booking.status, 'confirmed');
  assert.equal(advance.data.booking.isDemoPaid, true);
  assert.deepEqual(await totals(), [40000, 0, 20000, 0]);
  assert.ok(m.db.notifications.some((n) => n.userId === artist.id && n.message.startsWith('Demo payment, no real money. Advance')));
  // The event is in 2029: only a running demo may go through the whole flow in one sitting
  assert.equal((await completion(id, 'performed', artist.token)).status, 200);
  assert.equal((await completion(id, 'confirm', customer.token)).data.booking.status, 'completed');
  const receipt = (await call('GET', `/payments/${advance.data.payment.id}/receipt`, null, artist.token)).data.receipt;
  assert.equal(receipt.kind, 'demo');
  const balance = await pay({ purpose: 'booking', bookingId: id, milestone: 'balance' });
  assert.equal(balance.data.booking.paymentStatus, 'fully_paid');
  assert.equal((await pay({ purpose: 'membership', planId: 'elite' })).data.status, 'paid');
  assert.equal((await plan()).currentPlan, 'elite');
  const o = (await call('GET', '/admin/overview', null, admin)).data;
  const plansTotal = o.revenueStreams.subscriptionRevenue;
  assert.ok(plansTotal > 0);
  assert.deepEqual(await totals(), [40000, balance.data.booking.platformCommission, 0, plansTotal]);
  assert.equal(o.monthlyTrends.at(-1).gmv, 40000, 'the graph follows the demo booking');
  assert.deepEqual(o.demoIncluded, { payments: 3, amount: 40000 + plansTotal });
  const row = (await call('GET', '/admin/bookings', null, admin)).data.bookings.find((b) => b.id === id);
  assert.equal(row.escrowStatus, 'Fully Paid');
  assert.equal(row.advancePayment.isDemo, true);
  assert.equal(row.advancePayment.isVerified, false);
  assert.equal(await publicRevenue(), 0, 'the public revenue figure never includes demo money');

  const shows = async () => (await call('GET', `/artists/${artistId}`)).data.artist.completedBookings;
  assert.equal(await shows(), 1);
  await demo(false);
  assert.deepEqual(await totals(), start, 'only real figures once the demo is off');
  assert.equal((await call('GET', '/admin/overview', null, admin)).data.demoIncluded, null);
  assert.equal(await shows(), 0, 'demo shows leave the public profile');
  assert.equal((await plan()).currentPlan, 'free', 'demo plans end with the demo');
  assert.equal(m.db.users.find((u) => u.id === customer.id).subscriptionTier, 'free');
  await demo(true);
});

test('D3. Cancelling a demo booking asks nobody for a refund, and demo money never mixes with real money', async () => {
  const id = await quoted();
  await pay({ purpose: 'booking', bookingId: id, milestone: 'advance' });
  assert.equal((await setStatus(id, 'cancelled', customer.token)).status, 200);
  assert.equal(m.db.payments.filter((p) => p.bookingId === id && p.refundStatus).length, 0);
  const held = (await call('GET', '/admin/overview', null, admin)).data.moneyBalances;
  assert.equal(held.keptAfterCancellation, 0, 'a cancelled demo booking leaves the admin figures');

  await m.updateById('bookings', id, { createdAt: '2026-01-01T00:00:00.000Z' });
  for (const b of m.db.bookings.filter((x) => x.customerId === customer.id)) await m.updateById('bookings', b.id, { createdAt: '2026-01-01T00:00:00.000Z' });
  const real = await quoted();
  await m.updateById('bookings', real, { status: 'completed', paymentStatus: 'advance_paid', paidAmount: 20000 });
  assert.equal((await pay({ purpose: 'booking', bookingId: real, milestone: 'balance' })).status, 400);

  const half = await quoted();
  await pay({ purpose: 'booking', bookingId: half, milestone: 'advance' });
  await completion(half, 'performed', artist.token);
  await completion(half, 'confirm', customer.token);
  env.payments.mode = 'razorpay';
  try {
    assert.equal((await call('GET', '/payments/config')).data.mode, 'razorpay', 'real keys win over the switch');
    assert.equal((await demo(true)).status, 409);
    const r = await pay({ purpose: 'booking', bookingId: half, milestone: 'balance' });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /demo payment/);
  } finally {
    env.payments.mode = 'unavailable';
  }
});

test('D4. A real plan or pending transfer is never replaced, and the demo ends by itself', async () => {
  await call('PUT', '/admin/transfer-details', { accountName: 'Test Payee', upiId: 'test.payee@testbank' }, admin);
  const asked = await call('POST', '/ai/memberships/request', { planId: 'basic', paymentMethod: 'UPI', transactionRef: 'REAL-1' }, customer.token);
  assert.equal(asked.status, 201, JSON.stringify(asked.data));
  assert.equal((await pay({ purpose: 'membership', planId: 'pro' })).status, 400);
  await call('PUT', `/admin/memberships/${asked.data.membership.id}/review`, { status: 'active' }, admin);
  assert.equal((await pay({ purpose: 'membership', planId: 'pro' })).status, 400);
  assert.equal((await plan()).currentPlan, 'basic');

  const order = await call('POST', '/payments/orders', { purpose: 'booking', bookingId: await quoted(), milestone: 'advance' }, customer.token);
  assert.equal(order.status, 201);
  await m.updateById('systemSettings', 'demo_payments', { until: new Date(Date.now() - 1000).toISOString() });
  assert.equal((await call('GET', '/payments/config')).data.mode, 'unavailable');
  assert.equal((await call('POST', `/payments/orders/${order.data.orderId}/simulate`, {}, customer.token)).status, 403);
});
