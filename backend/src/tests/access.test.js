// GoArts AI - Anyone can look around; using a feature needs a signed-in account with an approved ID
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { app } from '../server.js';
import env from '../config/env.js';
import { connectMongo, closeMongo, getMongoDb } from '../db/mongo.js';
import { db, loadAllFromMongo, saveItem, updateById, newId, now } from '../db/inMemoryDb.js';

const PHONE = '9123456780';
const QUOTE = 43210;
const people = {};
let server;
let origin;

async function call(method, url, who, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (who) headers.Authorization = `Bearer ${people[who].token}`;
  const res = await fetch(`${origin}/api${url}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function wipe() {
  const mongo = getMongoDb();
  if (mongo?.databaseName !== 'goarts_test') throw new Error('Aborted: not connected to goarts_test.');
  for (const c of await mongo.listCollections({}, { nameOnly: true }).toArray()) await mongo.collection(c.name).deleteMany({});
}

const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();

before(async () => {
  await connectMongo();
  await wipe();
  await loadAllFromMongo();
  const accounts = {
    newCustomer: ['customer', false], newManager: ['manager', false], newArtist: ['artist', false],
    customer: ['customer', true], manager: ['manager', true], artist: ['artist', true], admin: ['admin', false],
  };
  for (const [name, [role, ok]] of Object.entries(accounts)) {
    // isVerified is true for every new account and must not open anything
    const user = { id: newId(), name, email: `${name}@goartstest.ai`, phone: PHONE, role, isActive: true, isVerified: true, aadhaarVerified: ok, createdAt: now(), updatedAt: now() };
    await saveItem('users', user);
    people[name] = { ...user, token: jwt.sign({ id: user.id }, env.jwt.secret) };
    if (role === 'artist') {
      const artist = { id: newId(), userId: user.id, displayName: `Singer ${name}`, category: 'Singer', city: 'Pune', startingPrice: 20000, status: 'approved', verified: ok, verificationStatus: ok ? 'verified' : 'unverified', aadhaarData: { legalName: 'Secret Legal Name' }, createdAt: now() };
      await saveItem('artists', artist);
      people[name].artistId = artist.id;
    }
  }
  await saveItem('events', { id: 'gig', customerId: people.customer.id, title: 'College fest', category: 'Singer', city: 'Pune', eventDate: inDays(30).slice(0, 10), budget: 50000, status: 'open', createdAt: now() });
  await saveItem('proposals', { id: 'pitch', eventId: 'gig', artistId: people.artist.artistId, quoteAmount: QUOTE, message: 'Secret pitch', status: 'pending', createdAt: now() });
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await wipe();
  await closeMongo();
});

/** Every feature, with a body that gets past the access check. */
const features = () => [
  ['POST', '/favorites', { artistId: people.artist.artistId }],
  ['POST', '/ai/match', { eventType: 'Wedding' }],
  ['POST', '/ai/plan', { eventType: 'Wedding', budget: 50000 }],
  ['POST', '/ai/chat', { message: 'Hello' }],
  ['POST', '/ai/gig-prep', {}],
  ['POST', '/ai/predict-event', { city: 'Pune' }],
  ['POST', '/ai/assist/invite', { notes: 'x' }],
  ['POST', '/ai/generate-poster', { title: 'x' }],
  ['POST', '/ai/video-reel/generate', { title: 'x' }],
  ['POST', '/ai/social-content', { title: 'x' }],
  ['POST', '/ai/picture', { prompt: 'x' }],
  ['POST', '/ai/template/read', {}],
  ['POST', '/ai/templates', {}],
  ['POST', '/ai/memberships/request', { planId: 'pro' }],
  ['POST', '/plan-services', { type: 'concierge', message: 'Please help me' }],
  ['POST', '/payments/orders', { purpose: 'membership', planId: 'pro' }],
  ['GET', `/ai/audience-analytics/${people.artist.artistId}`],
  ['POST', '/v1/orgs', { name: 'x' }],
  ['POST', '/v1/workflows', { title: 'x' }],
  ['POST', '/v1/documents/upload', { title: 'x', contentText: 'x' }],
  ['POST', '/v1/ai-agents/execute', { agentId: 'event-architect' }],
];

test('AC1. Visitors can read every public page, without private details', async () => {
  const pages = ['/artists', '/artists/featured', '/artists/categories', '/artists/leaderboard', `/artists/${people.artist.artistId}`, `/artists/${people.artist.artistId}/reviews`,
    '/events', '/events/gig', '/ai/subscription-plans', '/ai/studio', `/ai/talent-score/${people.artist.artistId}`, '/revenue/streams', '/payments/config'];
  for (const url of pages) {
    const res = await call('GET', url);
    assert.equal(res.status, 200, url);
    const text = JSON.stringify(res.data);
    for (const secret of [PHONE, '@goartstest.ai', 'Secret', String(QUOTE)]) assert.ok(!text.includes(secret), `${url} shows ${secret}`);
  }
});

test('AC2. Visitors are asked to sign in before using a feature', async () => {
  const more = [['POST', '/bookings', {}], ['POST', '/events', {}], ['POST', '/events/gig/proposals', {}], ['POST', '/support', {}]];
  for (const [method, url, body] of [...features(), ...more]) assert.equal((await call(method, url, null, body)).status, 401, url);
});

test('AC3. An account without an approved ID is told to verify first, whatever its role', async () => {
  for (const who of ['newCustomer', 'newManager', 'newArtist']) {
    for (const [method, url, body] of features()) {
      const res = await call(method, url, who, body);
      // The stand-in checkout is switched off here, and that answer comes first
      if (url === '/payments/orders' && res.status === 503) continue;
      assert.equal(res.status, 403, `${who} ${url}`);
      assert.equal(res.data.code || res.data.error?.code, 'ID_VERIFICATION_REQUIRED', `${who} ${url} ${JSON.stringify(res.data)}`);
    }
  }
  const booking = { artistId: people.artist.artistId, eventType: 'Wedding', eventDate: inDays(40).slice(0, 10), budget: 30000 };
  assert.equal((await call('POST', '/bookings', 'newCustomer', booking)).data.code, 'CUSTOMER_KYC_REQUIRED');
  assert.equal((await call('POST', '/events', 'newCustomer', { title: 'x' })).data.code, 'CUSTOMER_KYC_REQUIRED');
  assert.equal((await call('POST', '/events/gig/proposals', 'newArtist', { quoteAmount: 1000 })).data.code, 'ARTIST_KYC_REQUIRED');
});

test('AC4. Accounts with an approved ID, and admins, get past the check', async () => {
  for (const who of ['customer', 'manager', 'artist', 'admin']) {
    for (const [method, url, body] of features()) {
      const res = await call(method, url, who, body);
      assert.notEqual(res.status, 401, `${who} ${url}`);
      assert.notEqual(res.data.code || res.data.error?.code, 'ID_VERIFICATION_REQUIRED', `${who} ${url}`);
    }
    assert.equal((await call('GET', '/auth/me', who)).data.user.idStatus, 'verified', who);
  }
});

test('AC5. Without an approved ID people still manage their account, get help and handle bookings they have', async () => {
  for (const who of ['newCustomer', 'newArtist']) {
    const me = await call('GET', '/auth/me', who);
    assert.equal(me.data.user.idStatus, 'unverified');
    assert.equal((await call('PUT', '/auth/me', who, { city: 'Goa' })).status, 200);
    for (const url of ['/bookings/my', '/favorites', '/notifications', '/ai/memberships/my', '/payments/my', '/support/my', '/plan-services/my']) assert.equal((await call('GET', url, who)).status, 200, url);
    assert.equal((await call('POST', '/support', who, { topic: 'other', message: 'When will my ID be checked?' })).status, 201);
  }
  assert.equal((await call('PUT', '/artists/my', 'newArtist', { bio: 'I sing ghazals.' })).status, 200);
  assert.equal((await call('GET', `/ai/audience-analytics/${people.newArtist.artistId}`, 'newArtist')).status, 200, 'their own figures');

  // A booking made before the ID was taken away
  await saveItem('bookings', { id: 'old', customerId: people.newCustomer.id, artistId: people.artist.artistId, eventType: 'Wedding', eventDate: inDays(20).slice(0, 10), status: 'quoted', quotedAmount: 20000, paymentStatus: 'unpaid', chatEnabled: true, createdAt: now() });
  assert.equal((await call('GET', '/bookings/old', 'newCustomer')).status, 200);
  assert.equal((await call('POST', '/bookings/old/messages', 'newCustomer', { text: 'Sorry, we have to cancel' })).status, 201);
  assert.equal((await call('PUT', '/bookings/old/status', 'newCustomer', { status: 'cancelled' })).status, 200);
});

test('AC6. The answer follows the review, and a paid member who is waiting is shown to admins', async () => {
  const id = people.newCustomer.id;
  await saveItem('memberships', { id: 'paid', userId: id, userRole: 'customer', planId: 'elite', planName: 'Elite', status: 'active', periodStart: now(), expiresAt: inDays(20), createdAt: now() });
  for (const status of ['under_review', 'needs_info', 'rejected']) {
    await updateById('users', id, { aadhaarStatus: status });
    const res = await call('POST', '/ai/generate-poster', 'newCustomer', { title: 'x' });
    assert.equal(res.data.idStatus, status);
  }
  const queue = (track) => call('GET', `/admin/verifications?track=${track}`, 'admin').then((r) => r.data.paidWaiting);
  assert.deepEqual((await queue('customers')).map((p) => [p.name, p.planName, p.idStatus]), [['newCustomer', 'Elite', 'rejected']]);
  assert.deepEqual(await queue('artists'), []);
  assert.equal((await call('GET', '/ai/memberships/my', 'newCustomer')).data.currentPlan, 'elite', 'the plan itself is kept');

  await updateById('users', id, { aadhaarVerified: true, aadhaarStatus: 'verified' });
  assert.equal((await call('POST', '/ai/generate-poster', 'newCustomer', { title: 'x' })).status, 200, 'works at once after approval');
  assert.deepEqual(await queue('customers'), []);
  assert.ok(db.memberships.some((m) => m.id === 'paid' && m.status === 'active'));
});
