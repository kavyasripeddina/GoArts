// GoArts AI - The words and pictures behind the poster, reel and social post makers
// The browser draws the poster and the video from the person's own photos, clips and settings.
import express from 'express';
import { db } from '../db/inMemoryDb.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../core/response.js';
import { artistOf, isPastDate, optionalUser } from '../core/gigs.js';
import { PICTURES_A_DAY, aiLimiter, aiRole, clip, clipText, picturesLeft, recordAi, requireElite } from '../core/aiUse.js';
import { LAYOUTS, PALETTES, PURPOSES, ROLE_BRIEF, TUNES, purposeFor } from '../core/studioBriefs.js';
import { S, aiNotice, askAI, drawPicture, isAIConfigured } from '../services/geminiService.js';

const router = express.Router();
const HEX = /^#[0-9a-f]{6}$/i;
const inWords = (date) => (/^\d{4}-\d{2}-\d{2}$/.test(date || '')
  ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : date || '');

/** Reads the form every maker shares. Older field names still work. */
export function readRequest(req) {
  const b = req.body || {};
  const role = aiRole(req.user);
  const details = {
    title: clip(b.title || b.eventName || b.eventTitle, 120),
    who: clip(b.who || b.artistName, 120),
    date: clip(inWords(b.date || b.eventDate), 60),
    time: clip(b.time, 40),
    venue: clip(b.venue, 160),
    contact: clip(b.contact, 120),
  };
  return {
    role,
    details,
    purpose: purposeFor(role, b.purpose),
    notes: clipText(b.notes, 1200),
    tone: clip(b.tone, 60) || 'warm and clear',
    language: clip(b.language, 40) || 'English',
    occasion: clip(b.occasion, 60),
    // Designs the maker can offer this person now, already without the ones used lately
    templates: (Array.isArray(b.templates) ? b.templates : []).slice(0, 12).map((t) => ({ id: clip(t?.id, 40), about: clip(t?.about, 160) })).filter((t) => t.id),
    // How many letters fit on each line of the person's own template
    rooms: Object.entries(b.rooms && typeof b.rooms === 'object' ? b.rooms : {}).slice(0, 8).map(([line, room]) => `${clip(line, 20)}: about ${Math.min(300, Math.max(4, Math.round(Number(room)) || 30))} letters`),
  };
}

// The contact line stays on the person's device: the AI only needs to know that there is one.
export const describe = ({ details, purpose, notes, tone, language, occasion }) => `Purpose: ${purpose.brief}.${occasion ? `\nOccasion: ${occasion}` : ''}
Details (an empty value means it was not given):
${JSON.stringify({ ...details, contact: details.contact ? 'given, shown separately' : '' }, null, 1)}
What the maker wants: ${notes || 'not given'}
Tone: ${tone}
Language: ${language}. Write in that language's own script, except for names.`;

export const SYSTEM = (role) => `You write short, natural words for posters, videos and social posts in India.
${ROLE_BRIEF[role]}
Use only facts from the details and what the maker wants. If something was not given, leave it out. No placeholders, no emojis unless asked, no exclamation marks in every line, and no worn-out phrases such as "unforgettable night" or "like never before". Follow what the maker wants first.`;

const paletteSchema = S.object({
  background: S.text('Hex colour such as #16132B'),
  text: S.text('Hex colour that is easy to read on the background'),
  accent: S.text('Hex colour'),
});
const luminance = (hex) => [1, 3, 5]
  .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const readable = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05) >= 4.5;
};
const usablePalette = (p, role) => (p && [p.background, p.text, p.accent].every((c) => HEX.test(c)) && readable(p.background, p.text)
  ? { background: p.background, text: p.text, accent: p.accent }
  : Object.fromEntries(['background', 'text', 'accent'].map((k, i) => [k, PALETTES[role][0][i]])));

/** Lets AI choose one of the designs on offer, and colours only when the maker asked for some. */
export const designFields = (ask) => (ask.templates.length ? { template: S.oneOf(ask.templates.map((t) => t.id)), makerNamedColours: S.oneOf(['yes', 'no']) } : {});
export const designRules = (ask) => (ask.templates.length ? `
template: the design that suits the occasion, the words and the mood best. Designs:
${ask.templates.map((t) => `${t.id}: ${t.about}`).join('\n')}
makerNamedColours: yes only if the maker named colours or a colour mood. Then put those colours in palette.` : '');
export const chosenDesign = (ask, d, ok) => ({
  template: ok && ask.templates.some((t) => t.id === d.template) ? d.template : '',
  useColours: ok && (!ask.templates.length || d.makerNamedColours === 'yes'),
});

