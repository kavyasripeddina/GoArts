// GoArts AI - Every AI tool for every kind of account, with AI working, failing and switched off
import crypto from 'node:crypto';
import http from 'node:http';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

const PASSWORD = 'GoArts_Test#2026$';
const who = {};
let m; let server; let baseUrl; let google;
// A stand-in for Google: `reply(model, body)` returns an answer or { status, message }
let reply; let asked = [];

const sample = (schema) => {
  if (schema.enum) return schema.enum[0];
  if (schema.type === 'NUMBER') return 2;
  if (schema.type === 'ARRAY') return [sample(schema.items), sample(schema.items)];
  if (schema.type === 'OBJECT') return Object.fromEntries(Object.entries(schema.properties).map(([k, v]) => [k, sample(v)]));
  return 'From the AI';
};
const textAnswer = (data) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] }, finishReason: 'STOP' }] });
const working = (model, body) => (body.generationConfig?.responseModalities
  ? { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'AAAA' } }] } }] }
  : textAnswer(sample(body.generationConfig.responseSchema)));

async function call(method, path, body, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
async function account(role, plan) {
  const email = `${role}_${crypto.randomUUID()}@goartstest.ai`;
  const id = m.newId();
  await m.saveItem('users', { id, name: `Test ${role}`, email, role, isActive: true, aadhaarVerified: true, subscriptionTier: plan, password: await bcrypt.hash(PASSWORD, 4), createdAt: m.now() });
  if (role === 'artist') await m.saveItem('artists', { id: m.newId(), userId: id, displayName: 'Asha Rao', category: 'Singer', city: 'Pune', startingPrice: 20000, languages: ['Hindi'], genres: ['Ghazal'], bio: 'Ghazal singer.', status: 'approved', verified: true, rating: 0, reviewCount: 0, createdAt: m.now() });
  return { id, token: (await call('POST', '/auth/login', { email, password: PASSWORD })).data.token };
}
const soon = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const lastPrompt = () => JSON.stringify(asked.at(-1)?.body || {});

before(async () => {
  google = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const model = req.url.match(/models\/([^:]+):/)?.[1];
      const body = JSON.parse(raw);
      asked.push({ model, body });
      const out = reply(model, body);
      res.writeHead(out.status || 200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out.status ? { error: { code: out.status, message: out.message, status: 'ERROR' } } : out));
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
  who.free = await account('customer');
  await m.saveItem('events', { id: 'gig-1', customerId: who.customer.id, title: 'Ghazal evening', description: 'Call me on 98765 43210 or host@example.com', category: 'Singer', city: 'Pune', eventDate: soon(30), budget: 50000, status: 'open', createdAt: m.now() });
  await m.saveItem('supportTickets', { id: 'ticket-1', userId: who.customer.id, topicLabel: 'Payment or refund', status: 'open', messages: [{ id: '1', from: 'user', text: 'My number is +91 98765 43210, where is my refund?' }], createdAt: m.now() });
});
after(async () => { google.close(); server.close(); await m.closeMongo?.(); setTimeout(() => process.exit(process.exitCode || 0), 200).unref(); });
beforeEach(() => { process.env.GEMINI_API_KEY = 'AIza-test-key-123456'; reply = working; asked = []; });

const makers = [
  ['/ai/generate-poster', (d) => d.concept.headline],
  ['/ai/video-reel/generate', (d) => d.reel.scenes[0].words],
  ['/ai/social-content', (d) => d.posts.instagram.caption],
];

test('S1. Each account has its own purposes, and the AI is told who is asking', async () => {
  const seen = new Set();
  for (const role of ['customer', 'artist', 'admin']) {
    const studio = (await call('GET', '/ai/studio', null, who[role].token)).data;
    assert.equal(studio.role, role);
    for (const p of studio.purposes) { assert.ok(!seen.has(`${p.id}:${p.label}`)); seen.add(`${p.id}:${p.label}`); }
    for (const [path, read] of makers) {
      const r = await call('POST', path, { purpose: studio.purposes[1].id, title: 'Sangeet', contact: '98765 43210', notes: 'Ring 9876543210', roleMode: 'customer' }, who[role].token);
      assert.equal(r.status, 200, JSON.stringify(r.data));
      assert.equal(r.data.aiWritten, true);
      assert.equal(read(r.data), 'From the AI');
      assert.doesNotMatch(lastPrompt(), /98765/, 'phone numbers stay on GoArts');
    }
    assert.match(lastPrompt(), { customer: /wants guests to come/, artist: /more bookings/, admin: /runs GoArts/ }[role]);
  }
});

