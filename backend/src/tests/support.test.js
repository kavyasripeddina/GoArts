// GoArts AI - Support requests, complaints, and holding a booking until an admin decides
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { app } from '../server.js';
import env from '../config/env.js';
import { connectMongo, closeMongo, getMongoDb } from '../db/mongo.js';
import { db, loadAllFromMongo, saveItem, newId, now } from '../db/inMemoryDb.js';

let server;
let origin;
const people = {};
let artist;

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

const TEXT = 'The artist never arrived at the venue.';
const report = (bookingId, who = 'customer', topic = 'no_show', message = TEXT) => call('POST', '/support', who, { bookingId, topic, message });
const decide = (ticket, outcome, who = 'admin', note = 'We checked with both sides.') => call('PUT', `/support/${ticket.id}/decision`, who, { outcome, note });
const booking = (id) => db.bookings.find((b) => b.id === id);
const alerts = (who, type) => db.notifications.filter((n) => n.userId === people[who].id && n.type === type);
const setStatus = (id, who, status) => call('PUT', `/bookings/${id}/status`, who, { status });

/** A confirmed booking with a 10,000 advance from Razorpay. */
async function makeBooking(extra = {}) {
  const b = {
    id: newId(), customerId: people.customer.id, artistId: artist.id, eventType: 'Wedding', eventDate: '2026-12-20',
    status: 'confirmed', paymentStatus: 'advance_paid', budget: 20000, quotedPrice: 20000, paidAmount: 10000, balanceAmount: 10000,
    platformCommission: 4000, artistEarnings: 16000, createdAt: now(), updatedAt: now(), ...extra,
  };
  await saveItem('bookings', b);
  if (b.paidAmount) {
    await saveItem('payments', {
      id: newId(), bookingId: b.id, customerId: b.customerId, milestone: 'advance', amount: 10000, status: 'success',
      gateway: 'razorpay', transactionRef: `pay_${b.id.slice(0, 6)}`, createdAt: now(),
    });
  }
  return b;
}

before(async () => {
  await connectMongo();
  await wipe();
  await loadAllFromMongo();
  for (const [name, role] of [['customer', 'customer'], ['stranger', 'customer'], ['artist', 'artist'], ['admin', 'admin']]) {
    const user = { id: newId(), name, role, email: `${name}@test.in`, isActive: true, aadhaarVerified: true, createdAt: now() };
    await saveItem('users', user);
    people[name] = { id: user.id, token: jwt.sign({ id: user.id, role }, env.jwt.secret) };
  }
  artist = { id: newId(), userId: people.artist.id, displayName: 'Asha Live', category: 'Singer', status: 'approved', verified: true, aadhaarVerified: true, createdAt: now() };
  await saveItem('artists', artist);
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await wipe();
  await closeMongo();
});

test('S1. A question reaches the admin, the reply comes back, and nobody else can read it', async () => {
  assert.equal((await call('POST', '/support', null, { topic: 'question', message: TEXT })).status, 401);
  assert.equal((await call('POST', '/support', 'customer', { topic: 'nonsense', message: TEXT })).status, 400);
  assert.equal((await call('POST', '/support', 'customer', { topic: 'constructor', message: TEXT })).status, 400);
  assert.equal((await call('POST', '/support', 'customer', { topic: 'question', message: 'hi' })).status, 400);
  assert.equal((await call('POST', '/support', 'customer', { topic: 'question', message: 'x'.repeat(2001) })).status, 400);
  const made = await call('POST', '/support', 'customer', { topic: 'question', message: 'How do I change my event date?' });
  assert.equal(made.status, 201);
  const { ticket } = made.data;
  assert.match(alerts('admin', 'support_request').at(-1).link, new RegExp(ticket.id));
  assert.equal((await call('GET', '/support/waiting', 'admin')).data.waiting, 1);

  assert.equal((await call('GET', '/support', 'customer')).status, 403);
  assert.equal((await call('GET', '/support/my', 'stranger')).data.tickets.length, 0);
  for (const [method, path] of [['POST', 'messages'], ['PUT', 'read'], ['PUT', 'close']]) {
    assert.equal((await call(method, `/support/${ticket.id}/${path}`, 'stranger', { text: 'let me in' })).status, 404, path);
  }

  assert.equal((await call('POST', `/support/${ticket.id}/messages`, 'admin', { text: 'Ask the artist in chat first.' })).status, 201);
  const mine = (await call('GET', '/support/my', 'customer')).data.tickets[0];
  assert.equal(mine.status, 'answered');
  assert.equal(mine.hasUnreadReply, true);
  assert.equal(mine.messages[1].senderName, 'GoArts');
  assert.equal(JSON.stringify(mine).includes(people.admin.id), false, 'the admin stays anonymous');
  assert.equal(alerts('customer', 'support_reply').length, 1);
  assert.equal((await call('GET', '/support/waiting', 'admin')).data.waiting, 0);
  await call('PUT', `/support/${ticket.id}/read`, 'customer');
  assert.equal((await call('GET', '/support/my', 'customer')).data.tickets[0].hasUnreadReply, false);

  assert.equal((await call('PUT', `/support/${ticket.id}/close`, 'customer')).data.ticket.status, 'closed');
  assert.equal((await call('POST', `/support/${ticket.id}/messages`, 'customer', { text: 'One more thing.' })).data.ticket.status, 'open');
  await call('PUT', `/support/${ticket.id}/close`, 'admin');
});

