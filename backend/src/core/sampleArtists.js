// GoArts AI - Hides the sample profiles that use real celebrities' names
// These performers never joined GoArts, so customers must not see them as bookable.
import { db, now, updateById } from '../db/inMemoryDb.js';

const CELEBRITY_SAMPLES = new Set([
  'The Anirudh Band - Rockstar Live Experience',
  'Sid Sriram - Soul & Carnatic Live',
  'DSP Live Arena Band - Rockstar Devi Sri Prasad',
]);

/** Runs at startup. Each profile is hidden once, so an admin who shows it again is not overruled. Nothing is deleted. */
export async function hideCelebritySamples() {
  const samples = db.artists.filter((a) => CELEBRITY_SAMPLES.has(a.displayName) && !a.sampleHiddenAt);
  for (const artist of samples) {
    await updateById('artists', artist.id, { status: 'suspended', sampleHiddenAt: now(), updatedAt: now() });
  }
  return samples.length;
}
