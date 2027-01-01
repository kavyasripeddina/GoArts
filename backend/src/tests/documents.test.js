// GoArts AI - Vault document access tests
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import { app } from '../server.js';
import env from '../config/env.js';
import { connectMongo, closeMongo, getMongoDb } from '../db/mongo.js';
import { db, loadAllFromMongo, saveItem, newId, now } from '../db/inMemoryDb.js';

const VAULT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../uploads/vault');
const SECRET = 'private contract text';
const ORG = 'org-vault';
let server;
let origin;
let doc;
let decoy;
const storedFiles = () => getMongoDb().collection('vaultFiles.files').countDocuments();
const people = {};

async function call(method, url, who, { body, form, workspace } = {}) {
  const headers = {};
  if (who) headers.Authorization = `Bearer ${people[who].token}`;
  if (workspace) headers['X-Workspace-Id'] = workspace;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${origin}${url}`, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text).data; } catch { /* file body */ }
  return { status: res.status, text, data, headers: res.headers };
}

const download = (who, opts) => call('GET', `/api/v1/documents/${doc.id}/download`, who, opts);

async function wipe() {
  const mongo = getMongoDb();
  if (mongo?.databaseName !== 'goarts_test') throw new Error('Aborted: not connected to goarts_test.');
  for (const c of await mongo.listCollections({}, { nameOnly: true }).toArray()) await mongo.collection(c.name).deleteMany({});
}

before(async () => {
  await connectMongo();
  await wipe();
  await loadAllFromMongo();
  const roles = { owner: 'customer', member: 'customer', suspended: 'customer', stranger: 'customer', outsideManager: 'manager', friend: 'customer', admin: 'admin' };
  for (const [name, role] of Object.entries(roles)) {
    const user = { id: newId(), name, email: `${name}@goartstest.ai`, role, isActive: true, aadhaarVerified: true, createdAt: now(), updatedAt: now() };
    await saveItem('users', user);
    people[name] = { ...user, token: jwt.sign({ id: user.id }, env.jwt.secret) };
  }
  for (const [name, status] of [['owner', 'active'], ['member', 'active'], ['suspended', 'suspended']]) {
    await saveItem('members', { id: newId(), orgId: ORG, userId: people[name].id, role: 'customer', status });
  }
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
  const up = await call('POST', '/api/v1/documents/upload', 'owner', { workspace: ORG, body: { title: 'Contract', contentText: SECRET } });
  assert.equal(up.status, 201);
  doc = up.data.document;
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (decoy) fs.rmSync(decoy, { force: true });
  await wipe();
  await closeMongo();
});

test('V1. The direct file address fails for everyone, signed in or not', async () => {
  // Put a file where older versions kept it, to prove the folder itself is not served.
  fs.mkdirSync(VAULT, { recursive: true });
  decoy = path.join(VAULT, `test_${doc.storageKey}`);
  fs.writeFileSync(decoy, SECRET);
  for (const who of [null, 'stranger', 'owner', 'admin']) {
    for (const url of [`/uploads/vault/test_${doc.storageKey}`, `/uploads/vault/${doc.storageKey}`, `/api/uploads/vault/${doc.storageKey}`, `/uploads//vault/%2e/test_${doc.storageKey}`]) {
      const res = await call('GET', url, who);
      assert.equal(res.status, 404, `${who} ${url}`);
      assert.ok(!res.text.includes(SECRET));
    }
  }
});

test('V2. Download needs sign-in and permission', async () => {
  assert.equal((await download(null)).status, 401);
  assert.equal((await download('stranger')).status, 403);
  for (const [who, opts] of [['owner'], ['admin'], ['member', { workspace: ORG }]]) {
    const res = await download(who, opts);
    assert.equal(res.status, 200, who);
    assert.equal(res.text, SECRET);
  }
});

