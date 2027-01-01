// GoArts AI - Posters, reels and notes people publish on GoArts. Anyone can see them without signing in.
import express from 'express';
import { db, deleteById, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../core/response.js';
import { aiRole, clip, clipText, requireElite } from '../core/aiUse.js';
import { artistOf, optionalUser } from '../core/gigs.js';
import { notify, notifyAdmins } from '../core/notify.js';
import { readPicture } from '../core/pictures.js';
import { deleteVaultFile, openVaultFile, saveVaultFile } from '../core/vaultStorage.js';
import { isArtistIdVerified } from '../core/verification.js';

const router = express.Router();
const MB = 1024 * 1024;
const MAX_PICTURE = 0.8 * MB;
const MAX_VIDEO = 6 * MB;
const EACH = { posts: 6, reels: 2 }; // for one member; admins have no limit of their own
// All posts share the database with bookings and payments, so they may only use a small part of it
const maxTotal = () => (Number(process.env.POSTS_MAX_TOTAL_MB) || 100) * MB;
// Where the button under an admin's post may lead
const ACTIONS = { join: '/register', artists: '/artists', gigs: '/events', plans: '/premium' };

const isAdmin = (user) => Boolean(user) && aiRole(user) === 'admin';
const pictureKey = (id) => `post-${id}-picture`;
const videoKey = (id) => `post-${id}-video`;
const mine = (user) => db.posts.filter((p) => p.userId === user.id);
const newest = (list) => [...list].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
const artistFor = (post) => (post.role === 'artist' ? db.artists.find((a) => a.userId === post.userId && a.status === 'approved') : null);
/** A post is public until its maker deletes it, an admin hides it, or the account is switched off. */
const isPublic = (post) => {
  if (post.hidden) return false;
  const user = db.users.find((u) => u.id === post.userId);
  return Boolean(user) && user.isActive !== false && (post.role !== 'artist' || Boolean(artistFor(post)));
};

/** Only what visitors may know: a name, never an email or phone number. */
const view = (post) => {
  const artist = artistFor(post);
  return {
    id: post.id, kind: post.kind, title: post.title, text: post.text, action: post.action || '', shape: post.shape,
    hasPicture: Boolean(post.pictureSize), videoType: post.videoType || '', createdAt: post.createdAt, role: post.role,
    by: post.role === 'admin' ? 'GoArts' : artist?.displayName || db.users.find((u) => u.id === post.userId)?.name || 'GoArts member',
    artistId: artist?.id || '',
  };
};
const ownView = (post) => ({ ...view(post), hidden: Boolean(post.hidden), isPublic: isPublic(post) });

/** Publishing needs an approved ID, so a real person stands behind every post. */
function needsId(req, res, next) {
  const verified = req.user.role === 'artist' ? isArtistIdVerified(artistOf(req.user)) : req.user.aadhaarVerified;
  if (isAdmin(req.user) || verified) return next();
  return res.status(403).json({ error: 'Please verify your ID before you publish. You can do this from your dashboard.', code: 'ID_VERIFICATION_REQUIRED' });
}

/** Checks the first bytes, so nothing else can be stored as a video. */
function readVideo(value) {
  const [, type, data] = /^data:(video\/(?:mp4|webm))(?:;[^,]*)?;base64,([A-Za-z0-9+/=]+)$/.exec(String(value || '')) || [];
  if (!data) return null;
  const bytes = Buffer.from(data, 'base64');
  const real = type === 'video/mp4' ? bytes.subarray(4, 8).toString() === 'ftyp' : bytes.readUInt32BE(0) === 0x1a45dfa3;
  return real ? { type, bytes } : null;
}

// GET /api/posts?from=goarts|members&artist=<artist id>&page=1 - Public
router.get('/', (req, res) => {
  const { from, artist } = req.query;
  const limit = Math.min(24, Math.max(1, Math.round(Number(req.query.limit)) || 12));
  const page = Math.max(1, Math.round(Number(req.query.page)) || 1);
  const list = newest(db.posts.filter((p) => isPublic(p)
    && (!from || (from === 'goarts') === (p.role === 'admin'))
    && (!artist || artistFor(p)?.id === artist)));
  res.json({ posts: list.slice((page - 1) * limit, page * limit).map(view), total: list.length, page, pages: Math.ceil(list.length / limit) });
});

// GET /api/posts/mine - The person's own, hidden ones too
router.get('/mine', authenticate, (req, res) => {
  res.json({ posts: newest(mine(req.user)).map(ownView), limits: isAdmin(req.user) ? null : EACH });
});

// GET /api/posts/all - Everything, for admins
router.get('/all', authenticate, (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: 'Only an admin can see this.' });
  const used = db.posts.reduce((sum, p) => sum + (p.pictureSize || 0) + (p.videoSize || 0), 0);
  return res.json({ posts: newest(db.posts).map(ownView), usedMb: Math.round((used / MB) * 10) / 10, maxMb: maxTotal() / MB });
});