export const written = (result) => (result.ok ? { aiWritten: true } : { aiWritten: false, notice: `${aiNotice(result.reason)} These are starter words you can change.` });

// GET /api/ai/studio - What this account can make, and its own bookings or artists to start from
router.get('/studio', (req, res) => {
  const user = optionalUser(req);
  const role = aiRole(user);
  const named = (id) => db.artists.find((a) => a.id === id)?.displayName || '';
  const upcoming = (list) => list
    .filter((b) => ['quoted', 'confirmed', 'completed'].includes(b.status))
    .sort((a, b) => isPastDate(a.eventDate) - isPastDate(b.eventDate) || String(a.eventDate).localeCompare(String(b.eventDate)))
    .slice(0, 20);
  const place = (b) => [b.eventLocation?.venue || b.venue, b.eventLocation?.city || b.city].filter(Boolean).join(', ');
  const fromBooking = (b) => ({
    id: b.id,
    label: [b.eventType, role === 'customer' && named(b.artistId), inWords(b.eventDate)].filter(Boolean).join(', '),
    details: { title: b.eventType || '', who: named(b.artistId), date: b.eventDate || '', venue: place(b) },
  });

  let startFrom = [];
  if (user && role === 'customer') startFrom = upcoming(db.bookings.filter((b) => b.customerId === user.id)).map(fromBooking);
  if (user && role === 'artist') {
    const artist = artistOf(user);
    if (artist) {
      startFrom = [
        { id: 'me', label: 'My profile', details: { title: '', who: artist.displayName, venue: artist.city || '' }, image: artist.image || '' },
        ...upcoming(db.bookings.filter((b) => b.artistId === artist.id)).map(fromBooking),
      ];
    }
  }
  if (role === 'admin') {
    startFrom = db.artists.filter((a) => a.status === 'approved').slice()
      .sort((a, b) => String(a.displayName).localeCompare(String(b.displayName)))
      .map((a) => ({ id: a.id, label: [a.displayName, a.category, a.city].filter(Boolean).join(', '), details: { title: a.category || '', who: a.displayName, venue: a.city || '' }, image: a.image || '' }));
  }

  res.json({
    role,
    purposes: PURPOSES[role].map(({ id, label }) => ({ id, label })),
    palettes: PALETTES[role].map(([background, text, accent]) => ({ background, text, accent })),
    startFrom,
    aiReady: isAIConfigured(),
    picturesLeft: user ? picturesLeft(user) : 0,
  });
});

// POST /api/ai/generate-poster - The words, colours and layout for a poster
router.post('/generate-poster', authenticate, requireElite('The poster maker'), aiLimiter, asyncHandler(async (req, res) => {
  const ask = readRequest(req);
  if (!ask.details.title && !ask.details.who && !ask.notes) {
    return res.status(400).json({ error: 'Add an event, a name, or a few words about what you want.' });
  }
  const result = await askAI({
    system: SYSTEM(ask.role),
    prompt: `Write the words for a poster, and choose its look.\n${describe(ask)}\n
headline: up to 6 words, the biggest line. second: up to 9 words, who or what it is about. tagline: up to 14 words. action: up to 6 words that say what to do next.
Do not repeat the date, time, venue or contact in these lines, because the poster shows them separately.
pictureIdea: one sentence that describes a background picture with no people's faces and no writing in it.${designRules(ask)}
${ask.rooms.length ? `The words go into the maker's own design, so keep each line within its room: ${ask.rooms.join(', ')}.` : ''}`,
    schema: S.object({
      headline: S.text(), second: S.text(), tagline: S.text(), action: S.text(),
      palette: paletteSchema, layout: S.oneOf(LAYOUTS), pictureIdea: S.text(), ...designFields(ask),
    }),
    accept: (d) => Boolean(d.headline),
  });
  const [headline, second, tagline] = ask.purpose.starter(ask.details);
  const d = result.ok ? result.data : { headline, second, tagline, action: '', layout: ask.role === 'customer' ? 'invite' : 'words' };
  recordAi(req, 'poster', 'Poster', `${ask.purpose.label}: ${clip(d.headline, 100)}`, { aiWritten: result.ok });
  return res.json({
    concept: {
      roleMode: ask.role,
      purpose: ask.purpose.id,
      headline: clip(d.headline, 120),
      second: clip(d.second, 160),
      tagline: clip(d.tagline, 200),
      action: clip(d.action, 80),
      layout: LAYOUTS.includes(d.layout) ? d.layout : 'words',
      palette: usablePalette(d.palette, ask.role),
      pictureIdea: clip(d.pictureIdea, 400),
      ...chosenDesign(ask, d, result.ok),
    },
    ...written(result),
  });
}));