test('V3. Naming a workspace you are not an active member of gives nothing', async () => {
  for (const who of ['stranger', 'suspended', 'outsideManager']) {
    assert.equal((await download(who, { workspace: ORG })).status, 403, who);
    assert.equal((await call('GET', `/api/v1/documents/${doc.id}`, who, { workspace: ORG })).status, 403, who);
    assert.equal((await call('GET', '/api/v1/documents', who, { workspace: ORG })).data.documents.length, 0, who);
    assert.equal((await call('GET', '/api/v1/search?q=contract', who, { workspace: ORG })).data.results.documents.length, 0, who);
    assert.equal((await call('DELETE', `/api/v1/documents/${doc.id}`, who, { workspace: ORG })).status, 403, who);
  }
  const planted = await call('POST', '/api/v1/documents/upload', 'stranger', { workspace: ORG, body: { title: 'Planted', contentText: 'x' } });
  assert.equal(planted.data.document.orgId, null);
});

test('V4. Nobody can share a document they cannot open, and planted shares are ignored', async () => {
  const body = { resourceType: 'document', resourceId: doc.id, granteeEmail: people.stranger.email };
  assert.equal((await call('POST', '/api/v1/shares', 'stranger', { body })).status, 403);
  assert.equal((await call('POST', '/api/v1/shares', 'stranger', { body: { ...body, granteeEmail: null, createPublicLink: true } })).status, 403);
  await saveItem('shares', { id: newId(), resourceType: 'document', resourceId: doc.id, sharedByUserId: people.stranger.id, granteeUserId: people.stranger.id, permission: 'admin' });
  assert.equal((await download('stranger')).status, 403);
});

test('V5. A real share works until revoked, and viewers cannot replace the file', async () => {
  const made = await call('POST', '/api/v1/shares', 'owner', { body: { resourceType: 'document', resourceId: doc.id, granteeEmail: people.friend.email } });
  assert.equal(made.status, 201);
  assert.equal((await download('friend')).text, SECRET);

  const form = new FormData();
  form.append('documentId', doc.id);
  form.append('file', new Blob(['tampered']), 'new.txt');
  const count = await storedFiles();
  assert.equal((await call('POST', '/api/v1/documents/upload', 'friend', { form })).status, 403);
  assert.equal(await storedFiles(), count, 'refused upload must not be stored');
  assert.equal((await download('owner')).text, SECRET);

  await call('PUT', `/api/v1/shares/${made.data.share.id}/revoke`, 'owner', { body: {} });
  assert.equal((await download('friend')).status, 403);
});

test('V6. A public link shows details only, never the file location', async () => {
  const made = await call('POST', '/api/v1/shares', 'owner', { body: { resourceType: 'document', resourceId: doc.id, createPublicLink: true } });
  const link = await call('GET', `/api/v1/shares/link/${made.data.share.rawToken}`);
  assert.equal(link.status, 200);
  assert.equal(link.data.resource.id, doc.id);
  assert.ok(!link.text.includes(doc.storageKey));
});

test('V7. HTML files never open as a page, and non-English file names download', async () => {
  const form = new FormData();
  form.append('file', new Blob(['<script>1</script>'], { type: 'text/html' }), 'अनुबंध "1".html');
  const up = await call('POST', '/api/v1/documents/upload', 'owner', { form });
  assert.equal(up.status, 201);
  const res = await call('GET', `/api/v1/documents/${up.data.document.id}/download?preview=true`, 'owner');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/octet-stream');
  assert.match(res.headers.get('content-disposition'), /^attachment;/);
});

test('V8. Files live in the database, not on the server disk, byte for byte', async () => {
  const bytes = Buffer.alloc(700 * 1024, 0);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = (i * 31) % 256;
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: 'application/pdf' }), 'big.pdf');
  const up = await call('POST', '/api/v1/documents/upload', 'owner', { form });
  assert.equal(up.status, 201);
  const { id, storageKey } = up.data.document;
  assert.equal(fs.existsSync(path.join(VAULT, storageKey)), false);
  const res = await fetch(`${origin}/api/v1/documents/${id}/download`, { headers: { Authorization: `Bearer ${people.owner.token}` } });
  assert.equal(Number(res.headers.get('content-length')), bytes.length);
  assert.ok(Buffer.from(await res.arrayBuffer()).equals(bytes));
});

