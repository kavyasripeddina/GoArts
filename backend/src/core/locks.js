// GoArts AI - Per-key async locks (one API instance)
// Keeps two requests from changing the same booking or membership at the same time.
const tails = new Map();

export async function acquire(key) {
  const previous = tails.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  tails.set(key, current);
  await previous;
  return () => {
    if (tails.get(key) === current) tails.delete(key);
    release();
  };
}

export async function withLock(key, fn) {
  const release = await acquire(key);
  try {
    return await fn();
  } finally {
    release();
  }
}

// Express middleware: holds the lock until the response has ended.
const lockRoute = (keyOf) => async (req, res, next) => {
  const release = await acquire(keyOf(req));
  if (res.destroyed) return release();
  res.once('close', release);
  next();
};

export const lockBooking = lockRoute((req) => `booking:${req.params.id}`);
export const lockGig = lockRoute((req) => `gig:${req.params.id}`);
export const lockMembership = lockRoute((req) => `membership:${req.user.id}`);
