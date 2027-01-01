// Draws one design (a poster, or one scene of a reel) on a canvas.
//
// A design is plain data: { layout, palette, art, pattern, font, bodyFont, effect, shape, paper, shade, textScale, texts, photo, logo, own }.
// A layout has one or two zones. Words flow down their zone and shrink together until they fit, so nothing is cut off.
// dx and dy move one line from where the layout puts it, as a share of the canvas.
import { ARTS, drawArt, drawPaper } from './art.js';
import { alpha, contrast, extras, inkOn, mix } from './color.js';
import { fontCss } from './fonts.js';

export { ARTS, contrast };
export const LAYOUTS = [
  { id: 'low', label: 'Words below' },
  { id: 'high', label: 'Words on top' },
  { id: 'open', label: 'Words in the middle' },
  { id: 'album', label: 'Photo album' },
  { id: 'card', label: 'Card' },
  { id: 'ticket', label: 'Ticket' },
  { id: 'split', label: 'Two colours' },
  { id: 'grid', label: 'Big heading' },
  { id: 'diagonal', label: 'Slant' },
  { id: 'collage', label: 'Taped photo' },
  { id: 'full', label: 'Full photo' },
  { id: 'top', label: 'Photo on top' },
  { id: 'framed', label: 'Framed photo' },
  { id: 'side', label: 'Photo beside' },
  { id: 'words', label: 'Words over photo' },
  { id: 'invite', label: 'Double border' },
];
export const PATTERNS = [
  { id: 'none', label: 'None' },
  { id: 'lights', label: 'Stage lights' },
  { id: 'rangoli', label: 'Rangoli' },
  { id: 'sound', label: 'Sound bars' },
  { id: 'confetti', label: 'Confetti' },
];
export const SHAPES = [
  { id: '', label: 'As in the design' }, { id: 'rect', label: 'Straight' }, { id: 'round', label: 'Rounded' }, { id: 'circle', label: 'Circle' },
  { id: 'arch', label: 'Arch' }, { id: 'blob', label: 'Soft shape' }, { id: 'tilt', label: 'Tilted print' },
];
export const EFFECTS = [
  { id: 'none', label: 'Plain' }, { id: 'shadow', label: 'Solid shadow' }, { id: 'outline', label: 'Outline' }, { id: 'marker', label: 'Highlighted' },
];
/** Layouts whose photo fills the whole design, so the shape of the photo cannot change. */
export const WHOLE_PHOTO = ['full', 'words'];

// size is a share of the canvas; gap is the space above, as a share of the line's own size
const KINDS = {
  headline: { size: 9.5, line: 1.06, gap: 0 },
  second: { size: 4.7, line: 1.2, gap: 0.55, tone: 'accent' },
  tagline: { size: 3.4, line: 1.35, gap: 0.8 },
  when: { size: 4.1, line: 1.25, gap: 1.1 },
  where: { size: 3.4, line: 1.3, gap: 0.45 },
  action: { size: 3.3, line: 1.2, gap: 1.5, button: true },
  contact: { size: 3.1, line: 1.3, gap: 1 },
  extra: { size: 3.1, line: 1.35, gap: 0.8 },
};
const HEAD = ['headline', 'second', 'tagline'];
const PI2 = Math.PI * 2;