test('S2. Without AI the makers still work, and say that the words are not from AI', async () => {
  delete process.env.GEMINI_API_KEY;
  for (const role of ['customer', 'artist', 'admin']) {
    for (const [path, read] of makers) {
      const r = await call('POST', path, { title: 'Sangeet', who: 'Asha Rao', date: '2029-03-04', venue: 'Pune' }, who[role].token);
      assert.equal(r.status, 200);
      assert.equal(r.data.aiWritten, false);
      assert.match(r.data.notice, /not switched on/);
      assert.ok(read(r.data).length > 3);
    }
  }
  assert.equal((await call('POST', '/ai/assist/invite', { notes: 'hello' }, who.customer.token)).status, 503);
  assert.equal((await call('POST', '/ai/picture', { prompt: 'a warm stage' }, who.artist.token)).data.code, 'no_key');
});

test('S3. Reel scenes add up to the length that was asked for', async () => {
  for (const seconds of [6, 15, 23, 60]) {
    for (const key of ['AIza-test-key-123456', '']) {
      process.env.GEMINI_API_KEY = key;
      const { reel } = (await call('POST', '/ai/video-reel/generate', { title: 'Show', date: '2029-01-02', targetDuration: seconds }, who.artist.token)).data;
      assert.equal(reel.scenes.reduce((s, x) => s + x.seconds, 0), seconds);
      assert.ok(reel.scenes.every((s) => s.seconds >= 1));
    }
  }
});

test('S4. Only Elite members and admins can use the makers', async () => {
  for (const path of [...makers.map(([p]) => p), '/ai/picture']) {
    assert.equal((await call('POST', path, { title: 'x', prompt: 'a warm stage' }, who.free.token)).status, 403);
    assert.equal((await call('POST', path, { title: 'x' })).status, 401);
  }
});

test('S5. One busy model is not the end, and the reason for a failure is told plainly', async () => {
  reply = (model, body) => (asked.length === 1 ? { status: 429, message: 'quota' } : working(model, body));
  assert.equal((await call('POST', '/ai/generate-poster', { title: 'Show' }, who.artist.token)).data.aiWritten, true);
  assert.equal(asked.length, 2);
  reply = () => ({ status: 400, message: 'API key not valid. AIzaSyABCDEFGHIJKLMNOP' });
  const check = (await call('POST', '/ai/check', { what: 'text' }, who.admin.token)).data;
  assert.equal(check.ok, false);
  assert.match(check.message, /did not accept/);
  assert.doesNotMatch(check.detail, /AIzaSy/);
  reply = () => ({ status: 429, message: 'Quota exceeded for generate_content_free_tier_requests, limit: 0' });
  const picture = await call('POST', '/ai/picture', { prompt: 'a warm stage' }, who.artist.token);
  assert.equal(picture.status, 503);
  assert.equal(picture.data.code, 'billing');
  assert.equal((await call('POST', '/ai/check', {}, who.customer.token)).status, 403);
});

test('S6. AI pictures are limited to 10 a day for each person', async () => {
  for (let i = 9; i >= 0; i -= 1) {
    const r = await call('POST', '/ai/picture', { prompt: 'a warm stage' }, who.customer.token);
    assert.equal(r.status, 200);
    assert.equal(r.data.picturesLeft, i);
    assert.match(r.data.image, /^data:image\/png;base64,/);
  }
  assert.equal((await call('POST', '/ai/picture', { prompt: 'a warm stage' }, who.customer.token)).status, 429);
});