test('S2. At most five questions wait at once, even when sent together', async () => {
  const sent = await Promise.all(Array.from({ length: 8 }, () => call('POST', '/support', 'stranger', { topic: 'other', message: 'Please help me with this.' })));
  assert.equal(sent.filter((r) => r.status === 201).length, 5);
  assert.equal(sent.filter((r) => r.status === 409).length, 3);
});

test('S3. A complaint holds the booking: no completing, cancelling or paying until it is decided', async () => {
  const b = await makeBooking();
  assert.equal((await report(b.id, 'stranger')).status, 403);
  assert.equal((await report(b.id, 'customer', 'not_paid')).status, 400, 'artist topics are not for customers');
  const both = await Promise.all([report(b.id), report(b.id)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 201], 'a double tap makes one complaint');
  const { ticket } = both[0].data;
  assert.equal(booking(b.id).dispute.status, 'open');
  assert.equal(booking(b.id).dispute.openedBy, 'customer');
  assert.match(alerts('artist', 'booking_on_hold').at(-1).link, /^\/artist\/dashboard\?tab=support&report=/);

  for (const who of ['artist', 'customer', 'admin']) {
    for (const status of ['completed', 'cancelled']) assert.equal((await setStatus(b.id, who, status)).status, 409, `${who} ${status}`);
  }
  assert.equal((await setStatus(b.id, 'stranger', 'cancelled')).status, 403);
  assert.equal(booking(b.id).status, 'confirmed');

  const side = await report(b.id, 'artist', 'other', 'I was there, the gate was closed.');
  assert.equal(side.status, 201);
  assert.equal(side.data.ticket.isResponse, true);
  assert.equal((await call('GET', '/support/my', 'customer')).data.tickets.some((t) => t.id === side.data.ticket.id), false, 'statements are private');
  const seen = (await call('GET', '/support', 'admin')).data.tickets.find((t) => t.id === ticket.id);
  assert.equal(seen.otherTickets[0].text, 'I was there, the gate was closed.');

  assert.equal((await call('PUT', `/support/${ticket.id}/close`, 'admin')).status, 409);
  assert.equal((await call('PUT', `/support/${side.data.ticket.id}/close`, 'artist')).status, 200);
  assert.equal(booking(b.id).dispute.status, 'open', 'the other side cannot lift the hold');
});