/** Keeps every scene between 1.5 and 12 seconds and makes them add up to the length asked for. */
function fitScenes(scenes, total) {
  const wanted = scenes.map((s) => Math.min(12, Math.max(1.5, Number(s.seconds) || 3)));
  const sum = wanted.reduce((a, b) => a + b, 0);
  const seconds = wanted.map((s) => Math.round((s / sum) * total * 2) / 2);
  seconds[seconds.length - 1] += total - seconds.reduce((a, b) => a + b, 0);
  return scenes.map((s, i) => ({
    words: clip(s.words, 120), small: clip(s.small, 160), shot: clip(s.shot, 240), seconds: Math.max(1, seconds[i]),
  }));
}

// POST /api/ai/video-reel/generate - The scenes, words and tune for a reel
router.post('/video-reel/generate', authenticate, requireElite('The reel maker'), aiLimiter, asyncHandler(async (req, res) => {
  const ask = readRequest(req);
  if (!ask.details.title && !ask.details.who && !ask.notes) {
    return res.status(400).json({ error: 'Add an event, a name, or a few words about what you want.' });
  }
  const total = Math.min(60, Math.max(6, Math.round(Number(req.body.targetDuration) || 20)));
  const count = Math.min(10, Math.max(3, Math.round(Number(req.body.sceneCount)) || Math.round(total / 4)));
  const result = await askAI({
    system: SYSTEM(ask.role),
    prompt: `Write a short video as ${count} scenes that last ${total} seconds in total.\n${describe(ask)}\n
Each scene: words (up to 7 words, large on screen), small (up to 10 words below it, or empty), seconds, and shot (one plain sentence on the photo or clip that suits this scene, which the maker films or picks).
The first scene must make people stop scrolling. Give the date and venue one scene if they were given. The last scene says what to do next.
tune: the background music that fits best.${designRules(ask)}`,
    schema: S.object({
      scenes: S.list(S.object({ words: S.text(), small: S.text(), seconds: S.number(), shot: S.text() })),
      tune: S.oneOf(TUNES), palette: paletteSchema, ...designFields(ask),
    }),
    accept: (d) => Array.isArray(d.scenes) && d.scenes.filter((s) => s.words).length >= 2,
  });
  const [headline, second, tagline] = ask.purpose.starter(ask.details);
  const { title, who, date, time, venue } = ask.details;
  const starterScenes = [
    { words: headline, small: second, seconds: 4, shot: 'Your best photo or clip' },
    (title || who) && { words: title || who, small: title && who && title !== who ? who : '', seconds: 4, shot: 'The artist, or the place' },
    (date || venue) && { words: [date, time].filter(Boolean).join(', ') || venue, small: date ? venue : '', seconds: 4, shot: 'The venue, or a wide photo' },
    { words: tagline, small: ask.details.contact, seconds: 3, shot: 'Your logo, or a closing photo' },
  ].filter(Boolean);
  const scenes = fitScenes(result.ok ? result.data.scenes.filter((s) => s.words).slice(0, 12) : starterScenes, total);
  recordAi(req, 'video-reel', 'Reel', `${ask.purpose.label}: ${clip(scenes[0].words, 100)}`, { aiWritten: result.ok });
  return res.json({
    reel: {
      roleMode: ask.role,
      purpose: ask.purpose.id,
      duration: total,
      scenes,
      tune: result.ok && TUNES.includes(result.data.tune) ? result.data.tune : { customer: 'wedding', artist: 'dance', admin: 'lounge' }[ask.role],
      palette: usablePalette(result.data?.palette, ask.role),
      ...chosenDesign(ask, result.data || {}, result.ok),
    },
    ...written(result),
  });
}));

// ── Social posts ───────────────────────────────────────────
const APPS = {
  instagram: 'Instagram: 2 to 5 short lines, then 8 to 12 hashtags',
  whatsapp: 'WhatsApp: a message people would forward to friends, under 70 words, no hashtags',
  facebook: 'Facebook: 2 to 4 sentences, up to 4 hashtags',
  x: 'X: under 240 characters including hashtags, up to 2 hashtags',
  youtube: 'YouTube: a title on the first line, then a description, up to 6 hashtags',
  linkedin: 'LinkedIn: 3 to 5 calm sentences for companies and partners, up to 4 hashtags',
};
const hashtag = (text) => `#${String(text).replace(/^#/, '').replace(/[^\p{L}\p{N}\p{M}]+/gu, '')}`;