test('S7. Each account reaches only its own writing helpers', async () => {
  const mine = {
    customer: { 'gig-post': { notes: 'a singer' }, invite: { notes: 'come' }, 'artist-message': { notes: 'hi' } },
    artist: { pitch: { gigId: 'gig-1' }, bio: {}, reply: { received: 'Are you free?' } },
    admin: { insights: { notes: 'How are we doing?' }, 'support-reply': { ticketId: 'ticket-1' }, notice: { notes: 'New rules' } },
  };
  for (const role of Object.keys(mine)) {
    for (const [tool, body] of Object.entries(mine[role])) {
      const r = await call('POST', `/ai/assist/${tool}`, body, who[role].token);
      assert.equal(r.status, 200, `${role} ${tool} ${JSON.stringify(r.data)}`);
      assert.equal(r.data.drafts[0].text, 'From the AI');
      assert.doesNotMatch(lastPrompt(), /98765|host@example/);
      for (const other of Object.keys(mine).filter((x) => x !== role)) {
        assert.equal((await call('POST', `/ai/assist/${tool}`, body, who[other].token)).status, 404);
      }
    }
  }
  assert.equal((await call('POST', '/ai/assist/constructor', {}, who.admin.token)).status, 404);
  assert.equal((await call('POST', '/ai/assist/pitch', {}, who.artist.token)).status, 400);
});

test('S8. A plan reads Indian amounts, adds up, and recommends real artists', async () => {
  delete process.env.GEMINI_API_KEY;
  const { plan, aiWritten } = (await call('POST', '/ai/plan', { description: 'College fest in Pune for 2,000 students with a singer, budget ₹5 lakh' }, who.customer.token)).data;
  assert.equal(aiWritten, false);
  assert.equal(plan.interpretedRequirements.budget, '₹5,00,000');
  assert.equal(plan.interpretedRequirements.audienceSize, 2000);
  assert.equal(plan.budgetAllocation.reduce((s, b) => s + b.allocated, 0), 500000);
  assert.equal(plan.artistRecommendations[0].artists[0].displayName, 'Asha Rao');
  process.env.GEMINI_API_KEY = 'AIza-test-key-123456';
  const ai = (await call('POST', '/ai/plan', { eventType: 'Wedding', budget: 90000 }, who.customer.token)).data;
  assert.equal(ai.aiWritten, true);
  assert.equal(ai.plan.budgetAllocation.reduce((s, b) => s + b.allocated, 0), 90000);
});

test('S9. Questions, shows and matching answer with and without AI', async () => {
  for (const key of ['AIza-test-key-123456', '']) {
    process.env.GEMINI_API_KEY = key;
    const ai = Boolean(key);
    for (const token of [who.customer.token, who.artist.token, who.admin.token]) {
      const r = await call('POST', '/ai/chat', { message: 'What does a singer cost?', history: [{ sender: 'user', text: 'hi' }] }, token);
      assert.equal(r.data.aiWritten, ai);
      assert.ok(r.data.response.length > 5);
    }
    const show = (await call('POST', '/ai/gig-prep', { durationMinutes: 60 }, who.artist.token)).data;
    assert.equal(show.aiWritten, ai);
    if (!ai) assert.ok(Math.abs(show.plan.songs.reduce((s, x) => s + x.minutes, 0) - 60) <= 3);
  }
  reply = () => textAnswer({ picks: [{ n: 0, fit: 91, reason: 'Sings ghazals' }, { n: 99, fit: 80, reason: 'Not real' }] });
  process.env.GEMINI_API_KEY = 'AIza-test-key-123456';
  const match = (await call('POST', '/ai/match', { eventType: 'Anniversary', city: 'Pune', wish: 'soft ghazals' }, who.customer.token)).data;
  assert.equal(match.matches.length, 1);
  assert.equal(match.matches[0].score, 91);
  assert.equal(match.matches[0].reasons[0], 'Sings ghazals');
  const full = (await call('POST', '/ai/match', { category: 'Singer', city: 'Pune', budget: 90000, language: 'Hindi' }, who.customer.token)).data;
  assert.ok(full.matches[0].score >= 90, 'a perfect fit scores high even when some fields are empty');
});

