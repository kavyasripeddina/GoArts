// GoArts AI - Admin dashboard figures, checked against hand-calculated totals
import crypto from 'node:crypto';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

const WEBHOOK_SECRET = 'test_webhook_secret';
const DAY = 86400000;
const daysAgo = (n) => new Date(Date.now() - n * DAY).toISOString();

let m;
let server;
let baseUrl;
let admin;

async function call(path, { method = 'GET', body, token = admin } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: await res.json() };
}
const overview = async (period = 'all') => (await call(`/admin/overview?period=${period}`)).data;

const addUser = (id, role, extra = {}) =>
  m.saveItem('users', { id, role, name: id, email: `${id}@realpeople.in`, isActive: true, createdAt: daysAgo(100), ...extra });
const addArtist = async (id, userId, extra = {}) => {
  await addUser(userId, 'artist', extra.user);
  await m.saveItem('artists', {
    id, userId, displayName: id, category: 'Singer', city: 'Pune', status: 'approved', createdAt: daysAgo(100), ...extra.artist,
  });
};
const addBooking = (id, price, status, extra = {}) =>
  m.saveItem('bookings', {
    id, customerId: 'cust1', artistId: 'art1', status, paymentStatus: 'unpaid', paidAmount: 0, budget: price, quotedPrice: price,
    commissionRate: 0.2, platformCommission: price * 0.2, artistEarnings: price * 0.8, createdAt: daysAgo(3), ...extra,
  });

/** Pays through the app's own webhook, as Razorpay would. */
async function pay(bookingId, milestone, amount, keyId = 'rzp_live_local') {
  const id = `${bookingId}_${milestone}`;
  await m.saveItem('paymentOrders', {
    id, purpose: 'booking', bookingId, milestone, userId: 'cust1', amount, amountPaise: amount * 100,
    gateway: 'razorpay', keyId, gatewayOrderId: `order_${id}`, status: 'created', createdAt: m.now(),
  });
  const entity = { id: `g_${id}`, order_id: `order_${id}`, amount: amount * 100, currency: 'INR', status: 'captured', method: 'upi' };
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity } } });
  const res = await fetch(`${baseUrl}/payments/webhook`, {
    method: 'POST', body,
    headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': crypto.createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex') },
  });
  assert.equal(res.status, 200);
  const payment = m.db.payments.find((p) => p.orderId === id);
  assert.ok(payment, 'the webhook recorded the payment');
  return payment;
}