router.get('/:id', (req, res) => {
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post || !isPublic(post)) return res.status(404).json({ error: 'This post is not here any more.' });
  return res.json({ post: view(post) });
});

let publishing = Promise.resolve(); // one at a time, so two uploads cannot both take the last space
// POST /api/posts - { kind, title, text, picture, video, shape, action, agreed }
router.post('/', authenticate, needsId, requireElite('Publishing on GoArts'), asyncHandler(async (req, res) => {
  const b = req.body;
  const admin = isAdmin(req.user);
  const kind = ['poster', 'reel', ...(admin ? ['note'] : [])].includes(b.kind) ? b.kind : '';
  if (!kind) return res.status(400).json({ error: 'Choose a poster or a reel to publish.' });
  if (b.agreed !== true) return res.status(400).json({ error: 'Please confirm that anyone may see this.' });
  const title = clip(b.title, 90);
  const text = clipText(b.text, 1200);
  if (!title) return res.status(400).json({ error: 'Please give it a title.' });
  const picture = b.picture ? readPicture(b.picture) : null;
  const video = kind === 'reel' ? readVideo(b.video) : null;
  if ((kind !== 'note' || b.picture) && !picture) return res.status(400).json({ error: 'The picture could not be read. Please try again.' });
  if (kind === 'note' && !text) return res.status(400).json({ error: 'Please write a few words.' });
  if (kind === 'reel' && !video) return res.status(400).json({ error: 'The video could not be read. Please try again.' });
  if (picture?.bytes.length > MAX_PICTURE || video?.bytes.length > MAX_VIDEO) return res.status(413).json({ error: 'This is too large to publish. Please make the reel shorter.' });
  if (!admin && req.user.role === 'artist' && artistOf(req.user)?.status !== 'approved') return res.status(403).json({ error: 'You can publish once your artist profile is live on GoArts.' });

  const size = (picture?.bytes.length || 0) + (video?.bytes.length || 0);
  const job = publishing.then(async () => {
    const own = mine(req.user);
    if (!admin && own.length >= EACH.posts) return { status: 409, error: `You can keep ${EACH.posts} posts on GoArts. Please delete one first.` };
    if (!admin && kind === 'reel' && own.filter((p) => p.kind === 'reel').length >= EACH.reels) return { status: 409, error: `You can keep ${EACH.reels} reels on GoArts. Please delete one first.` };
    const used = db.posts.reduce((sum, p) => sum + (p.pictureSize || 0) + (p.videoSize || 0), 0);
    if (used + size > maxTotal()) return { status: 507, error: 'GoArts has no room for more posts now. You can still download yours and share it.' };
    const shape = Number(b.shape);
    const post = {
      id: newId(), userId: req.user.id, role: aiRole(req.user), kind, title, text,
      action: admin && ACTIONS[b.action] ? b.action : '', shape: shape > 0.3 && shape < 3 ? Math.round(shape * 1000) / 1000 : 0.8,
      pictureType: picture?.type || '', pictureSize: picture?.bytes.length || 0, videoType: video?.type || '', videoSize: video?.bytes.length || 0,
      hidden: false, createdAt: now(),
    };
    try {
      if (picture) await saveVaultFile(pictureKey(post.id), picture.bytes);
      if (video) await saveVaultFile(videoKey(post.id), video.bytes);
      await saveItem('posts', post);
    } catch (err) {
      await Promise.allSettled([deleteVaultFile(pictureKey(post.id)), deleteVaultFile(videoKey(post.id))]);
      if (err.code === 'VAULT_FULL') return { status: 507, error: 'GoArts has no room for more posts now. You can still download yours and share it.' };
      throw err;
    }
    return { post };
  });
  publishing = job.catch(() => {});
  const done = await job;
  if (done.error) return res.status(done.status).json({ error: done.error });
  if (!admin) await notifyAdmins('new_post', `${view(done.post).by} published a ${kind}: ${title}. You can hide it under Posts.`, { link: '/admin?tab=posts' });
  return res.status(201).json({ post: ownView(done.post) });
}));

