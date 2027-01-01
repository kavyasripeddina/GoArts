// GoArts AI - Recognises demo and automated-test accounts, so they never count as real users
import { db } from '../db/inMemoryDb.js';

// Artists created by seed/seedData.js that do not use an example.com address.
const SEEDED_EMAILS = new Set([
  'anirudh.band@goarts.ai',
  'poorna.dance@goarts.ai',
  'sidsriram.live@goarts.ai',
  'dsp.live@goarts.ai',
]);

// example.* and .test are reserved and can never belong to a real person.
// The other two are the addresses used by the automated tests.
const TEST_DOMAIN = /@(example\.(com|org|net)|goartstest\.ai|test\.com|[^@]+\.test)$/;

export function isDemoUser(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  return SEEDED_EMAILS.has(email) || TEST_DOMAIN.test(email);
}

/** Ids of demo users and artists, read once per request. */
export function getDemoIds() {
  const users = new Set(db.users.filter(isDemoUser).map((u) => u.id));
  const artists = new Set(db.artists.filter((a) => users.has(a.userId)).map((a) => a.id));
  return { users, artists };
}