/** Where the photo and the words go, as shares of the canvas. */
function plan(layout, ratio, hasPhoto) {
  const wide = ratio > 1.2;
  const one = (box, anchor, align, more) => ({ zones: [{ box, anchor, align, ...more }] });
  const beside = { photo: [0.06, 0.12, 0.38, 0.76], ...one([0.49, 0.1, 0.45, 0.8], 0.5, 'left') };
  switch (layout) {
    case 'low':
      if (wide && hasPhoto) return beside;
      return hasPhoto ? { photo: [0.24, 0.07, 0.52, 0.36], ...one([0.09, 0.46, 0.82, 0.47], 0.5, 'center') } : one([0.09, wide ? 0.4 : 0.36, 0.82, wide ? 0.52 : 0.57], 0.55, 'center', { big: 1.2 });
    case 'high':
      if (wide && hasPhoto) return beside;
      return hasPhoto ? { photo: [0.25, 0.05, 0.5, 0.26], drop: 0.12, ...one([0.09, 0.335, 0.82, 0.3], 0.2, 'center') } : one([0.09, 0.06, 0.82, 0.49], 0.4, 'center', { big: 1.2 });
    case 'open':
      if (wide && hasPhoto) return { ...beside, photo: [0.14, 0.17, 0.32, 0.66], zones: [{ box: [0.5, 0.17, 0.36, 0.66], anchor: 0.5, align: 'left' }] };
      return hasPhoto ? { photo: [0.27, 0.13, 0.46, 0.3], ...one([0.15, 0.45, 0.7, 0.42], 0.4, 'center') } : one(wide ? [0.2, 0.15, 0.6, 0.7] : [0.13, 0.18, 0.74, 0.64], 0.5, 'center', { big: 1.25 });
    case 'album':
      return wide
        ? { photo: [0.04, 0.07, 0.54, 0.86], ...one([0.62, 0.1, 0.33, 0.8], 0.5, 'left') }
        : { photo: [0.05, 0.04, 0.9, 0.58], ...one([0.07, 0.65, 0.86, 0.3], 0.5, 'left') };
    case 'card':
      if (wide) return { base: 'accent', photo: [0, 0, 0.5, 1], panel: hasPhoto ? [0.42, 0.1, 0.53, 0.8] : [0.2, 0.12, 0.6, 0.76], ...one(hasPhoto ? [0.47, 0.16, 0.43, 0.68] : [0.25, 0.18, 0.5, 0.64], 0.5, hasPhoto ? 'left' : 'center') };
      return hasPhoto
        ? { base: 'accent', photo: [0, 0, 1, 0.5], panel: [0.07, 0.4, 0.86, 0.55], ...one([0.13, 0.43, 0.74, 0.49], 0.5, 'center') }
        : { base: 'accent', panel: [0.1, 0.2, 0.8, 0.62], ...one([0.16, 0.24, 0.68, 0.54], 0.5, 'center') };
    case 'ticket':
      return wide
        ? { base: 'accent', panel: [0.05, 0.14, 0.9, 0.72], notch: 0.68, photo: [0.05, 0.14, 0.24, 0.72], zones: [{ kinds: HEAD, box: hasPhoto ? [0.32, 0.2, 0.34, 0.6] : [0.1, 0.2, 0.55, 0.6], anchor: 0.5, align: 'left' }, { box: [0.72, 0.2, 0.2, 0.6], anchor: 0.5, align: 'left' }] }
        : { base: 'accent', panel: [0.09, 0.07, 0.82, 0.86], notch: 0.66, photo: [0.09, 0.07, 0.82, 0.3], zones: [{ kinds: HEAD, box: hasPhoto ? [0.15, 0.39, 0.7, 0.24] : [0.15, 0.11, 0.7, 0.51], anchor: 0.5, align: 'left' }, { box: [0.15, 0.69, 0.7, 0.21], anchor: 0.5, align: 'left' }] };
    case 'split':
      return wide
        ? { band: [0.62, 0, 0.38, 1], photo: [0.06, 0.52, 0.5, 0.4], zones: [{ kinds: HEAD, box: [0.06, 0.09, 0.5, hasPhoto ? 0.39 : 0.82], anchor: hasPhoto ? 0 : 0.5, align: 'left' }, { box: [0.67, 0.1, 0.28, 0.8], anchor: 0.5, align: 'left', on: 'accent' }] }
        : { band: [0, 0.72, 1, 0.28], photo: [0, 0.38, 1, 0.34], zones: [{ kinds: HEAD, box: [0.07, 0.06, 0.86, hasPhoto ? 0.29 : 0.6], anchor: hasPhoto ? 0.5 : 0.25, align: 'left', big: hasPhoto ? 1 : 1.3 }, { box: [0.07, 0.745, 0.86, 0.23], anchor: 0.5, align: 'left', on: 'accent' }] };
    case 'grid':
      return wide
        ? { rule: [0.05, 0.56, 0.9], photo: [0.6, 0.62, 0.35, 0.38], zones: [{ kinds: HEAD, box: [0.05, 0.08, 0.9, 0.44], anchor: 0, align: 'left', big: 1.25 }, { box: [0.05, 0.61, 0.5, 0.32], anchor: 0, align: 'left' }] }
        : { rule: [0.07, 0.5, 0.86], photo: [0.5, 0.53, 0.43, 0.41], zones: [{ kinds: HEAD, box: [0.07, 0.06, 0.86, 0.41], anchor: 0, align: 'left', big: 1.4 }, { box: [0.07, 0.53, hasPhoto ? 0.39 : 0.86, 0.41], anchor: 1, align: 'left' }] };
    case 'diagonal':
      return wide
        ? { slant: [[0.5, 0], [1, 0], [1, 1], [0.38, 1]], photo: [0.38, 0, 0.62, 1], ...one([0.05, 0.1, 0.36, 0.8], 0.5, 'left') }
        : { slant: [[0, 0], [1, 0], [1, 0.42], [0, 0.56]], photo: [0, 0, 1, 0.56], ...one([0.07, 0.6, 0.86, 0.35], 0.6, 'left') };
    case 'collage':
      if (!hasPhoto) return one([0.09, 0.12, 0.82, 0.76], 0.45, 'left', { big: 1.6 });
      return wide
        ? { shape: 'tilt', photo: [0.08, 0.16, 0.36, 0.68], ...one([0.51, 0.12, 0.43, 0.76], 0.5, 'left') }
        : { shape: 'tilt', photo: [0.15, 0.08, 0.7, 0.44], ...one([0.09, 0.57, 0.82, 0.38], 0.5, 'left') };
    case 'top':
      return wide ? plan('side', ratio, hasPhoto) : { photo: [0, 0, 1, 0.5], ...one([0.07, 0.54, 0.86, 0.4], 0.5, 'left') };
    case 'framed':
      return wide
        ? { photo: [0.05, 0.1, 0.42, 0.8], frame: true, ...one([0.52, 0.1, 0.43, 0.8], 0.5, 'left') }
        : { photo: [0.1, 0.06, 0.8, 0.43], frame: true, ...one([0.08, 0.53, 0.84, 0.41], 0.5, 'center') };
    case 'side':
      return { photo: [0.52, 0, 0.48, 1], ...one([0.05, 0.08, 0.43, 0.84], 0.5, 'left') };
    case 'words':
      return { photo: [0, 0, 1, 1], tint: true, ...one([0.07, 0.07, 0.86, 0.86], 0.35, 'left', { big: 1.35 }) };
    case 'invite':
      return hasPhoto && !wide
        ? { photo: [0.27, 0.09, 0.46, 0.31], shape: 'arch', border: true, ...one([0.13, 0.43, 0.74, 0.48], 0.5, 'center') }
        : { photo: wide && hasPhoto ? [0.07, 0.13, 0.34, 0.74] : null, shape: 'arch', border: true, ...one(wide && hasPhoto ? [0.45, 0.13, 0.48, 0.74] : [0.13, 0.13, 0.74, 0.74], 0.5, 'center') };
    default:
      return { photo: [0, 0, 1, 1], shade: true, ...one([0.07, 0.07, 0.86, 0.86], 1, 'left') };
  }
}
// Drawings keep clear of the words when they sit on the other side of the design
const QUIET_WITHOUT_PHOTO = ['full', 'words', 'low', 'high', 'open', 'invite', 'card', 'ticket', 'split', 'grid', 'collage'];