test('S10. Demand is counted from real records, and differs by account', async () => {
  const ask = { city: 'Pune', eventType: 'Wedding', date: soon(30) };
  const customer = (await call('POST', '/ai/predict-event', ask, who.customer.token)).data;
  const artist = (await call('POST', '/ai/predict-event', ask, who.artist.token)).data;
  const admin = (await call('POST', '/ai/predict-event', ask, who.admin.token)).data;
  assert.equal(customer.prediction.artistsFree, 1);
  assert.equal(customer.prediction.gigsNear, 1);
  assert.match(artist.prediction.recommendations.join(' '), /1 open gig near this date/);
  assert.match(admin.prediction.recommendations.join(' '), /Invite more/);
  assert.equal((await call('POST', '/ai/predict-event', ask, who.free.token)).status, 403);
});

test('S11. The removed made-up image, map and video checks are gone', async () => {
  for (const [method, path] of [['POST', '/ai/vision/analyze'], ['GET', '/ai/maps/logistics?artistCity=Pune&venueCity=Delhi'], ['POST', '/ai/media/reel-info']]) {
    assert.equal((await call(method, path, method === 'POST' ? { imageUrl: 'x', reelUrl: 'x' } : null, who.admin.token)).status, 404);
  }
});

// ---------- Designs and people's own templates ----------
const PNG = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), crypto.randomBytes(500)]).toString('base64')}`;

test('S12. AI chooses only from the designs on offer, and colours only when they were asked for', async () => {
  const body = { title: 'Fest', occasion: 'College fest', templates: [{ id: 'splash', about: 'Colour splash, for holi, college' }, { id: 'ticket', about: 'Ticket' }], rooms: { headline: 18 } };
  for (const [path, read] of [['/ai/generate-poster', (d) => d.concept], ['/ai/video-reel/generate', (d) => d.reel]]) {
    const r = read((await call('POST', path, body, who.customer.token)).data);
    assert.equal(r.template, 'splash');
    assert.equal(r.useColours, true);
    assert.match(lastPrompt(), /College fest/);
    reply = (model, b) => textAnswer({ ...sample(b.generationConfig.responseSchema), template: 'made-up', makerNamedColours: 'no' });
    const odd = read((await call('POST', path, body, who.customer.token)).data);
    assert.equal(odd.template, '');
    assert.equal(odd.useColours, false);
    reply = working;
  }
  await call('POST', '/ai/generate-poster', body, who.customer.token);
  assert.match(lastPrompt(), /headline: about 18 letters/);
});

test('S13. AI reads where the words go on an uploaded design', async () => {
  const area = { kind: 'headline', box: [100, 200, 300, 800], words: 'Old title', lineHeight: 90, align: 'center', colour: '#112233', font: 'tall' };
  reply = () => textAnswer({ areas: [area, { ...area, box: [400, 100, 450, 900], colour: 'red' }, { ...area, kind: 'leave' }, { ...area, box: [5] }], photo: [500, 100, 900, 900] });
  const { status, data } = await call('POST', '/ai/template/read', { image: PNG }, who.artist.token);
  assert.equal(status, 200, JSON.stringify(data));
  assert.equal(data.slots.length, 2);
  assert.deepEqual(data.slots[0].box.map((n) => Math.round(n * 100)), [20, 10, 60, 20]);
  assert.equal(data.slots[1].kind, 'extra');
  assert.equal(data.slots[1].color, '');
  assert.deepEqual(data.photoBox.map((n) => Math.round(n * 100)), [10, 50, 80, 40]);
  assert.equal(asked.at(-1).body.contents[0].parts[0].inlineData.mimeType, 'image/png');
  for (const image of ['', 'https://example.com/x.png', `data:image/png;base64,${Buffer.from('<svg>').toString('base64')}`]) {
    assert.equal((await call('POST', '/ai/template/read', { image }, who.artist.token)).status, 400);
  }
  assert.equal((await call('POST', '/ai/template/read', { image: PNG }, who.free.token)).status, 403);
  delete process.env.GEMINI_API_KEY;
  assert.equal((await call('POST', '/ai/template/read', { image: PNG }, who.artist.token)).status, 503);
});

test('S14. Saved templates are private, limited, and can be deleted', async () => {
  const look = { layout: 'own', slots: [] };
  const made = await call('POST', '/ai/templates', { name: 'Our parties', look, image: PNG }, who.customer.token);
  assert.equal(made.status, 201, JSON.stringify(made.data));
  const { id } = made.data.template;
  const picture = (token) => fetch(`${baseUrl}/ai/templates/${id}/image`, { headers: { Authorization: `Bearer ${token}` } });
  const own = await picture(who.customer.token);
  assert.equal(own.headers.get('content-type'), 'image/png');
  assert.equal(Buffer.from(await own.arrayBuffer()).toString('base64'), PNG.split(',')[1]);
  for (const other of ['artist', 'admin', 'free']) {
    assert.equal((await picture(who[other].token)).status, 404);
    assert.equal((await call('DELETE', `/ai/templates/${id}`, null, who[other].token)).status, 404);
    assert.equal((await call('GET', '/ai/templates', null, who[other].token)).data.templates.length, 0);
  }
  assert.equal((await call('POST', '/ai/templates', { name: 'x', look }, who.free.token)).status, 403);
  assert.equal((await call('POST', '/ai/templates', { name: '', look }, who.customer.token)).status, 400);
  const big = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(1.6 * 1024 * 1024)]).toString('base64')}`;
  assert.equal((await call('POST', '/ai/templates', { name: 'Big', look, image: big }, who.customer.token)).status, 413);
  process.env.TEMPLATES_MAX_TOTAL_MB = '0.0006';
  assert.equal((await call('POST', '/ai/templates', { name: 'Full', look, image: PNG }, who.customer.token)).status, 507);
  delete process.env.TEMPLATES_MAX_TOTAL_MB;
  for (let i = 1; i < 12; i += 1) assert.equal((await call('POST', '/ai/templates', { name: `T${i}`, look }, who.customer.token)).status, 201);
  assert.equal((await call('POST', '/ai/templates', { name: 'One more', look }, who.customer.token)).status, 409);
  assert.equal((await call('DELETE', `/ai/templates/${id}`, null, who.customer.token)).status, 200);
  assert.equal((await picture(who.customer.token)).status, 404);
  const { removeTemplatesOf } = await import('../routes/studioTemplates.js');
  await removeTemplatesOf(who.customer.id);
  assert.equal((await call('GET', '/ai/templates', null, who.customer.token)).data.templates.length, 0);
});

