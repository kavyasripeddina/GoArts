// GoArts AI - Event photos to a reel or poster, and publishing them for everyone to see
import crypto from 'node:crypto';
import http from 'node:http';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

const PASSWORD = 'GoArts_Test#2026$';
const who = {};
let m; let server; let baseUrl; let google; let answer; let asked = [];

const call = async (method, path, body, who_) => {
  const res = await fetch(`${baseUrl}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(who_ ? { Authorization: `Bearer ${who_.token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};
const file = (path, headers = {}) => fetch(`${baseUrl}${path}`, { headers });
async function account(role, plan, { verified = true } = {}) {
  const email = `${role}_${crypto.randomUUID()}@goartstest.ai`;
  const id = m.newId();
  await m.saveItem('users', { id, name: `Test ${role}`, email, phone: '9876543210', role, isActive: true, aadhaarVerified: verified, subscriptionTier: plan, password: await bcrypt.hash(PASSWORD, 4), createdAt: m.now() });
  const artistId = role === 'artist' ? m.newId() : '';
  if (artistId) await m.saveItem('artists', { id: artistId, userId: id, displayName: 'Asha Rao', category: 'Singer', city: 'Pune', status: 'approved', verified, aadhaarVerified: verified, createdAt: m.now() });
  return { id, artistId, email, token: (await call('POST', '/auth/login', { email, password: PASSWORD })).data.token };
}
const url = (type, head, size = 400) => `data:${type};base64,${Buffer.concat([Buffer.from(head), crypto.randomBytes(size)]).toString('base64')}`;
const PNG = () => url('image/png', [0x89, 0x50, 0x4e, 0x47]);
const MP4 = (size) => url('video/mp4', [0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70], size);
const poster = (more) => ({ kind: 'poster', title: 'Ghazal night', text: 'Thank you Pune', picture: PNG(), shape: 0.8, agreed: true, ...more });
const reel = (more) => ({ kind: 'reel', title: 'Our show', picture: PNG(), video: MP4(), shape: 0.5625, agreed: true, ...more });

before(async () => {
  google = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      asked.push(JSON.parse(raw));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] }, finishReason: 'STOP' }] }));
    });
  });
  await new Promise((resolve) => { google.listen(0, '127.0.0.1', resolve); });
  process.env.GOOGLE_GEMINI_BASE_URL = `http://127.0.0.1:${google.address().port}`;
  const mongo = await import('../db/mongo.js');
  const testDb = await mongo.connectMongo();
  if (testDb?.databaseName !== 'goarts_test') throw new Error('Tests aborted: not connected to goarts_test.');
  for (const c of await testDb.listCollections({}, { nameOnly: true }).toArray()) await testDb.collection(c.name).deleteMany({});
  m = { ...mongo, ...(await import('../db/inMemoryDb.js')), ...(await import('../server.js')) };
  await new Promise((resolve) => { server = m.app.listen(0, resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  who.admin = await account('admin');
  who.customer = await account('customer', 'elite');
  who.artist = await account('artist', 'elite');
  who.pro = await account('customer', 'pro');
  who.unchecked = await account('customer', 'elite', { verified: false });
  who.uncheckedArtist = await account('artist', 'elite', { verified: false });
});
after(async () => { google.close(); server.close(); await m.closeMongo?.(); setTimeout(() => process.exit(process.exitCode || 0), 200).unref(); });
beforeEach(() => { process.env.GEMINI_API_KEY = 'AIza-test-key-123456'; asked = []; });

test('P1. Event photos become a reel: AI orders them, and only real photos are used once', async () => {
  answer = { scenes: [{ photo: 2, words: 'The first song', small: '', focusX: 30, focusY: 400 }, { photo: 9, words: 'Not there' }, { photo: 2, words: 'Again' }, { photo: 1, words: '', small: '', focusX: 'x' }], ending: { words: 'Book us', small: '' }, tune: 'dance', template: 'kites', makerNamedColours: 'no' };
  const { status, data } = await call('POST', '/ai/event-photos', { kind: 'reel', count: 2, photos: [PNG(), PNG()], title: 'Anu, call 9876543210', templates: [{ id: 'kites', about: 'Kites' }] }, who.customer);
  assert.equal(status, 200, JSON.stringify(data));
  assert.equal(data.aiWritten, true);
  assert.deepEqual(data.reel.scenes.map((s) => s.photo), [1, 0]);
  assert.deepEqual([data.reel.scenes[0].x, data.reel.scenes[0].y, data.reel.scenes[1].x], [30, 100, 50]);
  assert.equal(data.reel.template, 'kites');
  assert.equal(asked[0].contents[0].parts.filter((p) => p.inlineData).length, 2);
  assert.doesNotMatch(JSON.stringify(asked[0]), /9876543210/);
});

test('P2. Without AI, or when the person keeps the photos from AI, every photo is still used', async () => {
  const quiet = await call('POST', '/ai/event-photos', { kind: 'poster', count: 4, photos: [], title: 'College fest' }, who.artist);
  assert.equal(asked.length, 0, 'nothing was sent');
  assert.equal(quiet.data.poster.photos.length, 4);
  assert.equal(quiet.data.poster.headline, 'College fest');
  assert.match(quiet.data.notice, /did not look/);
  delete process.env.GEMINI_API_KEY;
  const off = await call('POST', '/ai/event-photos', { kind: 'reel', count: 3, photos: [PNG(), PNG(), PNG()], title: 'College fest' }, who.admin);
  assert.equal(off.data.aiWritten, false);
  assert.equal(off.data.reel.scenes.length, 3);
  assert.equal(off.data.reel.scenes[0].words, 'College fest');
});

test('P3. Event photos need Elite, and bad files are refused', async () => {
  assert.equal((await call('POST', '/ai/event-photos', { kind: 'reel', count: 1, photos: [PNG()] }, who.pro)).status, 403);
  assert.equal((await call('POST', '/ai/event-photos', { kind: 'reel', count: 1 })).status, 401);
  assert.equal((await call('POST', '/ai/event-photos', { kind: 'reel', count: 0 }, who.customer)).status, 400);
  assert.equal((await call('POST', '/ai/event-photos', { kind: 'reel', count: 1, photos: ['data:image/png;base64,PHN2Zz4='] }, who.customer)).status, 400);
});

test('P4. Only Elite members with an approved ID and admins can publish, and only on purpose', async () => {
  assert.equal((await call('POST', '/posts', poster())).status, 401);
  assert.equal((await call('POST', '/posts', poster(), who.pro)).status, 403);
  for (const person of [who.unchecked, who.uncheckedArtist]) assert.equal((await call('POST', '/posts', poster(), person)).data.code, 'ID_VERIFICATION_REQUIRED');
  assert.equal((await call('POST', '/posts', poster({ agreed: false }), who.customer)).status, 400);
  assert.equal((await call('POST', '/posts', poster({ agreed: 'yes' }), who.customer)).status, 400);
  assert.equal((await call('POST', '/posts', poster({ kind: 'note' }), who.customer)).status, 400, 'notes are for admins');
  assert.equal((await call('POST', '/posts', reel({ video: url('video/mp4', [1, 2, 3, 4, 5, 6, 7, 8]) }), who.customer)).status, 400);
  assert.equal((await call('POST', '/posts', reel({ video: MP4(6.1 * 1024 * 1024) }), who.customer)).status, 413);
  assert.equal(m.db.posts.length, 0);
});

test('P5. Visitors see posts without signing in, and nothing private', async () => {
  const a = (await call('POST', '/posts', poster({ action: 'join' }), who.artist)).data.post;
  const c = (await call('POST', '/posts', reel(), who.customer)).data.post;
  const g = (await call('POST', '/posts', { kind: 'note', title: 'Welcome', text: 'Join us', action: 'join', agreed: true }, who.admin)).data.post;
  const all = (await call('GET', '/posts')).data;
  assert.deepEqual(new Set(all.posts.map((p) => p.id)), new Set([a.id, c.id, g.id]));
  assert.doesNotMatch(JSON.stringify(all), /goartstest|98765|userId|u-/);
  assert.equal(all.posts.find((p) => p.id === a.id).action, '', 'buttons are for admins');
  assert.deepEqual((await call('GET', '/posts?from=goarts')).data.posts.map((p) => p.id), [g.id]);
  assert.deepEqual((await call('GET', `/posts?artist=${who.artist.artistId}`)).data.posts.map((p) => p.by), ['Asha Rao']);
  assert.equal(m.db.notifications.filter((n) => n.userId === who.admin.id && n.type === 'new_post').length, 2);
});

test('P6. Videos can be fetched in parts, as iPhones need', async () => {
  const video = MP4(5000);
  const bytes = Buffer.from(video.split(',')[1], 'base64');
  const { post } = (await call('POST', '/posts', reel({ video }), who.admin)).data;
  const whole = await file(`/posts/${post.id}/video`);
  assert.equal(whole.headers.get('content-type'), 'video/mp4');
  assert.deepEqual(Buffer.from(await whole.arrayBuffer()), bytes);
  for (const [range, from, to] of [['bytes=0-1', 0, 1], ['bytes=100-', 100, bytes.length - 1], ['bytes=-50', bytes.length - 50, bytes.length - 1]]) {
    const part = await file(`/posts/${post.id}/video`, { Range: range });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get('content-range'), `bytes ${from}-${to}/${bytes.length}`);
    assert.deepEqual(Buffer.from(await part.arrayBuffer()), bytes.subarray(from, to + 1));
  }
  assert.equal((await file(`/posts/${post.id}/video`, { Range: 'bytes=99999-' })).status, 416);
  assert.equal((await file(`/posts/${post.id}/video`, { 'If-None-Match': whole.headers.get('etag') })).status, 304);
});

