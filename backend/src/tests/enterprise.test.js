// GoArts AI - Enterprise Platform Modules Integration Test Suite
import bcrypt from 'bcryptjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../server.js';
import { connectMongo, closeMongo, getMongoDb } from '../db/mongo.js';
import { db as store, loadAllFromMongo, saveItem, updateById, newId, now } from '../db/inMemoryDb.js';
import { randomBytes } from 'node:crypto';

// A real one-pixel PNG with a unique tail, because the same ID file cannot be used on two accounts
const idPhoto = () => `data:image/png;base64,${Buffer.concat([
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), randomBytes(8),
]).toString('base64')}`;

let server;
let baseUrl;
let adminToken = '';
let managerToken = '';
let userToken = '';
let orgId = '';
let workflowId = '';
let docId = '';
let shareId = '';
let shareToken = '';
let aiApprovalId = '';
let webhookId = '';
let apiKeyId = '';

async function req(method, path, body = null, token = null, headers = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, data: json, raw: text };
}

// What an admin's approval leaves behind. The approval itself is tested in verification.test.js.
async function approveId(userId) {
  await updateById('users', userId, { aadhaarVerified: true, aadhaarStatus: 'verified' });
  const artist = store.artists.find((a) => a.userId === userId);
  if (artist) await updateById('artists', artist.id, { verified: true, aadhaarVerified: true, verificationStatus: 'verified' });
}

