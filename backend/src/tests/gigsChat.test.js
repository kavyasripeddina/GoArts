// GoArts AI - Open gig board and booking chat: privacy, double bookings, unread messages
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { app } from '../server.js';
import env from '../config/env.js';
import { connectMongo, closeMongo, getMongoDb } from '../db/mongo.js';
import { db, loadAllFromMongo, saveItem, updateById, newId, now } from '../db/inMemoryDb.js';

let server;
let origin;
const people = {};
const artists = {};
const DATE = '2099-03-15';

async function call(method, url, who, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (who) headers.Authorization = `Bearer ${people[who].token}`;
  const res = await fetch(`${origin}/api${url}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}

async function wipe() {
  const mongo = getMongoDb();
  if (mongo?.databaseName !== 'goarts_test') throw new Error('Aborted: not connected to goarts_test.');
  for (const c of await mongo.listCollections({}, { nameOnly: true }).toArray()) await mongo.collection(c.name).deleteMany({});
}

const gigBody = (extra = {}) => ({
  title: 'Sangeet night', category: 'Singer', eventDate: DATE, city: 'Hyderabad', venue: 'HICC', budget: '₹50,000', ...extra,
});
async function postGig(extra) {
  const res = await call('POST', '/events', 'owner', gigBody(extra));
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data.event;
}
const pitch = (gig, who, quoteAmount = 40000) => call('POST', `/events/${gig.id}/proposals`, who, { quoteAmount });
const accept = (gig, proposal, who = 'owner') => call('PUT', `/events/${gig.id}/proposals/${proposal.id}/accept`, who);
const alerts = (who, type) => db.notifications.filter((n) => n.userId === people[who].id && n.type === type);

before(async () => {
  await connectMongo();
  await wipe();
  await loadAllFromMongo();
  const roles = { owner: 'customer', other: 'customer', unverified: 'customer', asha: 'artist', ravi: 'artist', newbie: 'artist', admin: 'admin' };
  for (const [name, role] of Object.entries(roles)) {
    const verified = !['unverified', 'newbie'].includes(name);
    const user = {
      id: newId(), name, email: `${name}@goartstest.ai`, role, isActive: true, isVerified: true, aadhaarVerified: verified,
      createdAt: now(), updatedAt: now(),
    };
    await saveItem('users', user);
    people[name] = { ...user, token: jwt.sign({ id: user.id, role }, env.jwt.secret) };
    // An unlimited plan, so monthly allowances do not stop the tests. payments.test.js covers those.
    await saveItem('memberships', {
      id: newId(), userId: user.id, role, planId: 'elite', planName: 'Elite', status: 'active',
      startDate: now(), expiresAt: '2099-12-31T00:00:00.000Z', createdAt: now(),
    });
    if (role === 'artist') {
      artists[name] = {
        id: newId(), userId: user.id, displayName: `${name} Live`, category: 'Singer', city: 'Pune', status: 'approved',
        verified, aadhaarVerified: verified, createdAt: now(), updatedAt: now(),
      };
      await saveItem('artists', artists[name]);
    }
  }
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await wipe();
  await closeMongo();
});

test('G1. Only a customer with an approved ID can post, and bad input is refused', async () => {
  assert.equal((await call('POST', '/events', 'unverified', gigBody())).data.code, 'CUSTOMER_KYC_REQUIRED');
  assert.equal((await call('POST', '/events', 'asha', gigBody())).status, 403);
  for (const bad of [{ eventDate: '2020-01-01' }, { eventDate: '2099-02-31' }, { budget: '-500' }, { budget: 'lots' }, { title: ' ' }, { category: '' }]) {
    assert.equal((await call('POST', '/events', 'owner', gigBody(bad))).status, 400, JSON.stringify(bad));
  }
  const gig = await postGig();
  assert.equal(gig.budget, 50000);
  const alert = alerts('asha', 'new_open_gig').at(-1);
  assert.equal(alert.link, `/events?gig=${gig.id}`);
});

test('G2. Quotes stay private to the gig owner and admins', async () => {
  const gig = await postGig({ title: 'Private quotes' });
  assert.equal((await pitch(gig, 'newbie')).data.code, 'ARTIST_KYC_REQUIRED');
  assert.equal((await pitch(gig, 'asha', -5)).status, 400);
  assert.equal((await pitch(gig, 'asha', 41000)).status, 201);
  assert.equal((await pitch(gig, 'asha', 39000)).status, 409);
  assert.equal((await pitch(gig, 'ravi', 42000)).status, 201);

  const seen = async (who) => (await call('GET', '/events', who)).data.events.find((e) => e.id === gig.id);
  for (const who of [null, 'other', 'newbie']) {
    const e = await seen(who);
    assert.equal(e.proposalCount, 2);
    assert.deepEqual(e.proposals, []);
    assert.equal(e.myProposal, null);
  }
  const asAsha = await seen('asha');
  assert.deepEqual(asAsha.proposals, []);
  assert.equal(asAsha.myProposal.quoteAmount, 41000);
  assert.equal((await seen('owner')).proposals.length, 2);
  assert.equal((await seen('admin')).proposals.length, 2);
});

test('G3. Two accepts at once create one booking, for the owner, and the other artist is told', async () => {
  const gig = await postGig({ title: 'One booking only' });
  const a = (await pitch(gig, 'asha')).data.proposal;
  const b = (await pitch(gig, 'ravi')).data.proposal;
  assert.equal((await accept(gig, a, 'other')).status, 403);
  const results = await Promise.all([accept(gig, a, 'admin'), accept(gig, b)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);

  const made = db.bookings.filter((x) => x.eventId === gig.id);
  assert.equal(made.length, 1);
  assert.equal(made[0].customerId, people.owner.id, 'the booking belongs to the gig owner, not the admin');
  assert.equal(made[0].chatEnabled, true);
  const loser = made[0].artistId === artists.asha.id ? 'ravi' : 'asha';
  assert.equal(alerts(loser, 'gig_declined').length, 1);
  const mine = (await call('GET', '/events/my-pitches', loser)).data.events.find((e) => e.id === gig.id);
  assert.equal(mine.myProposal.status, 'not_selected');
});

test('G4. A booked gig stays booked until its booking is cancelled, then opens again', async () => {
  const gig = await postGig({ title: 'Reopen me' });
  const a = (await pitch(gig, 'asha')).data.proposal;
  await pitch(gig, 'ravi');
  const { bookingId } = (await accept(gig, a)).data;
  assert.equal((await call('PUT', `/events/${gig.id}/status`, 'owner', { status: 'open' })).status, 409);
  assert.equal((await call('PUT', `/events/${gig.id}/status`, 'admin', { status: 'open' })).status, 409);

  assert.equal((await call('PUT', `/bookings/${bookingId}/status`, 'owner', { status: 'cancelled' })).status, 200);
  const reopened = await call('PUT', `/events/${gig.id}/status`, 'owner', { status: 'open' });
  assert.equal(reopened.status, 200, JSON.stringify(reopened.data));
  assert.deepEqual(reopened.data.event.proposals.map((p) => [p.artist.displayName, p.status]), [['ravi Live', 'pending']]);
  assert.equal((await pitch(gig, 'asha')).status, 201, 'the first artist can pitch again');
});

test('G5. An admin hold cannot be lifted by the owner, and past gigs leave the board', async () => {
  const gig = await postGig({ title: 'Held' });
  await call('PUT', `/events/${gig.id}/status`, 'admin', { status: 'paused' });
  assert.equal((await call('PUT', `/events/${gig.id}/status`, 'owner', { status: 'open' })).status, 403);
  assert.equal((await call('GET', `/events/${gig.id}`)).status, 404);
  assert.equal((await pitch(gig, 'asha')).status, 400);
  assert.equal((await call('PUT', `/events/${gig.id}/status`, 'admin', { status: 'open' })).status, 200);

  await updateById('events', gig.id, { eventDate: '2020-01-01' });
  const list = (await call('GET', '/events')).data.events;
  assert.ok(!list.some((e) => e.id === gig.id));
  assert.equal((await pitch(gig, 'asha')).status, 400);
});

test('G6. Pitches can be withdrawn and declined, and deleting a gig tells waiting artists', async () => {
  const gig = await postGig({ title: 'Change of mind' });
  await pitch(gig, 'asha', 45000);
  assert.equal((await call('DELETE', `/events/${gig.id}/proposals/mine`, 'asha')).status, 200);
  assert.equal((await pitch(gig, 'asha', 44000)).status, 201);
  const r = (await pitch(gig, 'ravi')).data.proposal;
  assert.equal((await call('PUT', `/events/${gig.id}/proposals/${r.id}/decline`, 'other')).status, 403);
  assert.equal((await call('PUT', `/events/${gig.id}/proposals/${r.id}/decline`, 'owner')).status, 200);
  assert.equal((await accept(gig, r)).status, 409);
  const before = alerts('asha', 'gig_declined').length;
  assert.equal((await call('DELETE', `/events/${gig.id}`, 'other')).status, 403);
  assert.equal((await call('DELETE', `/events/${gig.id}`, 'owner')).status, 200);
  assert.equal(alerts('asha', 'gig_declined').length, before + 1);
});

test('G7. When the booked artist cancels, the gig opens again by itself', async () => {
  const gig = await postGig({ title: 'Artist dropped out' });
  const a = (await pitch(gig, 'asha', 45000)).data.proposal;
  await pitch(gig, 'ravi', 42000);
  const { bookingId } = (await accept(gig, a)).data;
  await updateById('bookings', bookingId, { status: 'confirmed', paymentStatus: 'advance_paid', paidAmount: 22500 });
  const payment = { id: newId(), bookingId, customerId: people.owner.id, amount: 22500, status: 'success', milestone: 'advance', createdAt: now() };
  await saveItem('payments', payment);

  const res = await call('PUT', `/bookings/${bookingId}/status`, 'asha', { status: 'cancelled', cancelReason: 'Unwell' });
  assert.equal(res.data.gigReopened, true, JSON.stringify(res.data));
  assert.equal(db.payments.find((p) => p.id === payment.id).refundStatus, 'due');

  const open = (await call('GET', '/events', 'owner')).data.events.find((e) => e.id === gig.id);
  assert.equal(open.status, 'open');
  assert.deepEqual(open.proposals.map((p) => [p.artist.displayName, p.quoteAmount, p.status]), [['ravi Live', 42000, 'pending']]);
  const told = alerts('owner', 'booking_cancelled').filter((n) => n.message.includes(gig.title));
  assert.equal(told.length, 1);
  assert.match(told[0].message, /Unwell.*open again/);
  assert.equal(alerts('ravi', 'gig_reopened').filter((n) => n.message.includes(gig.title)).length, 1);
  const again = (who) => alerts(who, 'new_open_gig').filter((n) => n.message.startsWith('Gig open again') && n.message.includes(gig.title)).length;
  assert.deepEqual([again('asha'), again('ravi'), again('newbie')], [0, 0, 1]);

  const second = await accept(gig, open.proposals[0]);
  assert.equal(second.status, 200, JSON.stringify(second.data));
  assert.deepEqual(db.bookings.filter((b) => b.eventId === gig.id).map((b) => b.status).sort(), ['cancelled', 'quoted']);
});

test('G8. A gig stays closed when its date has passed, or when the customer is the one who cancels', async () => {
  const book = async (title) => {
    const gig = await postGig({ title });
    const { bookingId } = (await accept(gig, (await pitch(gig, 'asha')).data.proposal)).data;
    return { gig, bookingId };
  };
  const late = await book('Too late');
  await updateById('events', late.gig.id, { eventDate: '2020-01-01' });
  const res = await call('PUT', `/bookings/${late.bookingId}/status`, 'asha', { status: 'cancelled' });
  assert.equal(res.data.gigReopened, false);
  assert.equal(db.events.find((e) => e.id === late.gig.id).status, 'booked');

  const own = await book('Customer changed plans');
  const mine = await call('PUT', `/bookings/${own.bookingId}/status`, 'owner', { status: 'cancelled' });
  assert.equal(mine.data.gigReopened, false);
  assert.equal(db.events.find((e) => e.id === own.gig.id).status, 'booked');
});

async function newBooking(status = 'requested') {
  const booking = {
    id: newId(), customerId: people.owner.id, artistId: artists.asha.id, status, eventType: 'Wedding', eventDate: DATE,
    budget: 50000, paymentStatus: 'unpaid', chatEnabled: false, chatRequestedBy: null, createdAt: now(), updatedAt: now(),
  };
  await saveItem('bookings', booking);
  return booking.id;
}

test('C1. Chat opens only when both agree, and asking twice does not open it', async () => {
  const id = await newBooking();
  const ask = (who) => call('POST', `/bookings/${id}/chat/request`, who);
  assert.equal((await ask('owner')).data.chatEnabled, false);
  assert.equal((await ask('owner')).data.chatEnabled, false);
  assert.equal(alerts('asha', 'chat_request').filter((n) => n.bookingId === id).length, 1);
  assert.equal((await call('POST', `/bookings/${id}/messages`, 'owner', { text: 'Hi' })).status, 403);
  assert.equal((await ask('other')).status, 403);
  const yes = await ask('asha');
  assert.equal(yes.data.chatEnabled, true);
  assert.equal(alerts('asha', 'chat_request').find((n) => n.bookingId === id).isRead, true);
  assert.equal(alerts('owner', 'chat_unlocked').at(-1).link, `/dashboard?tab=bookings&chat=${id}`);

  const dead = await newBooking('cancelled');
  assert.equal((await call('POST', `/bookings/${dead}/chat/request`, 'owner')).status, 409);
});

test('C2. Messages arrive once, unread counts clear on reading, and alerts do not pile up', async () => {
  const id = await newBooking();
  await call('POST', `/bookings/${id}/chat/request`, 'owner');
  await call('POST', `/bookings/${id}/chat/request`, 'asha');
  const send = (who, body) => call('POST', `/bookings/${id}/messages`, who, body);

  for (const text of [undefined, '   ', 42, { a: 1 }, 'x'.repeat(2001)]) assert.equal((await send('owner', { text })).status, 400);
  const first = await send('owner', { text: 'Hello', clientId: 'abc' });
  const retry = await send('owner', { text: 'Hello', clientId: 'abc' });
  assert.equal(retry.data.message.id, first.data.message.id);
  await send('owner', { text: 'Are you free?' });
  const reply = await send('asha', { text: 'Yes' });
  assert.equal(reply.data.message.senderName, 'asha Live');

  const unread = async (who) => (await call('GET', `/bookings/${id}`, who)).data.booking.unreadMessages;
  assert.deepEqual(await unread('asha'), { customer: 1, artist: 2 });
  const waiting = () => alerts('asha', 'new_chat_message').filter((n) => n.bookingId === id && !n.isRead);
  assert.equal(waiting().length, 1);
  assert.match(waiting()[0].message, /Are you free/);

  assert.equal((await call('PUT', `/bookings/${id}/messages/read`, 'asha')).data.read, 2);
  assert.deepEqual(await unread('asha'), { customer: 1, artist: 0 });
  assert.equal(waiting().length, 0);

  db.messages.length = 0;
  await loadAllFromMongo();
  const kept = (await call('GET', `/bookings/${id}/messages`, 'owner')).data.messages;
  assert.deepEqual(kept.map((m) => m.text), ['Hello', 'Are you free?', 'Yes']);
  assert.ok(kept[0].readAt);
});

test('C3. Strangers cannot read a chat. Admins can, it is logged, and they cannot write or mark it read', async () => {
  const id = await newBooking();
  await call('POST', `/bookings/${id}/chat/request`, 'owner');
  await call('POST', `/bookings/${id}/chat/request`, 'asha');
  await call('POST', `/bookings/${id}/messages`, 'owner', { text: 'Secret' });
  assert.equal((await call('GET', `/bookings/${id}/messages`, 'ravi')).status, 403);
  assert.equal((await call('GET', `/bookings/${id}/messages`, 'admin')).data.messages.length, 1);
  assert.ok(db.auditLogs.some((l) => l.action === 'chat_viewed' && l.targetId === id));
  assert.equal((await call('POST', `/bookings/${id}/messages`, 'admin', { text: 'x' })).status, 403);
  assert.equal((await call('PUT', `/bookings/${id}/messages/read`, 'admin')).status, 403);
});