test('S4. "Did not take place" cancels the booking and sends the advance to refund review', async () => {
  const b = await makeBooking();
  const { ticket } = (await report(b.id)).data;
  assert.equal((await decide(ticket, 'not_performed', 'customer')).status, 403);
  assert.equal((await decide(ticket, 'maybe')).status, 400);
  assert.equal((await decide(ticket, 'not_performed', 'admin', '')).status, 400, 'a reason is required');
  const results = await Promise.all([decide(ticket, 'not_performed'), decide(ticket, 'performed')]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409], 'only one decision counts');
  assert.equal(booking(b.id).status, 'cancelled');
  assert.equal(db.payments.find((p) => p.bookingId === b.id).refundStatus, 'due');
  assert.equal(results.find((r) => r.status === 200).data.ticket.status, 'closed');
  for (const who of ['customer', 'artist']) assert.match(alerts(who, 'complaint_decided').at(-1).message, /We checked with both sides/);
  assert.equal(db.auditLogs.filter((l) => l.action === 'complaint_decided' && l.targetId === b.id).length, 1);
});

test('S5. "Took place" completes the booking, the balance can be paid, and it cannot be held again', async () => {
  const b = await makeBooking({ isDemoPaid: true });
  const { ticket } = (await report(b.id, 'artist', 'not_confirmed', 'I performed for three hours.')).data;
  const pay = () => call('POST', `/bookings/${b.id}/pay`, 'customer', { milestone: 'balance' });
  assert.match((await pay()).data.error, /on hold/);
  assert.equal((await decide(ticket, 'performed')).status, 200);
  assert.equal(booking(b.id).status, 'completed');
  assert.equal(db.artists.find((a) => a.id === artist.id).completedBookings, 1);
  const again = await report(b.id, 'customer', 'incomplete');
  assert.equal(again.status, 201);
  assert.equal(booking(b.id).dispute.status, 'resolved');
  assert.equal((await pay()).status, 200);
});

test('S6. A hold stops the balance on a booking already marked completed', async () => {
  const b = await makeBooking({ status: 'completed', isDemoPaid: true });
  await report(b.id);
  const res = await call('POST', '/payments/orders', 'customer', { purpose: 'booking', bookingId: b.id, milestone: 'balance' });
  assert.equal(res.status, 400);
  assert.match(res.data.error, /on hold/);
});

test('S7. Withdrawing lifts the hold, and the same person can report again later', async () => {
  const b = await makeBooking();
  const { ticket } = (await report(b.id)).data;
  const other = (await report(b.id, 'artist', 'other', 'We have agreed to fix this.')).data.ticket;
  assert.equal((await call('PUT', `/support/${ticket.id}/close`, 'customer')).status, 200);
  assert.equal(booking(b.id).dispute.status, 'resolved');
  assert.equal(db.supportTickets.find((t) => t.id === other.id).status, 'closed');
  assert.equal(alerts('artist', 'booking_hold_lifted').length, 1);
  await call('POST', `/support/${ticket.id}/messages`, 'customer', { text: 'Thank you.' });
  assert.equal(booking(b.id).dispute.status, 'resolved', 'writing again does not hold the booking');
  assert.equal((await report(b.id)).status, 201);
  assert.equal(booking(b.id).dispute.status, 'open');
  const second = db.supportTickets.find((t) => t.id === booking(b.id).dispute.ticketId);
  assert.equal((await decide(second, 'continue')).status, 200);
  assert.equal(booking(b.id).status, 'confirmed');
  assert.equal((await setStatus(b.id, 'customer', 'cancelled')).status, 200);
});

test('S8. A complaint before the booking is confirmed does not hold it or alert the other side', async () => {
  const b = await makeBooking({ status: 'quoted', paymentStatus: 'unpaid', paidAmount: 0 });
  const before = alerts('artist', 'booking_on_hold').length;
  const first = (await report(b.id, 'customer', 'fraud', 'They asked me to pay by cash instead.')).data.ticket;
  assert.equal(booking(b.id).dispute, undefined);
  assert.equal(alerts('artist', 'booking_on_hold').length, before);
  assert.equal((await decide(first, 'not_performed')).status, 409);
  Object.assign(booking(b.id), { status: 'confirmed', paymentStatus: 'advance_paid' });
  assert.equal((await report(b.id)).status, 201, 'the old question does not block a real complaint');
  assert.equal(booking(b.id).dispute.status, 'open');
});

test('S9. Requests are still there after a restart', async () => {
  const count = db.supportTickets.length;
  await loadAllFromMongo();
  assert.equal(db.supportTickets.length, count);
  assert.ok(db.supportTickets.every((t) => t.messages.length > 0));
});
