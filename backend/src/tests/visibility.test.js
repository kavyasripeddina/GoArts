// GoArts AI - New artists reach customers, one failure never stops the server, and record access
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { app } from '../server.js';
import env from '../config/env.js';
import { isCelebrityName } from '../core/celebrityNames.js';
import { hideCelebritySamples } from '../core/sampleArtists.js';
import { connectMongo, closeMongo, getMongoDb } from '../db/mongo.js';
import { db, loadAllFromMongo, saveItem, newId, now } from '../db/inMemoryDb.js';

let server;
let origin;
const people = {};

async function call(method, url, who, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (who) headers.Authorization = `Bearer ${people[who].token}`;
  const res = await fetch(`${origin}/api${url}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}

async function signUp(name, extra = {}) {
  const res = await call('POST', '/auth/register', null, {
    name, email: `${newId()}@goartstest.ai`, password: 'GoArts_Test#2026$', role: 'artist',
    category: 'Singer', serviceType: 'Solo Singer', artistTier: 'emerging', startingPrice: 15000, ...extra,
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return db.artists.find((a) => a.userId === res.data.user.id);
}

const listed = async (query) => (await call('GET', `/artists?limit=50&${query}`)).data.artists.map((a) => a.displayName);

async function wipe() {
  const mongo = getMongoDb();
  if (mongo?.databaseName !== 'goarts_test') throw new Error('Aborted: not connected to goarts_test.');
  for (const c of await mongo.listCollections({}, { nameOnly: true }).toArray()) await mongo.collection(c.name).deleteMany({});
}

before(async () => {
  await connectMongo();
  await wipe();
  await loadAllFromMongo();
  const roles = { owner: 'customer', helper: 'customer', stranger: 'customer', outsideManager: 'manager', admin: 'admin' };
  for (const [name, role] of Object.entries(roles)) {
    const user = { id: newId(), name, email: `${name}@goartstest.ai`, role, isActive: true, aadhaarVerified: true, createdAt: now(), updatedAt: now() };
    await saveItem('users', user);
    people[name] = { ...user, token: jwt.sign({ id: user.id }, env.jwt.secret) };
  }
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await wipe();
  await closeMongo();
});

test('A1. Only real celebrity names are held for review', () => {
  for (const name of ['Vikky Rao', 'Lakkshmi', 'Anirudh Kumar', 'Dspace Collective', 'Karthik Singer', 'Ravi Badshah']) {
    assert.equal(isCelebrityName(name), false, name);
  }
  for (const name of ['Arijit Singh', 'arijit  singh official', 'KK', 'KK Live', 'The Anirudh Band', 'DSP Live Arena Band', 'A. R. Rahman', 'AR Rahman Live', 'A R Rahman', 'Sid Sriram - Soul Live']) {
    assert.equal(isCelebrityName(name), true, name);
  }
});

test('A2. A new artist is visible to customers straight away, including under an event type', async () => {
  const artist = await signUp('Vikky Rao');
  assert.equal(artist.status, 'approved');
  assert.ok((await listed('search=vikky')).includes('Vikky Rao'));
  assert.ok((await listed('eventType=Wedding')).includes('Vikky Rao'));
  assert.equal((await listed('sort=newest'))[0], 'Vikky Rao');
  assert.equal((await call('GET', `/artists/${artist.id}`)).status, 200);

  artist.eventTypes = ['Corporate Event'];
  assert.ok(!(await listed('eventType=Wedding')).includes('Vikky Rao'));
});

test('A3. An established artist is hidden until an admin approves, then visible', async () => {
  const artist = await signUp('Famous DJ', { artistTier: 'established', serviceType: 'DJ Nights', category: 'DJ', startingPrice: 50000 });
  assert.equal(artist.status, 'pending');
  assert.ok(!(await listed('')).includes('Famous DJ'));
  assert.match(db.notifications.find((n) => n.userId === artist.userId && n.type === 'welcome').message, /once an admin approves/);

  const approve = { artistTier: 'established', verificationStatus: 'celebrity_verified' };
  // No badge without an ID file to check
  assert.equal((await call('PUT', `/admin/artists/${artist.id}/tier`, 'admin', approve)).status, 409);
  assert.ok(!(await listed('tier=established')).includes('Famous DJ'));
  await saveItem('verifications', { id: newId(), userId: artist.userId, artistId: artist.id, role: 'artist', status: 'under_review', idProofDocKey: 'iddoc_test', createdAt: now() });
  const res = await call('PUT', `/admin/artists/${artist.id}/tier`, 'admin', approve);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.ok((await listed('tier=established')).includes('Famous DJ'));
});

test('A4. One incomplete profile does not break the list', async () => {
  await saveItem('artists', { id: newId(), userId: newId(), displayName: 'Half Profile', status: 'approved', city: null, createdAt: now() });
  assert.ok((await listed('search=vikky')).includes('Vikky Rao'));
  assert.ok((await listed('search=half')).includes('Half Profile'));
  assert.equal((await call('GET', '/artists?city=Hyderabad')).status, 200);
  assert.equal((await call('GET', '/artists/leaderboard?category=Singer')).status, 200);
  assert.equal((await call('POST', '/ai/match', 'owner', { eventType: 'Wedding', city: 'Pune', category: 'Singer' })).status, 200);
});

test('A5. An error in an async route answers 500 and the server keeps running', async () => {
  const artist = await signUp('Error Probe');
  Object.defineProperty(artist, 'artistTier', { get() { throw new Error('probe'); }, configurable: true });
  const res = await call('PUT', `/admin/artists/${artist.id}/tier`, 'admin', { verificationStatus: 'verified' });
  delete artist.artistTier;
  assert.equal(res.status, 500);
  assert.equal((await call('GET', '/health')).status, 200);
});

test('A6. Private ID details stay out of matches and favorites', async () => {
  const artist = await signUp('Private Singer');
  Object.assign(artist, { aadhaarData: { legalName: 'Secret Legal Name' }, adminVerificationNotes: 'Secret note' });
  const match = await call('POST', '/ai/match', 'owner', { category: 'Singer', eventType: 'Wedding' });
  assert.ok(match.data.matches.length > 0);
  const added = await call('POST', '/favorites', 'owner', { artistId: artist.id });
  assert.equal(added.status, 201);
  const favorites = await call('GET', '/favorites', 'owner');
  for (const res of [match, added, favorites]) assert.ok(!JSON.stringify(res.data).includes('Secret'));
});

test('A7. Suspending a customer and restoring them both work', async () => {
  const url = `/admin/customers/${people.helper.id}/status`;
  assert.equal((await call('PUT', url, 'admin', { status: 'suspended' })).status, 200);
  assert.equal((await call('GET', '/auth/me', 'helper')).status, 401);
  assert.equal((await call('PUT', url, 'admin', { status: 'active' })).status, 200);
  assert.equal((await call('GET', '/auth/me', 'helper')).status, 200);
  assert.equal((await call('PUT', url, 'admin', {})).status, 400);
});

test('A8. Strangers cannot touch a workflow, its tasks or its comments', async () => {
  const wf = { id: newId(), orgId: 'org-a', title: 'Private plan', createdBy: people.owner.id, assigneeId: people.owner.id, status: 'in_progress', steps: [], createdAt: now() };
  await saveItem('workflows', wf);
  const made = await call('POST', `/v1/workflows/${wf.id}/tasks`, 'owner', { title: 'Book venue', assigneeId: people.helper.id });
  assert.equal(made.status, 201);
  const task = `/v1/workflows/${wf.id}/tasks/${made.data.data.task.id}`;
  const comments = `/v1/shares/comments/workflow/${wf.id}`;

  for (const who of ['stranger', 'outsideManager']) {
    assert.equal((await call('POST', `/v1/workflows/${wf.id}/tasks`, who, { title: 'x' })).status, 403, who);
    assert.equal((await call('PUT', task, who, { status: 'completed' })).status, 403, who);
    for (const status of ['completed', 'approved']) {
      assert.equal((await call('PUT', `/v1/workflows/${wf.id}/transition`, who, { status })).status, 403, who);
    }
    assert.equal((await call('GET', comments, who)).status, 403, who);
    assert.equal((await call('POST', comments, who, { body: 'hi' })).status, 403, who);
  }

  assert.equal((await call('PUT', task, 'helper', { status: 'in_progress' })).status, 200);
  assert.equal((await call('PUT', task, 'helper', { assigneeId: people.stranger.id })).status, 403);
  assert.equal((await call('POST', comments, 'owner', { body: 'hi' })).status, 201);

  const share = { resourceType: 'workflow', resourceId: wf.id, granteeEmail: people.stranger.email };
  assert.equal((await call('POST', '/v1/shares', 'owner', share)).status, 201);
  assert.equal((await call('GET', comments, 'stranger')).data.data.comments.length, 1);
  assert.equal((await call('POST', `/v1/workflows/${wf.id}/tasks`, 'stranger', { title: 'x' })).status, 403);
  assert.equal((await call('POST', '/v1/shares', 'owner', { ...share, permission: 'editor' })).status, 201);
  assert.equal((await call('POST', `/v1/workflows/${wf.id}/tasks`, 'stranger', { title: 'x' })).status, 201);
});

test('A9. Reloading demo data twice keeps ids, real accounts and their ID status', async () => {
  const artist = await signUp('Real Person');
  await saveItem('organizations', { id: 'org-kept', name: 'Kept', slug: 'kept' });
  assert.equal((await call('POST', '/admin/reseed', 'admin')).status, 200);
  const demo = () => db.artists.filter((a) => a.displayName.startsWith('DJ Maya')).map((a) => a.id);
  const first = demo();
  assert.equal((await call('POST', '/admin/reseed', 'admin')).status, 200);
  assert.equal(first.length, 1);
  assert.deepEqual(demo(), first);
  assert.equal(await getMongoDb().collection('artists').countDocuments({ _id: first[0] }), 1);
  assert.equal(await getMongoDb().collection('artists').countDocuments({ displayName: /^DJ Maya/ }), 1);
  const real = db.artists.find((a) => a.id === artist.id);
  assert.equal(real.verified, false);
  assert.ok(!db.users.find((u) => u.id === artist.userId).aadhaarVerified);
  assert.ok(db.organizations.some((o) => o.id === 'org-kept'));
});

test('sample profiles with celebrity names are hidden once, and an admin can show them again', async () => {
  const names = ['The Anirudh Band - Rockstar Live Experience', 'Sid Sriram - Soul & Carnatic Live', 'DSP Live Arena Band - Rockstar Devi Sri Prasad'];
  const other = 'Poorna Dance Troupe - Cinematic & Classical Fusion';
  assert.equal((await call('POST', '/admin/reseed', 'admin')).status, 200);
  const samples = names.map((name) => db.artists.find((a) => a.displayName === name));
  assert.ok(samples.every((a) => a?.status === 'approved'), 'the samples start out listed');
  assert.equal(await hideCelebritySamples(), 3);

  const shown = await listed('tier=all');
  for (const name of names) assert.ok(!shown.includes(name), name);
  assert.ok(shown.includes(other), 'other samples stay');
  assert.equal((await call('GET', `/artists/${samples[0].id}`)).status, 404);
  const ranked = (await call('GET', '/artists/leaderboard?limit=50')).data.leaderboard.map((a) => a.displayName);
  assert.ok(!names.some((name) => ranked.includes(name)));
  assert.equal((await getMongoDb().collection('artists').findOne({ id: samples[0].id })).status, 'suspended', 'saved');

  const restored = await call('PUT', `/admin/artists/${samples[0].id}/status`, 'admin', { status: 'approved' });
  assert.equal(restored.status, 200, JSON.stringify(restored.data));
  assert.equal(await hideCelebritySamples(), 0);
  assert.ok((await listed('tier=all')).includes(names[0]));
});
