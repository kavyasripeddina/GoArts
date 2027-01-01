// GoArts AI - Names held for an identity check before an artist is listed publicly
export const KNOWN_CELEBRITIES = [
  'arijit singh', 'anirudh ravichander', 'anirudh', 'sid sriram', 'devi sri prasad', 'dsp',
  'shreya ghoshal', 'sonu nigam', 'a. r. rahman', 'ar rahman', 'badshah', 'diljit dosanjh',
  'armaan malik', 'sunidhi chauhan', 'neha kakkar', 'jubin nautiyal', 'atif aslam',
  'rahat fateh ali khan', 'kk', 'mohit chauhan', 'lucky ali', 'prateek kuhad', 'darshan raval',
  'shankar mahadevan', 'amit trivedi', 'vishal dadlani', 'shekhar ravjiani', 'poorna dance',
];

// Words an impersonator adds around a one-word stage name, as in "The Anirudh Band - Live".
const STAGE_WORDS = new Set([
  'the', 'dj', 'mc', 'singer', 'band', 'live', 'official', 'real', 'original', 'music', 'musical',
  'concert', 'show', 'shows', 'arena', 'experience', 'rockstar', 'rapper', 'artist', 'team', 'and', 'troupe',
]);

// Joins initials, so "A. R. Rahman", "A R Rahman" and "AR Rahman" all read the same.
const words = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\b(\p{L}) (?=\p{L}\b)/gu, '$1')
    .split(' ');

const CELEBRITY_WORDS = KNOWN_CELEBRITIES.map(words);

/**
 * True when a name claims to be a known celebrity. Matches whole words only: a plain substring
 * check also hid "Vikky" (contains "kk"). One-word names such as "Anirudh" are common first names,
 * so they count only when nothing but stage words surrounds them.
 */
export function isCelebrityName(name) {
  const own = words(name);
  return CELEBRITY_WORDS.some((celeb) =>
    celeb.length === 1
      ? own.includes(celeb[0]) && own.every((w) => w === celeb[0] || STAGE_WORDS.has(w))
      : ` ${own.join(' ')} `.includes(` ${celeb.join(' ')} `)
  );
}