function starterPosts(ask) {
  const { title, who, date, time, venue, contact } = ask.details;
  const [headline, second, tagline] = ask.purpose.starter(ask.details);
  const when = [date, time].filter(Boolean).join(', ');
  const facts = [when && `When: ${when}`, venue && `Where: ${venue}`, contact && `Contact: ${contact}`].filter(Boolean);
  const caption = [headline, second !== headline && second, ...(facts.length ? ['', ...facts] : []), '', tagline].filter((l) => l !== false && l !== undefined).join('\n');
  const tags = [...new Set([who, title, ask.role === 'customer' ? 'LiveMusic' : 'LiveArtist', 'GoArts'].filter(Boolean).map(hashtag))].filter((t) => t.length > 1);
  return Object.fromEntries(Object.keys(APPS).map((app) => [app, { caption, hashtags: app === 'whatsapp' ? [] : tags, tip: '' }]));
}

// POST /api/ai/social-content - A caption for each app, and a plan for the days around it
router.post('/social-content', authenticate, requireElite('The social post writer'), aiLimiter, asyncHandler(async (req, res) => {
  const ask = readRequest(req);
  if (!ask.details.title && !ask.details.who && !ask.notes) {
    return res.status(400).json({ error: 'Add an event, a name, or a few words about what you want.' });
  }
  const post = S.object({ caption: S.text('Without the hashtags'), hashtags: S.list(S.text()), tip: S.text('One sentence: what photo or clip to post with it, and a good time of day in India') });
  const result = await askAI({
    system: SYSTEM(ask.role),
    prompt: `Write one post for each app. Make them differ, each in the way people write on that app.\n${describe(ask)}
Put the date, time and venue in the posts if they were given. ${ask.details.contact ? 'Write [contact] where the contact should go.' : ''}\n
${Object.values(APPS).join('\n')}\n
plan: 4 to 6 steps for what to post on which day. ${ask.details.date ? 'Count the days from the event date.' : 'No date was given, so use "Day 1", "Day 3" and so on.'}`,
    schema: S.object({
      ...Object.fromEntries(Object.keys(APPS).map((app) => [app, post])),
      plan: S.list(S.object({ when: S.text(), post: S.text(), app: S.oneOf(Object.keys(APPS)) })),
    }),
    accept: (d) => Boolean(d.instagram?.caption),
  });
  const starter = starterPosts(ask);
  const posts = !result.ok ? starter : Object.fromEntries(Object.keys(APPS).map((app) => {
    const p = result.data[app];
    if (!p?.caption) return [app, starter[app]];
    return [app, {
      caption: clipText(p.caption.replace(/\[contact\]/gi, ask.details.contact), 2200),
      hashtags: app === 'whatsapp' ? [] : [...new Set((p.hashtags || []).map(hashtag))].filter((t) => t.length > 1).slice(0, 15),
      tip: clip(p.tip, 300),
    }];
  }));
  recordAi(req, 'social', 'Social posts', `${ask.purpose.label}: ${ask.details.title || ask.details.who || clip(ask.notes, 80)}`, { aiWritten: result.ok });
  res.json({
    roleMode: ask.role,
    posts,
    plan: result.ok ? (result.data.plan || []).slice(0, 8).map((p) => ({ when: clip(p.when, 60), post: clip(p.post, 300), app: p.app })) : [],
    ...written(result),
  });
}));

// POST /api/ai/picture - A background picture made by Gemini. Google charges GoArts for each one.
const SHAPES = ['1:1', '3:4', '4:3', '9:16', '16:9'];
router.post('/picture', authenticate, requireElite('AI pictures'), aiLimiter, asyncHandler(async (req, res) => {
  const wish = clipText(req.body.prompt, 600);
  if (wish.length < 5) return res.status(400).json({ error: 'Describe the picture you want in a few words.' });
  if (picturesLeft(req.user) === 0) {
    return res.status(429).json({ error: `You have made ${PICTURES_A_DAY} pictures in the last 24 hours. Please try again tomorrow, or use your own photo.`, code: 'PICTURE_LIMIT' });
  }
  const result = await drawPicture({
    prompt: `${wish}\n\nA background picture for a poster or video. No writing, letters, logos or watermarks. Do not show any real or famous person. Keep part of the picture calm, so words can sit on top.`,
    aspectRatio: SHAPES.includes(req.body.shape) ? req.body.shape : '3:4',
  });
  if (!result.ok) return res.status(503).json({ error: aiNotice(result.reason), code: result.reason });
  recordAi(req, 'picture', 'AI picture', wish, { aiWritten: true });
  return res.json({ image: result.image, picturesLeft: picturesLeft(req.user) });
}));

export default router;