before(async () => {
  Object.assign(process.env, {
    RAZORPAY_KEY_ID: 'rzp_live_local', RAZORPAY_KEY_SECRET: 'x', RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    RAZORPAY_API_BASE: 'http://127.0.0.1:9',
  });
  const mongo = await import('../db/mongo.js');
  const testDb = await mongo.connectMongo();
  if (testDb?.databaseName !== 'goarts_test') throw new Error('Tests aborted: not connected to goarts_test.');
  for (const c of await testDb.listCollections({}, { nameOnly: true }).toArray()) await testDb.collection(c.name).deleteMany({});
  m = {
    ...mongo, ...(await import('../db/inMemoryDb.js')), ...(await import('../server.js')),
    ...(await import('../core/adminMetrics.js')), ...(await import('../core/demoAccounts.js')),
  };
  await new Promise((resolve) => { server = m.app.listen(0, '127.0.0.1', resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  await addUser('boss', 'admin', { password: await bcrypt.hash('GoArts_Test#2026$', 10) });
  admin = (await call('/auth/login', { method: 'POST', token: null, body: { email: 'boss@realpeople.in', password: 'GoArts_Test#2026$' } })).data.token;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await m.closeMongo();
});

test('M1. An empty platform shows zeros, not placeholders', async () => {
  const o = await overview();
  for (const key of ['grossBookingValue', 'platformRevenue', 'avgDealSize', 'totalEscrowHeld', 'artistEarningsDue', 'totalBookings', 'verifiedArtistsCount', 'verifiedCustomersCount']) {
    assert.equal(o[key], 0, key);
  }
  assert.equal(o.growthRate, null, 'no invented +100% growth');
  assert.deepEqual(o.topTalent, []);
  assert.equal(o.revenueStreams.totalEcosystemRevenue, 0);
});

test('M2. Money totals match hand-calculated figures and ignore money that never arrived', async () => {
  await addUser('cust1', 'customer', { aadhaarVerified: true });
  await addUser('cust2', 'customer');
  await addUser('demo1', 'customer', { email: 'priya@example.com', aadhaarVerified: true });
  await addArtist('art1', 'u_art1', { artist: { verified: true } });
  await addArtist('art2', 'u_art2', { artist: { status: 'pending' } });
  await addArtist('demoArt', 'u_demo', { user: { email: 'dsp.live@goarts.ai' }, artist: { verified: true, city: 'Chennai' } });

  // Finished and fully paid: 10,000, of which 2,000 commission.
  await addBooking('done', 10000, 'quoted');
  await pay('done', 'advance', 5000);
  await m.updateById('bookings', 'done', { status: 'completed' });
  await pay('done', 'balance', 5000);
  // Advance paid, show still to come: 20,000, of which 10,000 received.
  await addBooking('upcoming', 20000, 'quoted');
  await pay('upcoming', 'advance', 10000);
  // Cancelled after paying 4,000: waiting for a refund decision.
  await addBooking('cancelled', 8000, 'quoted');
  const refund = await pay('cancelled', 'advance', 4000);
  await call('/bookings/cancelled/status', { method: 'PUT', body: { status: 'cancelled' } });
  // Cancelled after paying 3,000, and 1,000 was refunded.
  await addBooking('partRefund', 6000, 'quoted');
  const part = await pay('partRefund', 'advance', 3000);
  await m.updateById('bookings', 'partRefund', { status: 'cancelled' });
  await m.updateById('payments', part.id, { refundStatus: 'refunded', refundedAmount: 1000 });
  // None of these brought in money.
  await addBooking('testKeys', 50000, 'quoted');
  await pay('testKeys', 'advance', 25000, 'rzp_test_abc');
  await addBooking('legacy', 70000, 'completed', { paymentStatus: 'fully_paid', paidAmount: 70000 });
  await m.saveItem('payments', { id: 'old', bookingId: 'legacy', milestone: 'advance', amount: 70000, status: 'success', createdAt: daysAgo(3) });
  await addBooking('byAdmin', 90000, 'confirmed');
  await addBooking('demoBooking', 15000, 'requested', { customerId: 'demo1', quotedPrice: null, platformCommission: null, artistEarnings: null });
  await addBooking('asked', 9000, 'requested', { quotedPrice: null, platformCommission: null, artistEarnings: null });

  const o = await overview();
  assert.equal(o.grossBookingValue, 30000);
  assert.equal(o.paidBookings, 2);
  assert.equal(o.avgDealSize, 15000);
  assert.equal(o.platformRevenue, 2000);
  assert.equal(o.commissionPending, 4000);
  assert.equal(o.totalEscrowHeld, 10000);
  assert.equal(o.artistEarningsDue, 8000);
  assert.equal(o.totalEscrowAdvanceCollected, 17000, '5,000 + 10,000 + 2,000 kept after the part refund');
  assert.equal(o.totalEscrowBalanceSettled, 5000);
  assert.deepEqual(o.moneyBalances, {
    netReceived: 26000, held: 10000, settled: 10000, refundsDue: 4000, keptAfterCancellation: 2000, artistEarningsDue: 8000,
  });

  assert.equal(o.totalCustomers, 2);
  assert.equal(o.verifiedCustomersCount, 1);
  assert.equal(o.totalArtists, 2);
  assert.equal(o.approvedArtists, 1);
  assert.equal(o.pendingArtists, 1);
  assert.equal(o.verifiedArtistsCount, 1);
  assert.deepEqual(o.cityDist, { Pune: 1 });

  assert.equal(o.totalBookings, 8, 'every request except the demo one');
  assert.deepEqual(o.funnel, { inquiries: 8, quoted: 7, confirmed: 7, completed: 2, conversionRate: 25 });
  assert.deepEqual(o.topTalent.map((a) => [a.id, a.gmv, a.platformContribution]), [['art1', 30000, 2000]]);
  assert.deepEqual(o.categoryBreakdown, [{ category: 'Singer', gmv: 30000, count: 2, revenue: 2000 }]);
  const month = o.monthlyTrends[5];
  assert.deepEqual([month.gmv, month.revenue], [30000, 2000]);

  assert.deepEqual(o.excluded, {
    unpaidBookings: 3, unpaidBookingValue: 210000, unverifiedPayments: 2, unverifiedPaymentAmount: 95000,
    unverifiedPlans: 0, demoCustomers: 1, demoArtists: 1, demoBookings: 1,
  });

  // The ledger and roster agree with the overview
  const ledger = (await call('/admin/bookings')).data;
  assert.equal(ledger.summary.totalGrossVolume, 30000);
  assert.equal(ledger.summary.totalPlatformRevenue, 2000);
  assert.equal(ledger.summary.artistEarningsDue, 8000);
  const rows = Object.fromEntries(ledger.bookings.map((b) => [b.id, b]));
  assert.deepEqual(
    ['done', 'upcoming', 'cancelled', 'partRefund', 'testKeys', 'legacy', 'byAdmin', 'asked'].map((id) => rows[id].escrowStatus),
    ['Fully Paid', 'Advance Held', 'Refund Due', 'Refunded', 'No Verified Payment', 'No Verified Payment', 'No Verified Payment', 'Pending Quote']
  );
  assert.equal(rows.asked.platformCommission, null, 'no commission before a quote');
  const roster = (await call('/admin/artists')).data;
  assert.equal(roster.summary.total, 2);
  assert.equal(roster.summary.demoCount, 1);
  assert.equal(roster.artists.find((a) => a.id === 'art1').totalEarnings, 8000);

  const refunds = (await call('/admin/payments/refunds')).data.payments;
  assert.equal(refunds.find((p) => p.id === refund.id).isVerified, true);
});

test('M3. Periods use the payment date, and growth compares like with like', async () => {
  await addBooking('older', 20000, 'quoted', { createdAt: daysAgo(50) });
  const p = await pay('older', 'advance', 10000);
  await m.updateById('payments', p.id, { paidAt: daysAgo(45) });
  const month = await overview('30d');
  assert.equal(month.grossBookingValue, 30000);
  assert.equal(month.growthRate, 50, '30,000 against 20,000');
  assert.equal(month.totalEscrowHeld, 20000, 'money held is a balance, not a period total');
  assert.equal((await overview('90d')).grossBookingValue, 50000);
});

test('M4. Plan, ad and sponsorship income', async () => {
  const plan = (id, extra) => m.saveItem('memberships', {
    id, userId: 'cust1', roleScope: 'customer', planId: 'pro', amount: 2999, status: 'active',
    activatedAt: daysAgo(5), expiresAt: new Date(Date.now() + 25 * DAY).toISOString(), createdAt: daysAgo(5), ...extra,
  });
  await plan('transfer', { reviewedBy: 'boss' });
  await plan('ended', { reviewedBy: 'boss', status: 'expired', amount: 999, activatedAt: daysAgo(60), expiresAt: daysAgo(30) });
  await plan('bounced', { reviewedBy: 'boss', status: 'rejected' });
  await plan('simulated', { paymentId: 'pay_SIM', source: 'simulated' });
  await plan('demo', { reviewedBy: 'boss', userId: 'demo1' });
  await plan('waiting', { status: 'pending', activatedAt: null, expiresAt: null });
  await m.saveItem('adCampaigns', { id: 'ad1', status: 'active', amount: 5000, brandCategory: 'Music Brands', activatedAt: daysAgo(2) });
  await m.saveItem('adCampaigns', { id: 'ad2', status: 'pending', amount: 7000, brandCategory: 'Music Brands', createdAt: daysAgo(2) });
  await m.saveItem('sponsorships', { id: 's1', status: 'active', amount: 25000, activatedAt: daysAgo(40) });

  const { metrics } = (await call('/admin/memberships')).data;
  assert.deepEqual([metrics.active, metrics.mrr, metrics.pending], [1, 2999, 1]);
  const all = (await overview()).revenueStreams;
  assert.equal(all.subscriptionRevenue, 3998, 'includes the plan that has ended');
  assert.equal(all.totalEcosystemRevenue, 2000 + 3998 + 5000 + 25000);
  const month = (await overview('30d')).revenueStreams;
  assert.equal(month.totalEcosystemRevenue, 2000 + 2999 + 5000);
  assert.equal((await overview()).excluded.unverifiedPlans, 2);
  assert.deepEqual((await call('/admin/revenue-streams')).data.summary, all);
});

test('M5. Months follow Indian time', () => {
  // 31 Jan 20:00 UTC is already 1 Feb in India.
  const months = m.recentMonths(2, new Date('2027-01-31T20:00:00Z'));
  assert.deepEqual(months.map((x) => x.label), ['Jan 27', 'Feb 27']);
  assert.equal(months[1].from.toISOString(), '2027-01-31T18:30:00.000Z');
});

test('M6. Demo accounts are recognised by address, not by name', () => {
  assert.equal(m.isDemoUser({ email: 'Priya@Example.com' }), true);
  assert.equal(m.isDemoUser({ email: 'sidsriram.live@goarts.ai' }), true);
  assert.equal(m.isDemoUser({ email: 'someone@goarts.ai' }), false);
  assert.equal(m.isDemoUser({ email: 'test.singer@gmail.com' }), false);
});