test('P7. An admin can hide any post at once, and its maker can take it down', async () => {
  const post = m.db.posts.find((p) => p.userId === who.customer.id);
  assert.equal((await call('PATCH', `/posts/${post.id}`, { hidden: true }, who.artist)).status, 403);
  assert.equal((await call('PATCH', `/posts/${post.id}`, { hidden: true }, who.admin)).status, 200);
  assert.ok(!(await call('GET', '/posts')).data.posts.some((p) => p.id === post.id));
  assert.equal((await call('GET', `/posts/${post.id}`)).status, 404);
  const tag = `"${post.id}-video"`;
  assert.equal((await file(`/posts/${post.id}/video`, { 'If-None-Match': tag })).status, 404, 'a saved copy is not confirmed');
  assert.equal((await file(`/posts/${post.id}/video`, { Authorization: `Bearer ${who.artist.token}` })).status, 404);
  for (const viewer of [who.customer, who.admin]) assert.equal((await file(`/posts/${post.id}/video`, { Authorization: `Bearer ${viewer.token}` })).status, 200);
  assert.equal((await call('GET', '/posts/mine', null, who.customer)).data.posts[0].hidden, true);
  assert.ok(m.db.notifications.some((n) => n.userId === who.customer.id && n.type === 'post_visibility'));
  assert.equal((await call('GET', '/posts/all', null, who.customer)).status, 403);
  assert.equal((await call('DELETE', `/posts/${post.id}`, null, who.artist)).status, 404);
  assert.equal((await call('DELETE', `/posts/${post.id}`, null, who.customer)).status, 200);
  const left = await m.getMongoDb().collection('vaultFiles.files').countDocuments({ _id: { $regex: post.id } });
  assert.equal(left, 0, 'the files are gone too');
});

test('P8. Each member has a limit, all posts share a limit, and a switched-off account is not shown', async () => {
  for (let i = 0; i < 2; i += 1) assert.equal((await call('POST', '/posts', reel(), who.customer)).status, 201);
  assert.equal((await call('POST', '/posts', reel(), who.customer)).status, 409);
  const many = await Promise.all(Array.from({ length: 6 }, () => call('POST', '/posts', poster(), who.customer)));
  assert.deepEqual(many.map((r) => r.status).sort(), [201, 201, 201, 201, 409, 409]);
  process.env.POSTS_MAX_TOTAL_MB = '0.001';
  assert.equal((await call('POST', '/posts', poster(), who.admin)).status, 507);
  delete process.env.POSTS_MAX_TOTAL_MB;
  await m.updateById('artists', who.artist.artistId, { status: 'suspended' });
  assert.equal((await call('GET', `/posts?artist=${who.artist.artistId}`)).data.posts.length, 0);
  const { removePostsOf } = await import('../routes/posts.js');
  await removePostsOf(who.customer.id);
  assert.ok(!m.db.posts.some((p) => p.userId === who.customer.id));
});
