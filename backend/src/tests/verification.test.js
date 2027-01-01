// GoArts AI - ID verification from submission to decision, as seen by the customer, artist and admin
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { app } from '../server.js';
import env from '../config/env.js';
import { connectMongo, closeMongo, getMongoDb } from '../db/mongo.js';
import { db, loadAllFromMongo, saveItem, newId, now } from '../db/inMemoryDb.js';
import { aadhaarChecksumValid, moveInlineDocuments } from '../core/verification.js';

let server;
let origin;
let admin;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const photo = (bytes = Buffer.concat([PNG, randomBytes(8)])) => `data:image/png;base64,${bytes.toString('base64')}`;
let serial = 234500000000;
const aadhaar = () => String(++serial);

async function call(method, url, token, body) {
  const res = await fetch(`${origin}/api${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

async function signUp(role, name, extra = {}) {
  const r = await call('POST', '/auth/register', null, {
    name, email: `${newId()}@goartstest.ai`, password: 'GoArts_Test#2026$', role,
    ...(role === 'artist' ? { category: 'Singer', serviceType: 'Solo Singer', artistTier: 'emerging', startingPrice: 15000 } : {}), ...extra,
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const artist = () => db.artists.find((a) => a.userId === r.data.user.id);
  return { id: r.data.user.id, token: r.data.token, artist, record: () => db.verifications.find((v) => v.userId === r.data.user.id) };
}

const sendId = (who, extra = {}) =>
  call('POST', '/auth/verify-aadhaar', who.token, { legalName: 'Legal Person', aadhaarNumber: aadhaar(), idProofDoc: photo(), ...extra });
const apply = (who, extra = {}) =>
  call('POST', '/artists/verify-request', who.token, {
    legalName: 'Legal Person', idProofType: 'Aadhaar (UIDAI)', idProofNumber: aadhaar(), idProofDoc: photo(), tierRequested: 'emerging', ...extra,
  });
const decide = (who, body) => call('PUT', `/admin/verifications/${who.record().id}`, admin, body);
const me = async (who) => (await call('GET', '/auth/me', who.token)).data.user;
const mine = async (who) => (await call('GET', '/artists/my', who.token)).data.artist;
const book = (customer, artist) =>
  call('POST', '/bookings', customer.token, {
    artistId: artist.artist().id, eventType: 'Wedding', eventDate: '2028-05-05', venue: 'Hall', city: 'Hyderabad', budget: 50000,
  });
const lastNote = (who) => db.notifications.filter((n) => n.userId === who.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);

async function wipe() {
  const mongo = getMongoDb();
  if (mongo?.databaseName !== 'goarts_test') throw new Error('Aborted: not connected to goarts_test.');
  for (const c of await mongo.listCollections({}, { nameOnly: true }).toArray()) await mongo.collection(c.name).deleteMany({});
}
const storedFiles = () => getMongoDb().collection('vaultFiles.files').countDocuments();

before(async () => {
  await connectMongo();
  await wipe();
  await loadAllFromMongo();
  const user = { id: newId(), name: 'Admin', email: 'admin@goartstest.ai', role: 'admin', isActive: true, createdAt: now() };
  await saveItem('users', user);
  admin = jwt.sign({ id: user.id }, env.jwt.secret);
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  await wipe();
  await closeMongo();
});

test('V1. An ID needs a real photo or PDF, a valid number and a name', async () => {
  const c = await signUp('customer', 'Asha Rao');
  for (const bad of [
    { idProofDoc: undefined }, { idProofDoc: 'https://example.com/id.png' }, { idProofDoc: photo(Buffer.from('<script>alert(1)</script>')) },
    { idProofDoc: photo(Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)])) }, { aadhaarNumber: '123' }, { aadhaarNumber: '111111111111' },
    { legalName: '' }, { idType: 'Library card' }, { idType: 'PAN Card', aadhaarNumber: 'INVALID123' },
  ]) {
    assert.equal((await sendId(c, bad)).status, 400, JSON.stringify(bad).slice(0, 80));
  }
  assert.equal(c.record(), undefined, 'nothing is recorded for a bad submission');
  assert.equal(await storedFiles(), 0);
  assert.ok(aadhaarChecksumValid('234123412346'));
  assert.ok(!aadhaarChecksumValid('234123412347'));
});

test('V2. Customer: sent, changes asked, fixed, approved, and every account agrees', async () => {
  const c = await signUp('customer', 'Bina Shah');
  const a = await signUp('artist', 'Ready Artist');
  await apply(a);
  assert.equal((await decide(a, { status: 'approved', artistTier: 'emerging' })).status, 200);

  assert.equal((await sendId(c, { legalName: 'Bina Shah' })).status, 200);
  assert.equal((await me(c)).aadhaarStatus, 'under_review');
  assert.equal((await book(c, a)).data.code, 'CUSTOMER_KYC_REQUIRED');

  assert.equal((await decide(c, { status: 'needs_info' })).status, 400, 'the customer must be told what to fix');
  assert.equal((await decide(c, { status: 'needs_info', adminNotes: 'The photo is blurred.' })).status, 200);
  const asked = await me(c);
  assert.equal(asked.aadhaarStatus, 'needs_info');
  assert.equal(asked.adminNotes, 'The photo is blurred.');
  assert.match(lastNote(c).message, /blurred/);

  const number = c.record().idProofNumber;
  const oldKey = c.record().idProofDocKey;
  const files = await storedFiles();
  assert.equal((await sendId(c, { aadhaarNumber: '', legalName: 'Bina Shah' })).status, 200, 'the number on file can be kept');
  assert.equal(c.record().idProofNumber, number);
  assert.notEqual(c.record().idProofDocKey, oldKey);
  assert.equal(await storedFiles(), files, 'the replaced photo is deleted');

  assert.equal((await decide(c, { status: 'approved' })).status, 200);
  const ok = await me(c);
  assert.equal(ok.aadhaarVerified, true);
  assert.equal(ok.aadhaarStatus, 'verified');
  assert.equal(ok.adminNotes, '');
  assert.match(lastNote(c).message, /You can now book/);
  const row = (await call('GET', '/admin/customers', admin)).data.customers.find((x) => x.id === c.id);
  assert.equal(row.aadhaarVerified, true);
  assert.equal((await book(c, a)).status, 201);

  assert.equal((await sendId(c)).data.code, 'ALREADY_VERIFIED');
  assert.equal((await me(c)).aadhaarVerified, true, 'a repeat submission must not undo the approval');
  assert.equal((await call('PUT', '/auth/me', c.token, { name: 'Somebody Else' })).status, 400);
  assert.equal((await call('PUT', '/auth/me', c.token, { name: 'Bina Shah', city: 'Pune' })).status, 200);
});

test('V3. ID files and hashes reach admins only', async () => {
  const c = await signUp('customer', 'Chitra Das');
  const a = await signUp('artist', 'Chitra Live');
  const bytes = Buffer.concat([PNG, randomBytes(8)]);
  await sendId(c, { idProofDoc: photo(bytes) });
  const sent = await apply(a);
  const url = `${origin}/api/admin/verifications/${c.record().id}/document`;
  const open = (token) => fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  assert.equal((await open()).status, 401);
  assert.equal((await open(c.token)).status, 403);
  assert.equal((await open(a.token)).status, 403);
  const res = await open(admin);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.match(res.headers.get('cache-control'), /no-store/);
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes);

  const replies = [sent.data, await me(c), await mine(a), (await call('GET', `/artists/${a.artist().id}`)).data,
    (await call('GET', '/admin/verifications', admin)).data, (await call('GET', '/admin/artists', admin)).data,
    (await decide(c, { status: 'approved' })).data];
  for (const reply of replies) {
    assert.doesNotMatch(JSON.stringify(reply), /idProofDocKey|idProofHash|aadhaarHash|idProofDocHash|base64|"password"/);
  }
});

test('V4. No approval without an ID file, by any route', async () => {
  const c = await signUp('customer', 'Old Customer');
  await saveItem('verifications', { id: newId(), userId: c.id, role: 'customer', verificationTrack: 'customer_kyc', legalName: 'Old Customer', idProofNumber: 'XXXX-XXXX-1111', status: 'under_review', createdAt: now() });
  assert.equal((await decide(c, { status: 'approved' })).data.code, 'ID_DOCUMENT_REQUIRED');
  assert.equal((await call('PUT', `/admin/customers/${c.id}/kyc`, admin, { status: 'approved' })).status, 409);
  assert.equal((await call('PUT', `/admin/customers/${c.id}/kyc`, admin, { status: 'banana' })).status, 400);
  assert.equal((await me(c)).aadhaarVerified, false);
  assert.equal((await decide(c, { status: 'needs_info', adminNotes: 'Please add a photo of your ID.' })).status, 200);

  const never = await signUp('customer', 'Never Sent');
  assert.equal((await call('PUT', `/admin/customers/${never.id}/kyc`, admin, { status: 'approved' })).status, 404);
  const a = await signUp('artist', 'No Id Artist');
  for (const verificationStatus of ['verified', 'celebrity_verified']) {
    assert.equal((await call('PUT', `/admin/artists/${a.artist().id}/tier`, admin, { verificationStatus })).status, 409);
  }
  await call('PUT', `/admin/artists/${a.artist().id}/status`, admin, { status: 'approved', verificationStatus: 'verified' });
  assert.equal((await mine(a)).verified, false);
});

test('V5. Emerging artist: approved, then revoked, and bookings follow', async () => {
  const c = await signUp('customer', 'Dev Customer');
  await sendId(c);
  await decide(c, { status: 'approved' });
  const a = await signUp('artist', 'Rising Voice');
  assert.equal((await book(c, a)).data.code, 'ARTIST_KYC_REQUIRED');
  await apply(a);
  assert.equal((await mine(a)).verificationStatus, 'under_review');
  await decide(a, { status: 'approved', artistTier: 'emerging' });
  const shown = await mine(a);
  assert.deepEqual([shown.verificationStatus, shown.artistTier, shown.verified, shown.status], ['verified', 'emerging', true, 'approved']);
  assert.equal((await me(a)).aadhaarVerified, true);
  assert.equal((await book(c, a)).status, 201);

  await decide(a, { status: 'rejected', adminNotes: 'The ID belongs to someone else.' });
  assert.equal((await mine(a)).verificationStatus, 'rejected');
  assert.equal((await me(a)).aadhaarVerified, false);
  assert.equal((await book(c, a)).data.code, 'ARTIST_KYC_REQUIRED');
});

test('V6. Established artist: hidden until approved, hidden again if revoked', async () => {
  const a = await signUp('artist', 'Stadium Star', { artistTier: 'established', startingPrice: 500000, serviceType: 'Celebrity Singer' });
  const isPublic = async () => (await call('GET', `/artists/${a.artist().id}`)).status === 200;
  assert.equal(await isPublic(), false);
  assert.equal((await mine(a)).verificationStatus, 'unverified', 'nothing was sent, so nothing is under review');
  let queue = (await call('GET', '/admin/verifications?track=artists', admin)).data;
  assert.ok(queue.notSubmitted.some((x) => x.id === a.artist().id));

  assert.equal((await apply(a, { tierRequested: 'established' })).status, 400, 'proof of public work is needed');
  assert.equal((await apply(a, { tierRequested: 'established', officialLinks: { instagram: '@stadiumstar', website: 'javascript:alert(1)' } })).status, 201);
  assert.equal(a.record().officialLinks.website, '');
  queue = (await call('GET', '/admin/verifications?track=artists&tier=established&status=pending', admin)).data;
  assert.ok(queue.verifications.some((v) => v.id === a.record().id));
  assert.ok(!queue.notSubmitted.some((x) => x.id === a.artist().id));

  await decide(a, { status: 'approved', artistTier: 'established' });
  assert.equal(await isPublic(), true);
  assert.equal((await mine(a)).verificationStatus, 'celebrity_verified');
  queue = (await call('GET', '/admin/verifications?track=artists&status=approved', admin)).data;
  assert.ok(queue.verifications.some((v) => v.id === a.record().id));
  await decide(a, { status: 'needs_info', adminNotes: 'Please confirm your manager.' });
  assert.equal(await isPublic(), false);
});

test('V7. A verified artist asking for the established tier keeps their badge', async () => {
  const a = await signUp('artist', 'Climbing Singer');
  await apply(a);
  await decide(a, { status: 'approved', artistTier: 'emerging' });
  const ask = { tierRequested: 'established', idProofNumber: '', idProofDoc: '', officialLinks: { youtube: 'https://youtube.com/@x' } };
  assert.equal((await apply(a, ask)).status, 201, 'the verified ID is reused');
  assert.equal((await mine(a)).verified, true);
  await decide(a, { status: 'rejected', adminNotes: 'Not enough public work yet.' });
  const after = await mine(a);
  assert.deepEqual([after.verified, after.artistTier, after.verificationRecord.status], [true, 'emerging', 'rejected']);
  await apply(a, ask);
  await decide(a, { status: 'approved', artistTier: 'established' });
  assert.equal((await mine(a)).verificationStatus, 'celebrity_verified');
});

test('V8. Two reviews and double submissions cannot cross', async () => {
  const c = await signUp('customer', 'Eager Person');
  await sendId(c);
  const seen = c.record().submittedAt;
  await new Promise((r) => setTimeout(r, 5));
  await sendId(c);
  assert.equal((await decide(c, { status: 'approved', submittedAt: seen })).data.code, 'VERIFICATION_CHANGED');
  assert.equal((await me(c)).aadhaarVerified, false);

  const number = aadhaar();
  const [x, y] = [await signUp('customer', 'Twin One'), await signUp('customer', 'Twin Two')];
  const results = await Promise.all([x, y].map((w) => sendId(w, { aadhaarNumber: number })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.doesNotMatch(results.find((r) => r.status === 409).data.error, /Twin/, 'the other person is not named');
});

test('V9. Warnings for the admin, and no renaming into someone famous', async () => {
  const a = await signUp('artist', 'Plain Name');
  await apply(a, { idProofNumber: '234123412347', legalName: 'Other Human' });
  assert.equal(a.record().securityChecks.suspiciousFlags.length, 2);
  assert.equal((await call('PUT', '/artists/my', a.token, { displayName: 'Arijit Singh' })).status, 400);
  assert.equal((await call('PUT', '/artists/my', a.token, { displayName: 'rising voice' })).status, 409);
  assert.equal((await call('PUT', '/artists/my', a.token, { displayName: 'Plain Name Live' })).status, 200);
});

test('V10. Older files move out of the records, and deleting an account deletes its ID', async () => {
  const c = await signUp('customer', 'Legacy Person');
  await saveItem('verifications', { id: newId(), userId: c.id, role: 'customer', legalName: 'Legacy Person', status: 'under_review', idProofDoc: photo(), createdAt: now() });
  const files = await storedFiles();
  await moveInlineDocuments();
  assert.equal(c.record().idProofDoc, '');
  assert.equal(await storedFiles(), files + 1);
  assert.equal((await decide(c, { status: 'approved' })).status, 200);
  await call('DELETE', `/admin/customers/${c.id}`, admin, { reason: 'test' });
  assert.equal(await storedFiles(), files);
});