/** `bytes=0-99`, `bytes=100-` or `bytes=-50`. Phones ask for videos in parts. */
function readRange(header, length) {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header || '') || [];
  if (from === undefined || (!from && !to)) return null;
  const start = from ? Number(from) : Math.max(0, length - Number(to));
  const end = from && to ? Math.min(Number(to), length - 1) : length - 1;
  return start <= end && start < length ? { start, end } : { bad: true };
}

const media = (which) => asyncHandler(async (req, res) => {
  const post = db.posts.find((p) => p.id === req.params.id);
  const type = post?.[`${which}Type`];
  const size = post?.[`${which}Size`];
  const viewer = post && !isPublic(post) ? optionalUser(req) : null;
  if (!type || (!isPublic(post) && !isAdmin(viewer) && viewer?.id !== post.userId)) return res.status(404).json({ error: 'This post is not here any more.' });
  // Asked again each time, so a hidden or deleted post disappears at once; the file itself is not sent twice
  const tag = `"${post.id}-${which}"`;
  res.set({ 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': isPublic(post) ? 'public, no-cache' : 'private, no-store', ETag: tag, 'Accept-Ranges': 'bytes' });
  if (!req.headers.range && req.headers['if-none-match'] === tag) return res.status(304).end();
  const range = readRange(req.headers.range, size);
  if (range?.bad) return res.status(416).set('Content-Range', `bytes */${size}`).end();
  const file = await openVaultFile((which === 'video' ? videoKey : pictureKey)(post.id), () => range);
  if (!file) return res.status(404).json({ error: 'This post is not here any more.' });
  if (range) res.status(206).set({ 'Content-Range': `bytes ${range.start}-${range.end}/${size}`, 'Content-Length': range.end - range.start + 1 });
  else res.set('Content-Length', size);
  file.stream.on('error', () => res.destroy());
  res.on('close', () => file.stream.destroy());
  return file.stream.pipe(res);
});
router.get('/:id/picture', media('picture'));
router.get('/:id/video', media('video'));

// PATCH /api/posts/:id - An admin hides a post, or shows it again
router.patch('/:id', authenticate, asyncHandler(async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: 'Only an admin can hide a post.' });
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'This post is not here any more.' });
  const hidden = req.body.hidden === true;
  const changed = hidden !== Boolean(post.hidden);
  const updated = await updateById('posts', post.id, { hidden });
  if (changed && post.userId !== req.user.id) {
    await notify(post.userId, 'post_visibility', hidden ? `GoArts has hidden your post "${post.title}". Ask us under Help if you have a question.` : `Your post "${post.title}" can be seen again.`, { link: `${post.role === 'artist' ? '/artist/dashboard' : '/dashboard'}?tab=posts` });
  }
  return res.json({ post: ownView(updated || post) });
}));

async function remove(post) {
  await deleteById('posts', post.id); // gone from the pages first, even if a file takes longer
  if (post.pictureSize) await deleteVaultFile(pictureKey(post.id));
  if (post.videoSize) await deleteVaultFile(videoKey(post.id));
}
// DELETE /api/posts/:id - The maker, or an admin
router.delete('/:id', authenticate, asyncHandler(async (req, res) => {
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post || (post.userId !== req.user.id && !isAdmin(req.user))) return res.status(404).json({ error: 'This post is not here any more.' });
  await remove(post);
  return res.json({ message: 'Post deleted.' });
}));

/** When an account is deleted, its posts go too. */
export async function removePostsOf(userId) {
  for (const post of db.posts.filter((p) => p.userId === userId)) await remove(post);
}

export default router;