test('V9. Uploads stop at the size limit, and existing files still open', async () => {
  process.env.VAULT_MAX_TOTAL_MB = '0.5';
  try {
    const count = await storedFiles();
    const full = await call('POST', '/api/v1/documents/upload', 'owner', { body: { title: 'One more', contentText: 'x' } });
    assert.equal(full.status, 413);
    assert.match(full.text, /vault is full/);
    assert.equal(await storedFiles(), count);
    assert.equal((await download('owner')).text, SECRET);
  } finally {
    delete process.env.VAULT_MAX_TOTAL_MB;
  }
});

// Bookings, workflows and AI results share the same link feature, so they are covered here too.
const SHARED = [
  ['booking', 'bookings', 'owner', () => ({ customerId: people.owner.id, artistId: 'artist-1', eventType: 'PRIVATE-DETAIL' })],
  ['workflow', 'workflows', 'owner', () => ({ orgId: ORG, createdBy: people.owner.id, assigneeId: people.owner.id, title: 'PRIVATE-DETAIL' })],
  ['ai_execution', 'aiExecutions', 'owner', () => ({ orgId: ORG, userId: people.owner.id, prompt: 'PRIVATE-DETAIL' })],
];

for (const [type, collection, owner, fields] of SHARED) {
  test(`S1. Only people with access can share a ${type}`, async () => {
    const id = newId();
    await saveItem(collection, { id, ...fields(), createdAt: now() });
    const share = (who, opts = {}) =>
      call('POST', '/api/v1/shares', who, { ...opts, body: { resourceType: type, resourceId: id, createPublicLink: true } });

    for (const who of ['stranger', 'outsideManager', 'suspended']) {
      const made = await share(who, { workspace: ORG });
      const leaked = made.data ? await call('GET', `/api/v1/shares/link/${made.data.share.rawToken}`) : null;
      assert.ok(!leaked?.text.includes('PRIVATE-DETAIL'), `${who} made a public link and read the record signed out`);
      assert.equal(made.status, 403, who);
    }
    for (const who of [owner, 'admin']) {
      const made = await share(who);
      assert.equal(made.status, 201, who);
      const link = await call('GET', `/api/v1/shares/link/${made.data.share.rawToken}`);
      assert.equal(link.status, 200);
      assert.ok(link.text.includes('PRIVATE-DETAIL'));
    }
  });

  test(`S2. Links a stranger already made to a ${type} stop working`, async () => {
    const id = newId();
    const token = newId();
    await saveItem(collection, { id, ...fields(), createdAt: now() });
    await saveItem('shares', {
      id: newId(), resourceType: type, resourceId: id, sharedByUserId: people.stranger.id, isLink: true,
      tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    });
    const link = await call('GET', `/api/v1/shares/link/${token}`);
    assert.equal(link.status, 403);
    assert.ok(!link.text.includes('PRIVATE-DETAIL'));
  });
}

test('S3. The booked artist and the workspace manager can share; unknown types are refused', async () => {
  await saveItem('artists', { id: 'artist-1', userId: people.friend.id });
  await saveItem('members', { id: newId(), orgId: ORG, userId: people.outsideManager.id, role: 'manager', status: 'active' });
  const booking = { id: newId(), customerId: people.owner.id, artistId: 'artist-1' };
  const workflow = { id: newId(), orgId: ORG, createdBy: people.owner.id };
  await saveItem('bookings', booking);
  await saveItem('workflows', workflow);
  const share = (who, resourceType, resourceId) =>
    call('POST', '/api/v1/shares', who, { body: { resourceType, resourceId, createPublicLink: true } });
  assert.equal((await share('friend', 'booking', booking.id)).status, 201);
  assert.equal((await share('outsideManager', 'workflow', workflow.id)).status, 201);
  assert.equal((await share('member', 'workflow', workflow.id)).status, 403);
  assert.equal((await share('owner', 'user', people.admin.id)).status, 400);
  assert.equal((await share('owner', 'booking', 'missing')).status, 404);
});