const softCopies = new WeakMap();
function softCopy(el) {
  if (!softCopies.has(el)) {
    const c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 });
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(el, 0, 0, 8, 8);
    softCopies.set(el, c);
  }
  return softCopies.get(el);
}

/** A person's own template: it is shown whole, and each line goes in the place found for it. */
function planOwn(own, W, H) {
  const [iw, ih] = sizeOf(own.el);
  const k = Math.min(W / iw, H / ih);
  const at = [(W - iw * k) / 2 / W, (H - ih * k) / 2 / H, (iw * k) / W, (ih * k) / H];
  const inside = ([x, y, w, h]) => [at[0] + x * at[2], at[1] + y * at[3], w * at[2], h * at[3]];
  return {
    picture: at,
    photo: own.photoBox ? inside(own.photoBox) : null,
    zones: own.slots.map((s) => ({ ids: [s.id], box: inside(s.box), anchor: 0.5, align: s.align || 'center', fill: s.line ? s.line * at[3] * H : 0, color: s.color, font: s.font, plain: true })),
  };
}

// ── Pictures ───────────────────────────────────────────────
const sizeOf = (el) => [el.videoWidth || el.naturalWidth || el.width, el.videoHeight || el.naturalHeight || el.height];

/** Fills a box with a picture. x and y (0 to 100) choose which part shows, zoom (1 to 3) moves closer. */
function cover(ctx, el, [x, y, w, h], { zoom = 1, x: px = 50, y: py = 50 } = {}) {
  const [iw, ih] = sizeOf(el);
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih) * zoom;
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(el, ((iw - sw) * px) / 100, ((ih - sh) * py) / 100, sw, sh, x, y, w, h);
}

