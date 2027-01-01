// A few event photos in, a finished reel or poster out. The result opens in the maker, where everything can be changed.
import { aiAPI } from '../api';
import { luminance } from './color';
import { handOver, saveDraft } from './drafts';
import { toDataUrl } from './own';
import { firstDesign, firstReel, line, newId, scene } from './starters';
import { lookFrom, offer, rememberTemplate } from './templates';

// Layouts that give photos most of the space. Others keep their colours and drawing, and use the album layout.
const FOR_PHOTOS = { reel: ['full', 'diagonal', 'collage', 'top', 'framed', 'album'], poster: ['album', 'top', 'framed', 'split', 'diagonal'] };
const MOVES = ['in', 'across', 'out'];

/** `details` is the shared form of the makers. `look` says if AI may see the photos. Returns where to go next. */
export async function makeFromPhotos({ kind, photos, details, look, studio, occasion, occasionLabel }) {
  const choices = offer(studio.role, occasion, studio.user.id).slice(0, 8);
  const { data } = await aiAPI.eventPhotos({
    ...details, kind, count: photos.length, occasion: occasionLabel,
    photos: look ? photos.map((p) => toDataUrl(p.el, { side: 768, maxBytes: 250000 })) : [],
    templates: choices.map(({ template: t }) => ({ id: t.id, about: `${t.label}, for ${t.fits.join(', ')}` })),
  });
  const plan = data[kind];
  const chosen = choices.find((c) => c.template.id === plan.template) || choices[0];
  rememberTemplate(studio.user.id, chosen.template.id);
  const style = lookFrom(chosen);
  if (!FOR_PHOTOS[kind].includes(style.layout)) Object.assign(style, { layout: kind === 'reel' && chosen.seed % 2 ? 'full' : 'album', align: '', place: null });
  // Shapes such as circles cut people off in a group photo
  // and a strong drawing would sit behind the words
  if (style.layout === 'album') Object.assign(style, { shape: 'round', artStrength: 25 });
  else if (!['round', 'tilt'].includes(style.shape)) style.shape = '';
  if (style.layout === 'full') {
    // The photo is the picture here: nothing is drawn over people, and dark colours let it show
    const darkest = [0, 1, 2].map((n) => lookFrom({ ...chosen, colours: n }).palette).sort((a, b) => luminance(a.background) - luminance(b.background))[0];
    Object.assign(style, { art: 'none', pattern: 'none', palette: darkest, shade: 55 });
  }
  const used = plan.photos || plan.scenes;
  const notice = data.aiWritten
    ? `Your ${kind} is ready. AI chose the order and wrote the words, so please check them. You can change anything.`
    : data.notice;
  const brief = { ...details, occasion, fresh: false };

  let draft;
  if (kind === 'poster') {
    const words = { headline: plan.headline, second: plan.second, tagline: plan.tagline, action: plan.action, when: details.date ? new Date(`${details.date}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '', where: details.venue };
    const [first, ...others] = used.slice(0, 6);
    draft = {
      design: { ...firstDesign(studio), ...style, photoAt: { zoom: 1, x: first.x ?? 50, y: first.y ?? 50 }, texts: ['headline', 'second', 'tagline', 'when', 'where', 'action', 'contact'].map((k) => line(k, words[k] || '')) },
      photo: photos[first.photo].blob,
      more: others.map((p) => ({ blob: photos[p.photo].blob, x: p.x ?? 50, y: p.y ?? 50 })),
    };
  } else {
    const files = {};
    const scenes = used.map((s, i) => {
      const key = newId();
      files[key] = photos[s.photo].blob;
      return { ...scene(s.words || '', s.small || '', s.words ? 3 : 2), media: key, move: MOVES[i % 3], x: s.x ?? 50, y: s.y ?? 50 };
    });
    // The last words sit on the opening photo, so the reel ends the way it began
    if (plan.ending.words) scenes.push({ ...scene(plan.ending.words, plan.ending.small, 3), media: scenes[0].media, move: 'out', x: scenes[0].x, y: scenes[0].y });
    draft = { reel: { ...firstReel(studio), ...style, scenes, music: plan.tune }, files };
  }
  const key = `${kind}:${studio.user.id}`;
  const value = { ...draft, brief, notice };
  await saveDraft(key, value);
  handOver(key, value);
  return kind === 'poster' ? '/ai-poster' : '/ai-reel';
}