test('S15. Makers and templates are for Elite members only, and an admin can use everything without limits', async () => {
  const look = { layout: 'low' };
  const gated = [...makers.map(([p]) => [p, { title: 'x' }]), ['/ai/picture', { prompt: 'a warm stage' }], ['/ai/template/read', { image: PNG }], ['/ai/templates', { name: 'x', look }]];
  const others = [];
  for (const role of ['customer', 'artist']) for (const plan of ['free', 'basic', 'pro']) others.push(await account(role, plan));
  for (const { token } of others) {
    for (const [path, body] of gated) assert.equal((await call('POST', path, body, token)).status, 403, path);
  }
  for (const { token } of [who.admin, await account('super_admin')]) {
    for (const [path, body] of gated) if (path !== '/ai/template/read') assert.ok((await call('POST', path, body, token)).status < 300, path);
    assert.equal((await call('POST', '/ai/predict-event', { city: 'Pune', eventType: 'Wedding' }, token)).status, 200);
    for (let i = 0; i < 12; i += 1) {
      const r = await call('POST', '/ai/picture', { prompt: 'a warm stage' }, token);
      assert.equal(r.status, 200);
      assert.equal(r.data.picturesLeft, null);
      assert.equal((await call('POST', '/ai/templates', { name: `T${i}`, look }, token)).status, 201);
    }
  }
});