/** Splits a box between several photos: [x, y, w, h] as shares of the box. The first photo gets the best place. */
function tiles(n, ratio) {
  const row = (count, y, h) => Array.from({ length: count }, (_, i) => [i / count, y, 1 / count, h]);
  const turned = (list) => (ratio < 0.8 ? list.map(([x, y, w, h]) => [y, x, h, w]) : list);
  if (n === 2) return turned(row(2, 0, 1));
  if (n === 3) return turned([[0, 0, 0.6, 1], [0.6, 0, 0.4, 0.5], [0.6, 0.5, 0.4, 0.5]]);
  if (n === 4) return [...row(2, 0, 0.5), ...row(2, 0.5, 0.5)];
  if (n === 5) return [...row(2, 0, 0.56), ...row(3, 0.56, 0.44)];
  return [...row(3, 0, 0.5), ...row(3, 0.5, 0.5)];
}
/** One photo fills the box. Several share it, with a thin gap between them. */
function coverAll(ctx, photo, [x, y, w, h], view, gap) {
  const all = [{ el: photo.el, ...view }, ...(photo.more || [])].slice(0, 6);
  if (all.length === 1) { cover(ctx, photo.el, [x, y, w, h], view); return; }
  tiles(all.length, w / h).forEach(([tx, ty, tw, th], i) => {
    const left = tx > 0.01 ? gap / 2 : 0;
    const top = ty > 0.01 ? gap / 2 : 0;
    const right = tx + tw < 0.99 ? gap / 2 : 0;
    const bottom = ty + th < 0.99 ? gap / 2 : 0;
    cover(ctx, all[i].el, [x + tx * w + left, y + ty * h + top, tw * w - left - right, th * h - top - bottom], all[i]);
  });
}

function drawPattern(ctx, [x, y, w, h], pattern, color, strength, t = 0) {
  if (!pattern || pattern === 'none') return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  const s = Math.min(w, h);
  if (pattern === 'lights') {
    [[0.12, 0.3], [0.38, 0.5], [0.62, 0.5], [0.88, 0.7]].forEach(([from, to], i) => {
      const sway = Math.sin(t * 1.3 + i * 1.7) * 0.07;
      ctx.globalAlpha = strength * (i % 2 ? 0.55 : 0.9);
      ctx.beginPath();
      ctx.moveTo(w * from - s * 0.015, 0);
      ctx.lineTo(w * from + s * 0.015, 0);
      ctx.lineTo(w * (to + sway + 0.15), h);
      ctx.lineTo(w * (to + sway - 0.15), h);
      ctx.fill();
    });
  } else if (pattern === 'rangoli') {
    ctx.translate(w / 2, h / 2);
    ctx.rotate(t * 0.06);
    ctx.globalAlpha = strength;
    ctx.lineWidth = s * 0.006;
    for (let ring = 1; ring <= 5; ring += 1) {
      const r = s * 0.13 * ring;
      const petals = 6 + ring * 4;
      for (let i = 0; i < petals; i += 1) {
        ctx.save();
        ctx.rotate((i / petals) * PI2);
        ctx.beginPath();
        ctx.ellipse(r, 0, s * 0.055, (r * Math.PI) / petals * 0.8, 0, 0, PI2);
        if (ring % 2) ctx.stroke(); else ctx.fill();
        ctx.restore();
      }
    }
  } else if (pattern === 'sound') {
    ctx.globalAlpha = strength;
    const bars = Math.max(12, Math.round(w / (s * 0.05)));
    const step = w / bars;
    for (let i = 0; i < bars; i += 1) {
      const tall = h * (0.08 + 0.3 * Math.abs(Math.sin(i * 0.55 + t * 3) * Math.cos(i * 0.21 - t * 1.6)));
      ctx.fillRect(i * step + step * 0.2, h / 2 - tall, step * 0.6, tall * 2);
    }
  } else if (pattern === 'confetti') {
    for (let i = 0; i < 70; i += 1) {
      const cx = (Math.sin(i * 99.7) * 0.5 + 0.5) * w;
      const cy = (((Math.cos(i * 33.1) * 0.5 + 0.5) + t * (0.05 + (i % 5) * 0.012)) % 1) * h;
      ctx.save();
      ctx.globalAlpha = strength * (0.5 + (i % 4) * 0.25);
      ctx.translate(cx, cy);
      ctx.rotate(i + t * (i % 3));
      if (i % 3) ctx.fillRect(-s * 0.012, -s * 0.005, s * 0.024, s * 0.01);
      else { ctx.beginPath(); ctx.arc(0, 0, s * 0.008, 0, PI2); ctx.fill(); }
      ctx.restore();
    }
  }
  ctx.restore();
}

function shapePath(ctx, [x, y, w, h], shape, unit) {
  ctx.beginPath();
  if (shape === 'arch') {
    const r = Math.min(w / 2, h);
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arc(x + w / 2, y + r, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
  } else if (shape === 'circle') ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, PI2);
  else if (shape === 'blob') {
    const p = [0.96, 0.84, 1, 0.88, 0.97, 0.82, 1, 0.9].map((k, i) => [x + w / 2 + Math.cos((i / 8) * PI2) * (w / 2) * k * 1.06, y + h / 2 + Math.sin((i / 8) * PI2) * (h / 2) * k * 1.06]);
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    ctx.moveTo(...mid(p[7], p[0]));
    p.forEach((q, i) => ctx.quadraticCurveTo(...q, ...mid(q, p[(i + 1) % 8])));
  } else if (shape === 'round') ctx.roundRect(x, y, w, h, unit * 4);
  else ctx.rect(x, y, w, h);
  ctx.closePath();
}
const squareIn = ([x, y, w, h]) => { const s = Math.min(w, h); return [x + (w - s) / 2, y + (h - s) / 2, s, s]; };