before(async () => {
  process.env.NODE_ENV = 'test';
  const testDb = await connectMongo();
  if (!testDb || testDb.databaseName !== 'goarts_test') {
    throw new Error('Enterprise tests aborted: Not connected to goarts_test database.');
  }

  const db = getMongoDb();
  const cols = await db.listCollections({}, { nameOnly: true }).toArray();
  for (const c of cols) await db.collection(c.name).deleteMany({});
  await loadAllFromMongo();

  await saveItem('users', {
    id: newId(),
    name: 'Enterprise Admin',
    email: 'ent-admin@goartstest.ai',
    password: await bcrypt.hash('GoArts_Ent#2026$', 10),
    role: 'admin',
    isActive: true,
    isVerified: true,
    createdAt: now(),
    updatedAt: now(),
  });

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}/api`;
      resolve();
    });
  });
});

after(async () => {
  if (server) await new Promise((r) => server.close(r));
  const db = getMongoDb();
  if (db && db.databaseName === 'goarts_test') {
    const cols = await db.listCollections({}, { nameOnly: true }).toArray();
    for (const c of cols) await db.collection(c.name).deleteMany({});
  }
  await closeMongo();
});

test('E1. Auth: Register Manager & Customer + Admin Login + RBAC Introspection', async () => {
  const adminRes = await req('POST', '/auth/login', {
    email: 'ent-admin@goartstest.ai',
    password: 'GoArts_Ent#2026$',
  });
  assert.equal(adminRes.status, 200);
  adminToken = adminRes.data.token;

  const mgrRes = await req('POST', '/auth/register', {
    name: 'Event Agency Manager',
    email: `mgr_${Date.now()}@goartstest.ai`,
    password: 'GoArts_Mgr#2026$',
    role: 'manager',
    organizationName: 'Prime Stage Agency',
    organizationType: 'event_agency',
  });
  assert.equal(mgrRes.status, 201);
  assert.ok(mgrRes.data.user.defaultOrgId);
  managerToken = mgrRes.data.token;
  await approveId(mgrRes.data.user.id);

  const custRes = await req('POST', '/auth/register', {
    name: 'Enterprise Client',
    email: `cli_${Date.now()}@goartstest.ai`,
    password: 'GoArts_Cli#2026$',
    role: 'customer',
  });
  assert.equal(custRes.status, 201);
  userToken = custRes.data.token;

  const rbacRes = await req('GET', '/v1/rbac/me', null, managerToken);
  assert.equal(rbacRes.status, 200);
  assert.ok(rbacRes.data.data.permissions.includes('workflows:approve'));
});

test('E2. Workspaces & Sessions: Create Org, Check Usage, List & Revoke Sessions', async () => {
  const orgRes = await req('POST', '/v1/orgs', { name: 'Apex Live Events Agency', plan: 'pro' }, managerToken);
  assert.equal(orgRes.status, 201);
  orgId = orgRes.data.data.organization.id;

  const usageRes = await req('GET', `/v1/orgs/${orgId}/usage`, null, managerToken);
  assert.equal(usageRes.status, 200);
  assert.equal(usageRes.data.data.quotas.aiExecutionsPerMonth, 250);

  const sessRes = await req('GET', '/v1/sessions', null, managerToken);
  assert.equal(sessRes.status, 200);
  assert.ok(sessRes.data.data.sessions.length >= 1);
});

test('E3. Workflow Engine: Create Workflow, Add Task, Transition & Approve', async () => {
  const wfRes = await req(
    'POST',
    '/v1/workflows',
    { title: 'Approve Headline Band Contract', category: 'bookings', requiresApproval: true },
    managerToken,
    { 'X-Workspace-Id': orgId }
  );
  assert.equal(wfRes.status, 201);
  workflowId = wfRes.data.data.workflow.id;

  const taskRes = await req(
    'POST',
    `/v1/workflows/${workflowId}/tasks`,
    { title: 'Verify Stage Sound Rider', priority: 'high' },
    managerToken
  );
  assert.equal(taskRes.status, 201);

  // Customer cannot approve manager workflow
  const forbiddenApprove = await req(
    'PUT',
    `/v1/workflows/${workflowId}/transition`,
    { status: 'approved' },
    userToken
  );
  assert.equal(forbiddenApprove.status, 403);

  const approveRes = await req(
    'PUT',
    `/v1/workflows/${workflowId}/transition`,
    { status: 'approved', note: 'Verified all stage terms' },
    managerToken,
    { 'X-Workspace-Id': orgId }
  );
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.data.workflow.status, 'approved');
});

test('E4. Document Vault (DMS): Upload, Versioning & Secure Download', async () => {
  const up1 = await req(
    'POST',
    '/v1/documents/upload',
    { title: 'Stage Tech Rider', folder: 'Technical Riders', contentText: '32-ch digital mixer + 4 wedge monitors' },
    managerToken,
    { 'X-Workspace-Id': orgId }
  );
  assert.equal(up1.status, 201);
  docId = up1.data.data.document.id;

  const up2 = await req(
    'POST',
    '/v1/documents/upload',
    { documentId: docId, contentText: 'Updated: 48-ch mixer + IEM rack', changeNote: 'Added IEM monitors' },
    managerToken,
    { 'X-Workspace-Id': orgId }
  );
  assert.equal(up2.status, 201);
  assert.equal(up2.data.data.document.currentVersion, 2);

  const detail = await req('GET', `/v1/documents/${docId}`, null, managerToken);
  assert.equal(detail.status, 200);
  assert.equal(detail.data.data.versions.length, 2);

  // Unauthorized customer blocked from downloading manager's private doc
  const deniedDownload = await req('GET', `/v1/documents/${docId}/download`, null, userToken);
  assert.equal(deniedDownload.status, 403);
});

test('E5. Share & Collaboration: Create Expiring Link, Resolve, Comment & Revoke', async () => {
  const shRes = await req(
    'POST',
    '/v1/shares',
    {
      resourceType: 'document',
      resourceId: docId,
      resourceTitle: 'Stage Tech Rider',
      permission: 'viewer',
      createPublicLink: true,
      expiresInHours: 24,
    },
    managerToken
  );
  assert.equal(shRes.status, 201);
  shareId = shRes.data.data.share.id;
  shareToken = shRes.data.data.share.rawToken;
  assert.ok(shareToken);

  const resolveRes = await req('GET', `/v1/shares/link/${shareToken}`);
  assert.equal(resolveRes.status, 200);
  assert.equal(resolveRes.data.data.resource.id, docId);

  const commentRes = await req(
    'POST',
    `/v1/shares/comments/document/${docId}`,
    { body: 'Confirmed sound vendor availability!' },
    managerToken
  );
  assert.equal(commentRes.status, 201);

  const revokeRes = await req('PUT', `/v1/shares/${shareId}/revoke`, {}, managerToken);
  assert.equal(revokeRes.status, 200);

  const afterRevoke = await req('GET', `/v1/shares/link/${shareToken}`);
  assert.equal(afterRevoke.status, 403);
});

test('E6. AI Agent Hub: Execute Agent with HITL Approval & Decide', async () => {
  const execRes = await req(
    'POST',
    '/v1/ai-agents/execute',
    {
      agentId: 'booking-concierge',
      prompt: 'Draft an artist booking offer for Hyderabad Corporate Gala',
      context: { city: 'Hyderabad', budget: 120000 },
      requireHumanApproval: true,
    },
    managerToken,
    { 'X-Workspace-Id': orgId }
  );
  assert.equal(execRes.status, 201);
  assert.equal(execRes.data.data.execution.status, 'awaiting_approval');
  aiApprovalId = execRes.data.data.approval.id;

  const decideRes = await req(
    'PUT',
    `/v1/ai-agents/approvals/${aiApprovalId}/decide`,
    { decision: 'approved', note: 'Approved for dispatch' },
    adminToken
  );
  assert.equal(decideRes.status, 200);
  assert.equal(decideRes.data.data.approval.status, 'approved');
});

test('E7. Integrations, Webhooks, API Keys, Search, Export & System Telemetry', async () => {
  const hookRes = await req(
    'POST',
    '/v1/integrations/webhooks',
    { name: 'CRM Sync Hook', url: 'https://example.com/webhook', events: ['booking.created'] },
    managerToken,
    { 'X-Workspace-Id': orgId }
  );
  assert.equal(hookRes.status, 201);
  webhookId = hookRes.data.data.webhook.id;

  const keyRes = await req(
    'POST',
    '/v1/integrations/api-keys',
    { name: 'ERP Connector Key' },
    managerToken,
    { 'X-Workspace-Id': orgId }
  );
  assert.equal(keyRes.status, 201);
  apiKeyId = keyRes.data.data.apiKey.id;
  assert.ok(keyRes.data.data.apiKey.secretKey.startsWith('ga_live_'));

  const searchRes = await req('GET', '/v1/search?q=Stage', null, managerToken);
  assert.equal(searchRes.status, 200);
  assert.ok(searchRes.data.data.results.documents.length >= 1);

  const exportRes = await req('GET', '/v1/search/export/workflows?format=csv', null, managerToken);
  assert.equal(exportRes.status, 200);
  assert.ok(exportRes.raw.includes('Approve Headline Band Contract'));

  const metricsRes = await req('GET', '/v1/system/metrics', null, adminToken);
  assert.equal(metricsRes.status, 200);
  assert.ok(metricsRes.data.data.totalRequests >= 1);

  const specRes = await req('GET', '/v1/integrations/openapi.json');
  assert.equal(specRes.status, 200);
  assert.equal(specRes.data.openapi, '3.1.0');
});

test('E8. Email OTP Signup, Custom City, Artist Document Security & Admin Delete Fake Account', async () => {
  const otpEmail = `otp_artist_${Date.now()}@goartstest.ai`;
  const sendOtpRes = await req('POST', '/auth/send-otp', { email: otpEmail, name: 'Tirupati Flutist' });
  assert.equal(sendOtpRes.status, 200);
  assert.ok(sendOtpRes.data.devOtp);

  const verifyOtpRes = await req('POST', '/auth/verify-otp', {
    email: otpEmail,
    otp: sendOtpRes.data.devOtp,
  });
  assert.equal(verifyOtpRes.status, 200);
  assert.equal(verifyOtpRes.data.verified, true);

  const regOtpArtist = await req('POST', '/auth/register', {
    name: 'Tirupati Classical Flute',
    email: otpEmail,
    password: 'GoArts_Otp#2026$',
    role: 'artist',
    city: 'Tirupati',
    startingPrice: 18000,
    otpVerificationToken: verifyOtpRes.data.otpVerificationToken,
    requireOtp: true,
  });
  assert.equal(regOtpArtist.status, 201);
  assert.equal(regOtpArtist.data.user.emailVerified, true);
  assert.equal(regOtpArtist.data.user.city, 'Tirupati');
  const otpArtistToken = regOtpArtist.data.token;

  // Reject artist verification without uploaded ID document
  const missingDocRes = await req(
    'POST',
    '/artists/verify-request',
    {
      legalName: 'Tirupati Classical Flute',
      idProofType: 'PAN Card',
      idProofNumber: 'ABCDE1234F',
      achievements: 'Performed 20+ concerts',
    },
    otpArtistToken
  );
  assert.equal(missingDocRes.status, 400);

  // Reject invalid PAN format
  const badPanRes = await req(
    'POST',
    '/artists/verify-request',
    {
      legalName: 'Tirupati Classical Flute',
      idProofType: 'PAN Card',
      idProofNumber: 'INVALID123',
      idProofDoc: idPhoto(),
      achievements: 'Performed 20+ concerts',
    },
    otpArtistToken
  );
  assert.equal(badPanRes.status, 400);

  // Accept valid PAN + uploaded ID scan
  const goodDocRes = await req(
    'POST',
    '/artists/verify-request',
    {
      legalName: 'Tirupati Classical Flute',
      idProofType: 'PAN Card',
      idProofNumber: 'ABCDE1234F',
      idProofDoc: idPhoto(),
      idProofDocName: 'pan_scan.png',
      achievements: 'Performed 20+ concerts',
    },
    otpArtistToken
  );
  assert.equal(goodDocRes.status, 201);
  const fakeArtistId = goodDocRes.data.artist.id;

  // Register a fake customer and have Admin delete both fake customer & fake artist
  const fakeCustRes = await req('POST', '/auth/register', {
    name: 'Fake Bot Account',
    email: `fake_cust_${Date.now()}@goartstest.ai`,
    password: 'GoArts_Bot#2026$',
    role: 'customer',
    city: 'Madurai',
  });
  assert.equal(fakeCustRes.status, 201);
  const fakeCustId = fakeCustRes.data.user.id;

  const delCustRes = await req('DELETE', `/admin/customers/${fakeCustId}`, { reason: 'Fake bot' }, adminToken);
  assert.equal(delCustRes.status, 200);

  const delArtistRes = await req('DELETE', `/admin/artists/${fakeArtistId}`, { reason: 'Fake artist' }, adminToken);
  assert.equal(delArtistRes.status, 200);
});

// Submitting an ID never verifies it, so tests approve it the way an admin does
async function approveKyc(legalName) {
  const queue = await req('GET', '/admin/verifications?status=pending', null, adminToken);
  const record = queue.data.verifications.find((v) => v.legalName === legalName);
  assert.ok(record, `${legalName} must be waiting in the admin queue`);
  const res = await req('PUT', `/admin/verifications/${record.id}`, { status: 'approved' }, adminToken);
  assert.equal(res.status, 200);
}

test('E9. Admin Open Gigs Governance (Pause, Run, Close, Delete)', async () => {
  await req('POST', '/auth/verify-aadhaar', {
    legalName: 'E9 Verified Organizer',
    aadhaarNumber: '444455556666', idProofDoc: idPhoto(),
  }, userToken);
  await approveKyc('E9 Verified Organizer');

  const createEventRes = await req(
    'POST',
    '/events',
    {
      title: 'Corporate Gala Live Band',
      category: 'Band',
      eventDate: '2027-01-20',
      city: 'Hyderabad',
      venue: 'HICC Novotel',
      budget: 150000,
      description: 'Need 5-piece live band',
    },
    userToken
  );
  assert.equal(createEventRes.status, 201);
  const eventId = createEventRes.data.event.id;

  const pauseRes = await req('PUT', `/events/${eventId}/status`, { status: 'paused' }, adminToken);
  assert.equal(pauseRes.status, 200);
  assert.equal(pauseRes.data.event.status, 'paused');

  // Public list hides paused gigs, Admin includeAll=true returns paused gigs
  const publicList = await req('GET', '/events');
  assert.equal(publicList.data.events.some((e) => e.id === eventId), false);
  const adminList = await req('GET', '/events?includeAll=true', null, adminToken);
  assert.equal(adminList.data.events.some((e) => e.id === eventId), true);

  const runRes = await req('PUT', `/events/${eventId}/status`, { status: 'open' }, adminToken);
  assert.equal(runRes.status, 200);
  assert.equal(runRes.data.event.status, 'open');

  const delEventRes = await req('DELETE', `/events/${eventId}`, { reason: 'Test cleanup' }, adminToken);
  assert.equal(delEventRes.status, 200);
});

test('E10. Exact Cross-Module Metrics Consistency (Shows, Ratings, Revenue & AI)', async () => {
  // 1. Register a brand-new artist -> must start at exact 0 shows, 0 completed, 0 reviews, 0 rating
  const regArtist = await req('POST', '/auth/register', {
    name: 'Metrics Check Vocalist',
    email: 'metrics.vocalist@test.com',
    password: 'StrongPassword_123!',
    role: 'artist',
    category: 'Singer',
    city: 'Hyderabad',
    startingPrice: 40000,
  });
  assert.equal(regArtist.status, 201);
  const aToken = regArtist.data.token;

  const myProf = await req('GET', '/artists/my', null, aToken);
  assert.equal(myProf.status, 200);
  const artistId = myProf.data.artist.id;
  assert.equal(myProf.data.artist.totalBookings, 0);
  assert.equal(myProf.data.artist.completedBookings, 0);
  assert.equal(myProf.data.artist.reviewCount, 0);
  assert.equal(myProf.data.artist.rating, 0);

  const zeroAnalytics = await req('GET', `/ai/audience-analytics/${artistId}`, null, adminToken);
  assert.equal(zeroAnalytics.status, 200);
  assert.equal(zeroAnalytics.data.analytics.totalBookings, 0);
  assert.equal(zeroAnalytics.data.analytics.completedShows, 0);
  assert.equal(zeroAnalytics.data.analytics.crowdReactions.enthusiastic, 0);

  const zeroScore = await req('GET', `/ai/talent-score/${artistId}`);
  assert.equal(zeroScore.status, 200);
  assert.equal(zeroScore.data.talentScore, myProf.data.artist.talentScore);
  assert.ok(zeroScore.data.talentScore > 0 && zeroScore.data.talentScore <= 100, 'Provisional Talent Score should normalize across evaluated criteria');

  // Verify the artist's ID before the booking and payment steps (E9 verified the customer)
  await req('POST', '/auth/verify-aadhaar', {
    legalName: 'Metrics Check Vocalist',
    aadhaarNumber: '555566667778', idProofDoc: idPhoto(),
  }, aToken);
  await approveKyc('Metrics Check Vocalist');

  // 2. Book, quote (50,000), pay 50% advance, complete, pay 50% balance, and review (5 stars)
  const bookRes = await req('POST', '/bookings', {
    artistId,
    eventType: 'Concert',
    eventDate: '2027-03-15',
    eventLocation: { city: 'Hyderabad', venue: 'Shilpakala Vedika' },
    budget: 50000,
    audienceSize: 650,
  }, userToken);
  assert.equal(bookRes.status, 201);
  const bId = bookRes.data.booking.id;

  await req('PUT', `/bookings/${bId}/status`, { status: 'quoted', quotedPrice: 50000 }, aToken);
  await req('POST', `/bookings/${bId}/pay`, { milestone: 'advance', paymentMethod: 'UPI' }, userToken);
  await req('POST', `/bookings/${bId}/completion`, { action: 'performed' }, aToken);
  await req('POST', `/bookings/${bId}/completion`, { action: 'confirm' }, userToken);
  await req('POST', `/bookings/${bId}/pay`, { milestone: 'balance', paymentMethod: 'UPI' }, userToken);
  const revRes = await req('POST', `/bookings/${bId}/review`, { rating: 5, comment: 'Flawless show!' }, userToken);
  assert.equal(revRes.status, 201);
  assert.equal(revRes.data.artistRating, 5);
  assert.equal(revRes.data.reviewCount, 1);

  // Duplicate review via /artists/:id/reviews for same booking must be rejected with 409
  const dupRev = await req('POST', `/artists/${artistId}/reviews`, { rating: 4, comment: 'Duplicate check' }, userToken);
  assert.equal(dupRev.status, 409);

  // Verify exact parity across Profile, Leaderboard, AI Talent Score, AI Audience Analytics & Admin
  const afterProf = await req('GET', `/artists/${artistId}`);
  const afterScore = await req('GET', `/ai/talent-score/${artistId}`);
  const afterRatingPost = await req('POST', '/ai/talent-rating', { artistId });
  const afterAnalytics = await req('GET', `/ai/audience-analytics/${artistId}`, null, adminToken);
  const adminOverview = await req('GET', '/admin/overview?period=all', null, adminToken);
  const adminLedger = await req('GET', '/admin/bookings', null, adminToken);

  assert.equal(afterProf.data.artist.totalBookings, 1);
  assert.equal(afterProf.data.artist.completedBookings, 1);
  assert.equal(afterProf.data.artist.rating, 5);
  assert.equal(afterProf.data.artist.reviewCount, 1);
  assert.equal(afterScore.data.talentScore, afterProf.data.artist.talentScore);
  assert.equal(afterRatingPost.data.talentScore, afterProf.data.artist.talentScore);
  assert.equal(afterAnalytics.data.analytics.completedShows, 1);
  assert.equal(afterAnalytics.data.analytics.estimatedAvgAudienceSize, 650);
  assert.equal(afterAnalytics.data.analytics.peakAudienceRecorded, 650);

  // Admin Overview & Booking Ledger financial figures must match identically
  assert.equal(adminOverview.data.grossBookingValue, adminLedger.data.summary.totalGrossVolume);
  assert.equal(adminOverview.data.platformRevenue, adminLedger.data.summary.totalPlatformRevenue);
  assert.equal(adminOverview.data.totalEscrowHeld, adminLedger.data.summary.totalEscrowHeld);
  assert.equal(adminOverview.data.artistEarningsDue, adminLedger.data.summary.artistEarningsDue);
  assert.equal(adminOverview.data.funnel.inquiries, adminOverview.data.totalBookings);
  assert.equal(
    adminOverview.data.monthlyTrends.reduce((s, m) => s + m.bookings, 0) <= adminOverview.data.totalBookings,
    true
  );

  // Clean up test artist so subsequent counts stay clean
  await req('DELETE', `/admin/artists/${artistId}`, { reason: 'Metrics test cleanup' }, adminToken);
});

test('E11. Category Price Bounds & Strict Subscription Entitlements (Basic / Pro / Elite)', async () => {
  // 1. Reject artist registration below Solo Singer min (₹5,000) and above Solo Singer max (₹25,000)
  const tooLowRes = await req('POST', '/auth/register', {
    name: 'Too Cheap Singer',
    email: 'cheap.singer@test.com',
    password: 'StrongPassword_123!',
    role: 'artist',
    category: 'Singer',
    serviceType: 'Solo Singer',
    startingPrice: 4000,
  });
  assert.equal(tooLowRes.status, 400);

  const tooHighRes = await req('POST', '/auth/register', {
    name: 'Too High Singer',
    email: 'high.singer@test.com',
    password: 'StrongPassword_123!',
    role: 'artist',
    category: 'Singer',
    serviceType: 'Solo Singer',
    startingPrice: 40000,
  });
  assert.equal(tooHighRes.status, 400);

  // 2. Valid Solo Singer registration inside ₹5,000 - ₹25,000 passes cleanly
  const validSingerRes = await req('POST', '/auth/register', {
    name: 'Exact Range Singer',
    email: 'exact.singer@test.com',
    password: 'StrongPassword_123!',
    role: 'artist',
    category: 'Singer',
    serviceType: 'Solo Singer',
    city: 'Hyderabad',
    startingPrice: 18000,
  });
  assert.equal(validSingerRes.status, 201);
  const sToken = validSingerRes.data.token;
  await approveId(validSingerRes.data.user.id);

  const sProf = await req('GET', '/artists/my', null, sToken);
  const sArtistId = sProf.data.artist.id;
  assert.equal(sProf.data.artist.startingPrice, 18000);
  assert.equal(sProf.data.artist.subscriptionTier, 'free');

  // 3. Free user is blocked (403) from Elite AI Marketing endpoints
  const freePoster = await req('POST', '/ai/generate-poster', { eventName: 'Test Concert' }, sToken);
  assert.equal(freePoster.status, 403);
  const freeReel = await req('POST', '/ai/video-reel/generate', { artistName: 'Exact Range Singer' }, sToken);
  assert.equal(freeReel.status, 403);
  const freeSocial = await req('POST', '/ai/social-content', { artistName: 'Exact Range Singer' }, sToken);
  assert.equal(freeSocial.status, 403);

  // 4. Request Pro Plan -> remains locked until Admin approves
  const transfersOn = await req('PUT', '/admin/transfer-details', { accountName: 'Test Payee', upiId: 'test.payee@testbank' }, adminToken);
  assert.equal(transfersOn.status, 200);
  const reqPro = await req('POST', '/ai/memberships/request', {
    planId: 'pro',
    paymentMethod: 'UPI',
    transactionRef: 'UPI-PRO-1001',
  }, sToken);
  assert.equal(reqPro.status, 201);
  const proMembershipId = reqPro.data.membership.id;

  const pendingCheck = await req('GET', '/ai/memberships/my', null, sToken);
  assert.equal(pendingCheck.data.currentPlan, 'free');
  assert.equal(pendingCheck.data.isPro, false);

  // Admin approves Pro -> unlocks Pro featured listing & 12% commission, but Elite AI marketing stays 403
  const appPro = await req('PUT', `/admin/memberships/${proMembershipId}/review`, { status: 'active' }, adminToken);
  assert.equal(appPro.status, 200);

  const proCheck = await req('GET', '/ai/memberships/my', null, sToken);
  assert.equal(proCheck.data.currentPlan, 'pro');
  assert.equal(proCheck.data.isPro, true);
  assert.equal(proCheck.data.isElite, false);
  assert.equal(proCheck.data.commissionRate, 0.12);

  const proStillBlockedReel = await req('POST', '/ai/video-reel/generate', { artistName: 'Exact Range Singer' }, sToken);
  assert.equal(proStillBlockedReel.status, 403);

  // 5. Request & approve Elite -> unlocks AI Poster, Video Reel, Social Manager & 10% commission
  const reqElite = await req('POST', '/ai/memberships/request', {
    planId: 'elite',
    paymentMethod: 'UPI',
    transactionRef: 'UPI-ELITE-9999',
  }, sToken);
  assert.equal(reqElite.status, 201);
  const appElite = await req('PUT', `/admin/memberships/${reqElite.data.membership.id}/review`, { status: 'active' }, adminToken);
  assert.equal(appElite.status, 200);

  const eliteCheck = await req('GET', '/ai/memberships/my', null, sToken);
  assert.equal(eliteCheck.data.currentPlan, 'elite');
  assert.equal(eliteCheck.data.isElite, true);
  assert.equal(eliteCheck.data.commissionRate, 0.1);

  const okPoster = await req('POST', '/ai/generate-poster', { eventName: 'Elite Show' }, sToken);
  assert.equal(okPoster.status, 200);
  const okReel = await req('POST', '/ai/video-reel/generate', { artistName: 'Exact Range Singer' }, sToken);
  assert.equal(okReel.status, 200);
  const okSocial = await req('POST', '/ai/social-content', { artistName: 'Exact Range Singer' }, sToken);
  assert.equal(okSocial.status, 200);

  // Cleanup
  await req('DELETE', `/admin/artists/${sArtistId}`, { reason: 'E11 test cleanup' }, adminToken);
});

test('E12. Unique 4-Stream Revenue Engine (Commission, Subscriptions, Brand Ads & Sponsorships)', async () => {
  // 1. Submit Brand Advertising Campaign (Audio Equipment Companies)
  const adRes = await req('POST', '/revenue/ads/request', {
    brandName: 'SoundCraft Pro Audio',
    brandCategory: 'Audio Equipment Companies',
    title: 'Arena Line Array Showcase 2026',
    tagline: 'Precision sound for headline tours',
    targetCity: 'Hyderabad',
    amount: 45000,
    durationDays: 30,
    contactEmail: 'ads@soundcraft.test',
    transactionRef: 'AD-UTR-45000',
  });
  assert.equal(adRes.status, 201);
  const adId = adRes.data.campaign.id;
  assert.equal(adRes.data.campaign.status, 'pending');

  // Pending ad must NOT count toward active advertisingRevenue yet
  const beforeStreams = await req('GET', '/admin/revenue-streams', null, adminToken);
  assert.equal(beforeStreams.status, 200);
  const baseAdRev = beforeStreams.data.summary.advertisingRevenue;

  // Admin approves ad campaign -> advertisingRevenue increases by ₹45,000
  const adApprove = await req('PUT', `/admin/ad-campaigns/${adId}/review`, { status: 'active' }, adminToken);
  assert.equal(adApprove.status, 200);

  // 2. Submit Corporate Festival Sponsorship
  const sponRes = await req('POST', '/revenue/sponsorships/request', {
    sponsorName: 'Horizon Global Corp',
    eventTitle: 'Hyderabad SoundWave Cultural Fest 2026',
    tier: 'Title Sponsor',
    targetCity: 'Hyderabad',
    amount: 500000,
    contactEmail: 'sponsors@horizon.test',
    transactionRef: 'SPON-UTR-500000',
  });
  assert.equal(sponRes.status, 201);
  const sponId = sponRes.data.sponsorship.id;
  assert.equal(sponRes.data.sponsorship.status, 'pending');

  // Admin approves sponsorship -> sponsorshipRevenue increases by ₹5,00,000
  const sponApprove = await req('PUT', `/admin/sponsorships/${sponId}/review`, { status: 'active' }, adminToken);
  assert.equal(sponApprove.status, 200);

  // The public list shows the ad and the sponsor, but no money and no contact details
  const publicStreams = await req('GET', '/revenue/streams');
  assert.equal(publicStreams.status, 200);
  assert.equal(publicStreams.data.summary, undefined);
  assert.ok(publicStreams.data.activeAds.some((a) => a.id === adId));
  assert.ok(publicStreams.data.activeSponsorships.some((sp) => sp.id === sponId));
  assert.doesNotMatch(JSON.stringify([publicStreams.data.activeAds, publicStreams.data.activeSponsorships]), /amount|contactEmail|transactionRef|adminNotes|@/);
  assert.equal((await req('GET', '/admin/revenue-streams')).status, 401);

  // Verify Admin Overview & Revenue Streams math matches exactly
  const afterOverview = await req('GET', '/admin/overview?period=all', null, adminToken);
  const afterStreams = await req('GET', '/admin/revenue-streams', null, adminToken);
  assert.equal(afterOverview.status, 200);
  assert.equal(afterStreams.status, 200);
  assert.equal(afterStreams.data.summary.advertisingRevenue, baseAdRev + 45000);
  assert.ok(afterStreams.data.summary.sponsorshipRevenue >= 500000);
  assert.equal(
    afterStreams.data.summary.totalEcosystemRevenue,
    afterStreams.data.summary.bookingCommissionRevenue +
      afterStreams.data.summary.subscriptionRevenue +
      afterStreams.data.summary.advertisingRevenue +
      afterStreams.data.summary.sponsorshipRevenue
  );
  assert.equal(
    afterOverview.data.revenueStreams.totalEcosystemRevenue,
    afterStreams.data.summary.totalEcosystemRevenue
  );

  // Cleanup test revenue entries
  await req('DELETE', `/admin/ad-campaigns/${adId}`, null, adminToken);
  await req('DELETE', `/admin/sponsorships/${sponId}`, null, adminToken);
});

test('E13. Zero boilerplate fake data on new artist, PII privacy on public artist, & artist self-managed audience analytics', async () => {
  const uniqueTs = Date.now();
  const uniqueEmail = `authentic_${uniqueTs}@test.com`;
  const reg = await req('POST', '/auth/register', {
    name: `Authentic Singer ${uniqueTs}`,
    email: uniqueEmail,
    password: 'Password@123',
    role: 'artist',
    category: 'Singer',
    serviceType: 'Solo Singer',
    city: 'Hyderabad',
    startingPrice: 12000,
  });
  assert.equal(reg.status, 201);
  const artistToken = reg.data.token;

  // 1. Artist's own profile starts genuinely empty without boilerplate bio/packages/achievements
  const myRes = await req('GET', '/artists/my', null, artistToken);
  assert.equal(myRes.status, 200);
  const artistId = myRes.data.artist.id;
  assert.equal(myRes.data.artist.bio, '');
  assert.equal(myRes.data.artist.packages.length, 0);
  assert.equal(myRes.data.artist.verificationRecord?.achievements || '', '');

  // 2. Public artist endpoint must strip confidential PII
  const pubRes = await req('GET', `/artists/${artistId}`);
  assert.equal(pubRes.status, 200);
  assert.equal(pubRes.data.artist.email, undefined);
  assert.equal(pubRes.data.artist.aadhaarData, undefined);
  assert.equal(pubRes.data.artist.adminVerificationNotes, undefined);
  assert.equal(pubRes.data.artist.verificationRecord, undefined);

  // 3. Before artist updates analytics, customer analytics endpoint returns zeros without fake data
  const emptyAnalytics = await req('GET', `/ai/audience-analytics/${artistId}`, null, adminToken);
  assert.equal(emptyAnalytics.status, 200);
  assert.equal(emptyAnalytics.data.analytics.completedShows, 0);
  assert.equal(emptyAnalytics.data.analytics.estimatedAvgAudienceSize, 0);
  assert.equal(emptyAnalytics.data.updatedByArtist, false);

  // 4. Artist self-updates Audience Analytics -> reflected immediately for customers
  const updAnalytics = await req(
    'PUT',
    '/artists/my/audience-analytics',
    {
      popularSongs: ['Kesariya (Acoustic)', 'Vennela Live'],
      avgAudienceSize: 320,
      peakAudienceSize: 600,
      engagementRate: 94,
      repeatClientRate: 40,
      crowdSentimentNote: 'Highly energetic acoustic crowd response.',
      encoreNotes: 'Two-song encore requested at Jubilee Hills Gala.',
      highlights: ['Jubilee Hills Acoustic Evening - 350 guests'],
    },
    artistToken
  );
  assert.equal(updAnalytics.status, 200);

  const populatedAnalytics = await req('GET', `/ai/audience-analytics/${artistId}`, null, adminToken);
  assert.equal(populatedAnalytics.status, 200);
  assert.equal(populatedAnalytics.data.updatedByArtist, true);
  assert.equal(populatedAnalytics.data.analytics.estimatedAvgAudienceSize, 320);
  assert.equal(populatedAnalytics.data.analytics.peakAudienceRecorded, 600);
  assert.equal(populatedAnalytics.data.analytics.engagementRate, 94);
  assert.deepEqual(
    populatedAnalytics.data.analytics.popularSongs.map((s) => s.title),
    ['Kesariya (Acoustic)', 'Vennela Live']
  );

  // Cleanup test artist & associated user
  const delRes = await req('DELETE', `/admin/artists/${artistId}`, { reason: 'E13 test cleanup' }, adminToken);
  assert.equal(delRes.status, 200);
});

test('E14. Role-Separated AI Workflows, Customer vs Artist Subscription Plans, & Admin AI Activity Governance', async () => {
  // 1. Subscription catalogs differ meaningfully between Customer Organizers & Artists
  const custPlansRes = await req('GET', '/ai/subscription-plans?role=customer');
  const artPlansRes = await req('GET', '/ai/subscription-plans?role=artist');
  assert.equal(custPlansRes.status, 200);
  assert.equal(artPlansRes.status, 200);
  assert.equal(custPlansRes.data.roleScope, 'customer');
  assert.equal(artPlansRes.data.roleScope, 'artist');
  assert.ok(custPlansRes.data.plans.some((p) => p.name.includes('Organizer') || p.name.includes('Concierge')));
  assert.ok(artPlansRes.data.plans.some((p) => p.name.includes('Artist')));

  // 2. Customer registers, applies for Elite Concierge -> Admin filters & approves separately from Artists
  const ts = Date.now();
  const cReg = await req('POST', '/auth/register', {
    name: `Organizer Role Test ${ts}`,
    email: `org_${ts}@test.com`,
    password: 'StrongPassword_123!',
    role: 'customer',
    city: 'Hyderabad',
  });
  assert.equal(cReg.status, 201);
  const cToken = cReg.data.token;
  await approveId(cReg.data.user.id);
  const cUserId = cReg.data.user.id;

  await req('PUT', '/admin/transfer-details', { accountName: 'Test Payee', upiId: 'test.payee@testbank' }, adminToken);
  const reqCustElite = await req('POST', '/ai/memberships/request', {
    planId: 'elite',
    paymentMethod: 'UPI',
    transactionRef: `ORG-UTR-${ts}`,
  }, cToken);
  assert.equal(reqCustElite.status, 201);
  assert.equal(reqCustElite.data.membership.roleScope, 'customer');
  assert.equal(reqCustElite.data.membership.scopedPlanName, 'Elite Concierge');

  const adminCustList = await req('GET', '/admin/memberships?role=customer', null, adminToken);
  assert.equal(adminCustList.status, 200);
  assert.ok(adminCustList.data.memberships.some((m) => m.id === reqCustElite.data.membership.id));

  const approveCust = await req('PUT', `/admin/memberships/${reqCustElite.data.membership.id}/review`, { status: 'active' }, adminToken);
  assert.equal(approveCust.status, 200);

  // 3. AI tools tailor outputs to Customer Organizer vs Artist Performer
  const custPoster = await req('POST', '/ai/generate-poster', { eventName: 'Corporate Gala Invite', genre: 'Live' }, cToken);
  assert.equal(custPoster.status, 200);
  assert.equal(custPoster.data.concept.roleMode, 'customer');

  const custReel = await req('POST', '/ai/video-reel/generate', { artistName: 'Ensemble', eventTitle: 'Gala Night' }, cToken);
  assert.equal(custReel.status, 200);
  assert.equal(custReel.data.reel.roleMode, 'customer');

  const custPredict = await req('POST', '/ai/predict-event', { city: 'Hyderabad', eventType: 'Wedding' }, cToken);
  assert.equal(custPredict.status, 200);
  assert.equal(custPredict.data.roleMode, 'customer');

  // 4. All AI runs appear in Admin AI Governance Feed
  const govFeed = await req('GET', '/admin/ai-activity?role=customer', null, adminToken);
  assert.equal(govFeed.status, 200);
  assert.ok(govFeed.data.executions.length >= 3);
  assert.ok(govFeed.data.executions.some((ex) => ex.userId === cUserId && ex.module === 'poster'));

  // Cleanup test customer
  await req('DELETE', `/admin/customers/${cUserId}`, { reason: 'E14 test cleanup' }, adminToken);
});

test('E15. Customer KYC Queue Visibility in Admin, Duplicate Aadhaar Blocks, & Verified Booking/Payment Gates', async () => {
  const ts = Date.now();
  const sharedAadhaar = `91918282${String(ts).slice(-4)}`;

  // 1. Register Customer A & Artist A (same person) + Customer B & Artist B
  const custAReg = await req('POST', '/auth/register', {
    name: `KYC Customer A ${ts}`,
    email: `kyc_ca_${ts}@test.com`,
    password: 'StrongPassword_123!',
    role: 'customer',
    city: 'Hyderabad',
  });
  assert.equal(custAReg.status, 201);
  const custAToken = custAReg.data.token;
  const custAId = custAReg.data.user.id;

  const custBReg = await req('POST', '/auth/register', {
    name: `KYC Customer B ${ts}`,
    email: `kyc_cb_${ts}@test.com`,
    password: 'StrongPassword_123!',
    role: 'customer',
    city: 'Hyderabad',
  });
  assert.equal(custBReg.status, 201);
  const custBToken = custBReg.data.token;
  const custBId = custBReg.data.user.id;

  const artAReg = await req('POST', '/auth/register', {
    name: `KYC Artist A ${ts}`,
    email: `kyc_aa_${ts}@test.com`,
    password: 'StrongPassword_123!',
    role: 'artist',
    category: 'Singer',
    serviceType: 'Solo Singer',
    city: 'Hyderabad',
    startingPrice: 15000,
  });
  assert.equal(artAReg.status, 201);
  const artAToken = artAReg.data.token;
  const artAProf = await req('GET', '/artists/my', null, artAToken);
  const artAId = artAProf.data.artist.id;

  // 2. Customer A submits Aadhaar for Admin review (submitForAdminReview: true -> status: under_review)
  const submitCustKyc = await req('POST', '/auth/verify-aadhaar', {
    legalName: `KYC Customer A ${ts}`,
    aadhaarNumber: sharedAadhaar, idProofDoc: idPhoto(),
    submitForAdminReview: true,
  }, custAToken);
  assert.equal(submitCustKyc.status, 200);
  assert.equal(submitCustKyc.data.status, 'under_review');
  assert.equal(submitCustKyc.data.user.aadhaarVerified, false);

  // 3. Must immediately appear in Admin Customer KYC queue (both all & pending filters)
  const adminCustQueue = await req('GET', '/admin/verifications?track=customers&status=pending', null, adminToken);
  assert.equal(adminCustQueue.status, 200);
  const custVerif = adminCustQueue.data.verifications.find((v) => v.userId === custAId);
  assert.ok(custVerif, 'Customer KYC submission must appear in Admin Customer KYC Pending queue');

  // 4. Duplicate Aadhaar across 2 customers must be blocked (409)
  const dupCustKyc = await req('POST', '/auth/verify-aadhaar', {
    legalName: `KYC Customer B ${ts}`,
    aadhaarNumber: sharedAadhaar, idProofDoc: idPhoto(),
    submitForAdminReview: true,
  }, custBToken);
  assert.equal(dupCustKyc.status, 409);

  // 5. Unverified customer cannot book artists (403)
  const blockedBook1 = await req('POST', '/bookings', {
    artistId: artAId,
    eventType: 'Wedding',
    eventDate: '2027-06-15',
    budget: 20000,
  }, custAToken);
  assert.equal(blockedBook1.status, 403);

  // 6. Admin approves Customer A's KYC -> Customer A is now verified
  const approveCustA = await req('PUT', `/admin/verifications/${custVerif.id}`, { status: 'approved' }, adminToken);
  assert.equal(approveCustA.status, 200);

  // 7. Artist A is still unverified -> Customer A still cannot book Artist A (403)
  const blockedBook2 = await req('POST', '/bookings', {
    artistId: artAId,
    eventType: 'Wedding',
    eventDate: '2027-06-15',
    budget: 20000,
  }, custAToken);
  assert.equal(blockedBook2.status, 403);

  // 8. Same person verifies 1 Artist account using the SAME Aadhaar -> succeeds & Admin approves
  const submitArtKyc = await req('POST', '/auth/verify-aadhaar', {
    legalName: `KYC Artist A ${ts}`,
    aadhaarNumber: sharedAadhaar, idProofDoc: idPhoto(),
    submitForAdminReview: true,
  }, artAToken);
  assert.equal(submitArtKyc.status, 200);

  const adminArtQueue = await req('GET', '/admin/verifications?track=artists&status=pending', null, adminToken);
  const artVerif = adminArtQueue.data.verifications.find((v) => v.artistId === artAId);
  assert.ok(artVerif);
  await req('PUT', `/admin/verifications/${artVerif.id}`, { status: 'approved', artistTier: 'emerging' }, adminToken);

  // 9. Now both Customer A & Artist A are verified -> booking succeeds!
  const okBook = await req('POST', '/bookings', {
    artistId: artAId,
    eventType: 'Wedding',
    eventDate: '2027-06-15',
    budget: 20000,
  }, custAToken);
  assert.equal(okBook.status, 201);

  // Cleanup test accounts
  await req('DELETE', `/admin/customers/${custAId}`, { reason: 'E15 cleanup' }, adminToken);
  await req('DELETE', `/admin/customers/${custBId}`, { reason: 'E15 cleanup' }, adminToken);
  await req('DELETE', `/admin/artists/${artAId}`, { reason: 'E15 cleanup' }, adminToken);
});

test('E16. Workspace roles never grant platform-wide permissions', async () => {
  const reg = await req('POST', '/auth/register', {
    name: 'Workspace Owner',
    email: `ws_owner_${Date.now()}@goartstest.ai`,
    password: 'GoArts_Own#2026$',
    role: 'customer',
  });
  assert.equal(reg.status, 201);
  const token = reg.data.token;
  const ownOrgId = reg.data.user.defaultOrgId;

  const members = await req('GET', `/v1/orgs/${ownOrgId}/members`, null, token);
  const memberId = members.data.data.members[0].id;
  const memberPath = `/v1/orgs/${ownOrgId}/members/${memberId}`;

  for (const role of ['super_admin', 'admin', 'not_a_role']) {
    const res = await req('PUT', memberPath, { role }, token);
    assert.equal(res.status, 400, `Owner must not be able to assign ${role}`);
  }
  const toManager = await req('PUT', memberPath, { role: 'manager' }, token);
  assert.equal(toManager.status, 200, 'Ordinary workspace roles must still work');

  const assertNoPlatformAccess = async (label) => {
    const rbac = await req('GET', '/v1/rbac/me', null, token);
    for (const p of ['system:settings', 'system:monitor', 'kyc:review', 'memberships:review']) {
      assert.equal(rbac.data.data.permissions.includes(p), false, `${label} must not hold ${p}`);
    }
    const write = await req('PUT', '/v1/system/settings', { platformName: 'Hijacked' }, token);
    assert.equal(write.status, 403, `${label} must not change platform settings`);
    assert.equal((await req('GET', '/v1/system/logs', null, token)).status, 403);
  };
  await assertNoPlatformAccess('Workspace manager');

  // A platform admin may assign the workspace admin role, but it stays inside the workspace
  const byAdmin = await req('PUT', memberPath, { role: 'admin' }, adminToken);
  assert.equal(byAdmin.status, 200);
  await assertNoPlatformAccess('Workspace admin');

  // A role saved before this rule existed must not work either
  await updateById('members', memberId, { role: 'super_admin' });
  await assertNoPlatformAccess('Previously escalated member');

  const adminWrite = await req('PUT', '/v1/system/settings', { platformName: 'GoArts AI' }, adminToken);
  assert.equal(adminWrite.status, 200, 'Platform admins keep access');
});