// ── Words ──────────────────────────────────────────────────
const splitter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const letters = (word) => (splitter ? [...splitter.segment(word)].map((s) => s.segment) : [...word]);

/** Breaks text into lines. A single word wider than the box is broken between letters as a last resort. */
function wrap(ctx, text, width) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) { line = next; continue; }
      if (line) lines.push(line);
      line = word;
      while (ctx.measureText(line).width > width) {
        const parts = letters(line);
        let n = parts.length - 1;
        while (n > 1 && ctx.measureText(parts.slice(0, n).join('')).width > width) n -= 1;
        if (n < 1 || parts.length < 2) break;
        lines.push(parts.slice(0, n).join(''));
        line = parts.slice(n).join('');
      }
    }
    lines.push(line);
  }
  return lines;
}

function measure(ctx, texts, design, zone, width, unit, shrink) {
  let height = 0;
  const items = texts.map((text, index) => {
    const kind = zone.plain ? { size: 0, line: 1.12, gap: 0.3 } : KINDS[text.kind] || KINDS.extra;
    const fontId = text.font || zone.font || (text.kind === 'headline' ? design.font : design.bodyFont || 'body');
    const big = text.kind === 'headline' ? zone.big || 1 : 1;
    let size = (zone.plain ? zone.start : kind.size * unit * big) * (design.textScale || 1) * (text.scale || 1) * shrink;
    const words = design.caps && text.kind === 'headline' ? text.text.toUpperCase() : text.text;
    const pad = kind.button ? size * 0.9 : 0;
    ctx.font = fontCss(fontId, size);
    // Make a long word smaller rather than breaking it
    const longest = Math.max(...words.split(/\s+/).map((w) => ctx.measureText(w).width), 1);
    if (longest > width - pad * 2) {
      size *= Math.max(0.3, ((width - pad * 2) / longest) * 0.97);
      ctx.font = fontCss(fontId, size);
    }
    const lines = wrap(ctx, words, width - pad * 2);
    const gap = index ? kind.gap * size : 0;
    // Indian scripts have marks above and below the letters, so their lines need more room
    const spacing = kind.line * (/[\u0900-\u0DFF]/.test(words) ? 1.2 : 1);
    const inner = lines.length * size * spacing;
    const item = {
      text, kind, spacing, fontId, size, lines, pad, top: height + gap,
      h: inner + (kind.button ? size * 0.9 : 0), w: Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2,
    };
    height = item.top + item.h;
    return item;
  });
  return { items, height };
}

/**
 * Draws the design and returns where each line is, so it can be picked up with the mouse or a finger.
 * `t` is the time in seconds for moving patterns. `enter(i)` gives { alpha, dy, scale } for line i.
 * `camera` is { zoom, x } to move slowly over a photo.
 */
export function drawDesign(ctx, W, H, design, { t = 0, enter, camera } = {}) {
  const { palette, photo } = design;
  const own = design.layout === 'own' && design.own;
  const unit = Math.sqrt(W * H) / 100;
  const media = photo?.el || null;
  const where = own ? planOwn(own, W, H) : plan(design.layout, W / H, Boolean(media));
  const shape = design.shape || where.shape || 'rect';
  const px = ([x, y, w, h]) => [x * W, y * H, w * W, h * H];
  const [a, b] = extras(palette);
  // On the "accent" layouts the drawing sits on the highlight colour, so the two swap places
  const colours = where.base ? { bg: palette.accent, ink: inkOn(palette.accent), accent: palette.background, a, b } : { bg: palette.background, ink: palette.text, accent: palette.accent, a, b };
  const strength = (design.artStrength ?? 100) / 100;
  const art = (inner = [0, 0, W, H]) => { ctx.save(); ctx.translate(inner[0], inner[1]); drawArt(ctx, inner[2], inner[3], design.art, colours, { seed: design.seed, t, strength }); ctx.restore(); };

  ctx.save();
  ctx.fillStyle = colours.bg;
  ctx.fillRect(0, 0, W, H);

  const view = { zoom: (photo?.zoom || 1) * (camera?.zoom || 1), x: Math.min(100, Math.max(0, (photo?.x ?? 50) + (camera?.x || 0))), y: photo?.y ?? 50 };
  let area = where.photo && px(where.photo);
  const whole = area && where.photo[2] === 1 && where.photo[3] === 1;
  const drawPhoto = () => {
    if (!media || !area) return;
    if (shape === 'circle') area = squareIn(area);
    // A turned print needs more room than its own size
    if (shape === 'tilt' && design.layout === 'album') area = [area[0] + area[2] * 0.07, area[1] + area[3] * 0.06, area[2] * 0.86, area[3] * 0.84];
    ctx.save();
    if (shape === 'tilt' && !whole) {
      const edge = unit * 1.8;
      ctx.translate(area[0] + area[2] / 2, area[1] + area[3] / 2);
      ctx.rotate(-0.055);
      const box = [-area[2] / 2, -area[3] / 2, area[2], area[3]];
      ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = unit * 3; ctx.shadowOffsetY = unit;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(box[0] - edge, box[1] - edge, box[2] + edge * 2, box[3] + edge * 4);
      ctx.shadowColor = 'transparent';
      ctx.beginPath(); ctx.rect(...box); ctx.clip();
      coverAll(ctx, photo, box, view, unit);
      ctx.restore();
      ctx.save();
      ctx.translate(area[0] + area[2] / 2, area[1] - edge);
      ctx.rotate(0.05);
      ctx.fillStyle = alpha(mix(palette.accent, '#FFFFFF', 0.35), 0.85);
      ctx.fillRect(-unit * 8, -unit * 1.2, unit * 16, unit * 4);
    } else {
      if (where.slant) { ctx.beginPath(); where.slant.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * W, y * H)); ctx.closePath(); } else shapePath(ctx, area, whole || own ? 'rect' : shape, unit);
      ctx.clip();
      coverAll(ctx, photo, area, view, unit);
    }
    ctx.restore();
  };

  if (own) {
    // A template with see-through parts gets the photo behind it; otherwise the photo goes in its own place
    const at = px(where.picture);
    // Any space around it is filled with the template's own colours, very soft
    if (!own.seeThrough) cover(ctx, softCopy(own.el), [0, 0, W, H], { zoom: 1, x: 50, y: 50 });
    if (own.seeThrough && media) cover(ctx, media, at, view);
    ctx.drawImage(own.el, ...at);
    if (!own.seeThrough) drawPhoto();
  } else {
    const slantPath = () => { ctx.beginPath(); where.slant.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * W, y * H)); ctx.closePath(); };
    if (!whole) {
      if (where.slant) {
        ctx.save(); slantPath(); ctx.clip();
        ctx.fillStyle = palette.accent; ctx.fillRect(0, 0, W, H);
        ctx.translate(area[0], 0);
        drawArt(ctx, area[2], area[3], design.art, { ...colours, bg: palette.accent, ink: inkOn(palette.accent), accent: palette.text }, { seed: design.seed, t, strength });
        ctx.restore();
      } else art(where.band && W <= H * 1.2 ? [0, 0, W, H * where.band[1]] : [0, H * (where.drop || 0), W, H]);
    }
    if (where.panel) {
      const [x, y, w, h] = px(where.panel);
      const wide = W > H * 1.2;
      if (media && !where.notch) { drawPhoto(); }
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = unit * 3; ctx.shadowOffsetY = unit * 0.8;
      ctx.fillStyle = palette.background;
      ctx.beginPath();
      if (where.notch) {
        const r = unit * 3.2;
        if (wide) { const n = where.notch * W; ctx.moveTo(x, y); ctx.lineTo(n - r, y); ctx.arc(n, y, r, Math.PI, 0, true); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(n + r, y + h); ctx.arc(n, y + h, r, 0, Math.PI, true); ctx.lineTo(x, y + h); }
        else { const n = where.notch * H; ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, n - r); ctx.arc(x + w, n, r, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, n + r); ctx.arc(x, n, r, Math.PI / 2, -Math.PI / 2, true); }
        ctx.closePath();
      } else ctx.roundRect(x, y, w, h, unit * 2.4);
      ctx.fill();
      ctx.restore();
      if (where.notch) {
        if (media) { ctx.save(); ctx.beginPath(); ctx.rect(...area); ctx.clip(); cover(ctx, media, area, view); ctx.restore(); }
        ctx.save();
        ctx.strokeStyle = alpha(palette.text, 0.45); ctx.lineWidth = unit * 0.35; ctx.setLineDash([unit * 1.3, unit * 1.3]);
        ctx.beginPath();
        if (wide) { ctx.moveTo(where.notch * W, y + unit * 4.5); ctx.lineTo(where.notch * W, y + h - unit * 4.5); } else { ctx.moveTo(x + unit * 4.5, where.notch * H); ctx.lineTo(x + w - unit * 4.5, where.notch * H); }
        ctx.stroke();
        ctx.restore();
      }
    } else if (media && area) {
      drawPhoto();
      const frame = where.frame || (where.shape === 'arch' && shape === 'arch');
      if (frame) {
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = unit * (where.frame ? 0.7 : 0.5);
        const out = where.frame ? unit * 1.4 : 0;
        shapePath(ctx, [area[0] - out, area[1] - out, area[2] + out * 2, area[3] + out * 2], shape === 'tilt' ? 'rect' : shape, unit);
        if (shape !== 'tilt') ctx.stroke();
      }
      const shade = (design.shade ?? 70) / 100;
      if (where.tint) { ctx.fillStyle = alpha(palette.background, 0.35 + shade * 0.6); ctx.fillRect(0, 0, W, H); }
      if (where.shade) {
        // Darker where the words are: low, high or in the middle
        const anchor = design.place ?? where.zones[0].anchor;
        const g = ctx.createLinearGradient(0, 0, 0, H);
        const strong = alpha(palette.background, shade * 1.25);
        const soft = alpha(palette.background, shade * 0.2);
        if (anchor > 0.7) [[0, soft], [0.35, alpha(palette.background, shade * 0.3)], [0.72, strong], [1, strong]].forEach((s) => g.addColorStop(...s));
        else if (anchor < 0.3) [[0, strong], [0.3, strong], [0.68, alpha(palette.background, shade * 0.3)], [1, soft]].forEach((s) => g.addColorStop(...s));
        else [[0, alpha(palette.background, shade * 0.4)], [0.5, alpha(palette.background, shade * 1.05)], [1, alpha(palette.background, shade * 0.4)]].forEach((s) => g.addColorStop(...s));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      if (whole) { drawPattern(ctx, [0, 0, W, H], design.pattern, palette.accent, 0.16, t); art(); }
    } else if (whole) { art(); }
    if (!media && !where.panel) {
      // Layouts that need a photo show the pattern in its place until there is one
      if (area && !QUIET_WITHOUT_PHOTO.includes(design.layout) && !where.slant) {
        if (!design.art || design.art === 'none') {
          ctx.fillStyle = alpha(palette.accent, 0.18);
          shapePath(ctx, area, shape === 'tilt' ? 'rect' : shape, unit); ctx.fill();
          drawPattern(ctx, area, design.pattern === 'none' ? 'none' : design.pattern || 'rangoli', palette.accent, 0.9, t);
        }
      } else drawPattern(ctx, [0, 0, W, H], design.pattern, palette.accent, 0.2, t);
    } else if (!whole && !where.slant) drawPattern(ctx, where.panel ? px(where.panel) : [0, 0, W, H], design.pattern, palette.accent, 0.14, t);
    if (where.band) { ctx.fillStyle = palette.accent; ctx.fillRect(...px(where.band)); }
    if (where.rule) { ctx.fillStyle = palette.text; ctx.fillRect(where.rule[0] * W, where.rule[1] * H, where.rule[2] * W, unit * 0.5); }
    if (where.border) {
      ctx.strokeStyle = palette.accent;
      [[3, 0.5], [4.6, 0.18]].forEach(([inset, line]) => {
        ctx.lineWidth = unit * line;
        ctx.strokeRect(unit * inset, unit * inset, W - unit * inset * 2, H - unit * inset * 2);
      });
    }
    if (design.paper) drawPaper(ctx, W, H);
  }

  const logo = design.logo?.el;
  let logoBox = null;
  if (logo) {
    const [lw, lh] = sizeOf(logo);
    const size = unit * 11 * (design.logo.scale || 1);
    const k = Math.min((size * 1.8) / lw, size / lh);
    const corner = design.logo.corner || 'right';
    logoBox = [/left/.test(corner) ? unit * 5.5 : W - unit * 5.5 - lw * k, /bottom/.test(corner) ? H - unit * 5.5 - lh * k : unit * 5.5, lw * k, lh * k];
    ctx.drawImage(logo, ...logoBox);
  }

  // Words: each zone shrinks until its column fits
  const texts = (design.texts || []).filter((x) => x.show !== false && x.text?.trim());
  const placed = new Set(where.zones.flatMap((z) => z.ids || []));
  const loose = own ? texts.filter((x) => !placed.has(x.id)) : [];
  const zones = loose.length ? [...where.zones, { ids: loose.map((x) => x.id), box: [0.1, 0.4, 0.8, 0.2], anchor: 0.5, align: 'center' }] : where.zones;
  let number = 0;
  const boxes = zones.flatMap((zone, zoneIndex) => {
    const taken = zones.slice(0, zoneIndex).flatMap((z) => z.kinds || []);
    const mine = texts.filter((x) => (zone.ids ? zone.ids.includes(x.id) : zone.kinds ? zone.kinds.includes(x.kind) : !taken.includes(x.kind)));
    const [bx, by, bw, bh] = px(zone.box);
    const align = (!zone.plain && design.align) || zone.align;
    const anchor = (!zone.plain && design.place) ?? zone.anchor;
    let logoRoom = 0;
    if (logoBox && !own && logoBox[1] < H / 2 && by < logoBox[1] + logoBox[3] && !(area && media && !whole && where.photo[1] < 0.1)) logoRoom = logoBox[1] + logoBox[3] + unit * 2 - by;
    const room = bh - logoRoom;
    zone.start = zone.fill ? Math.min(zone.fill * 1.05, bh) : Math.min(bh * 0.8, unit * 14);
    let shrink = 1;
    let col = measure(ctx, mine, design, zone, bw, unit, shrink);
    while (col.height > room * (zone.plain ? 1.1 : 1) && shrink > 0.22) {
      shrink *= 0.94;
      col = measure(ctx, mine, design, zone, bw, unit, shrink);
    }
    const back = zone.on === 'accent' ? palette.accent : palette.background;
    const startY = by + logoRoom + (room - col.height) * (typeof anchor === 'number' ? anchor : zone.anchor);
    return col.items.map((item) => {
      const { text, kind, size, lines, pad } = item;
      const left = align === 'center' ? bx + (bw - item.w) / 2 : align === 'right' ? bx + bw - item.w : bx;
      const x = Math.min(W - item.w * 0.3, Math.max(-item.w * 0.7, left + (text.dx || 0) * W));
      const y = Math.min(H - item.h * 0.5, Math.max(-item.h * 0.5, startY + item.top + (text.dy || 0) * H));
      const move = enter?.(number) || { alpha: 1, dy: 0, scale: 1 };
      number += 1;
      if (move.alpha > 0) {
        ctx.save();
        ctx.globalAlpha = move.alpha;
        ctx.translate(x + item.w / 2, y + item.h / 2 + move.dy * unit);
        ctx.scale(move.scale, move.scale);
        ctx.rotate(((text.turn || 0) * Math.PI) / 180);
        ctx.translate(-item.w / 2, -item.h / 2);
        const onBand = zone.on === 'accent';
        const color = text.color || zone.color || (onBand ? inkOn(palette.accent) : kind.tone === 'accent' && contrast(palette.accent, back) >= 2.6 ? palette.accent : palette.text);
        const buttonColor = text.color || (onBand ? palette.background : palette.accent);
        if (kind.button) {
          ctx.fillStyle = buttonColor;
          ctx.beginPath();
          ctx.roundRect(0, 0, item.w, item.h, size * 0.35);
          ctx.fill();
        }
        ctx.font = fontCss(item.fontId, size);
        ctx.textBaseline = 'middle';
        ctx.textAlign = align;
        const tx = align === 'center' ? item.w / 2 : align === 'right' ? item.w - pad : pad;
        const top = kind.button ? size * 0.45 : 0;
        const effect = text.kind === 'headline' ? design.effect : 'none';
        const draw = (dx = 0, dy = 0) => lines.forEach((line, n) => ctx.fillText(line, tx + dx, top + (n + 0.5) * size * item.spacing + dy));
        if (effect === 'marker') {
          ctx.fillStyle = palette.accent;
          lines.forEach((line, n) => {
            const w = ctx.measureText(line).width;
            const lx = align === 'center' ? item.w / 2 - w / 2 : align === 'right' ? item.w - w : 0;
            ctx.beginPath(); ctx.moveTo(lx - size * 0.14, top + (n + 0.08) * size * item.spacing); ctx.lineTo(lx + w + size * 0.18, top + (n + 0.03) * size * item.spacing); ctx.lineTo(lx + w + size * 0.12, top + (n + 0.97) * size * item.spacing); ctx.lineTo(lx - size * 0.18, top + (n + 1) * size * item.spacing); ctx.fill();
          });
        }
        if (effect === 'shadow') { ctx.fillStyle = contrast(palette.accent, color) > 1.6 ? palette.accent : b; draw(size * 0.055, size * 0.055); }
        if (effect === 'outline') {
          ctx.strokeStyle = color; ctx.lineWidth = size * 0.035; ctx.lineJoin = 'round';
          lines.forEach((line, n) => ctx.strokeText(line, tx, top + (n + 0.5) * size * item.spacing));
        } else {
          ctx.fillStyle = kind.button ? inkOn(buttonColor) : effect === 'marker' ? inkOn(palette.accent) : color;
          draw();
        }
        ctx.restore();
      }
      return { id: text.id, x, y, w: item.w, h: item.h };
    });
  });
  ctx.restore();
  return boxes;
}
