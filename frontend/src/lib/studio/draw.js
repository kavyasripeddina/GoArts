// Draws one design (a poster, or one scene of a reel) on a canvas.
//
// A design is plain data: { layout, palette, font, pattern, shade, textScale, place, texts, photo, logo }.
// Words flow down their part of the layout and shrink together until they fit, so nothing is cut off.
// dx and dy move one line from where the layout puts it, as a share of the canvas.
import { fontCss } from './fonts.js';

export const LAYOUTS = [
  { id: 'full', label: 'Full photo' },
  { id: 'top', label: 'Photo on top' },
  { id: 'framed', label: 'Framed photo' },
  { id: 'side', label: 'Photo beside' },
  { id: 'words', label: 'Big words' },
  { id: 'invite', label: 'Invitation' },
];
export const PATTERNS = [
  { id: 'none', label: 'None' },
  { id: 'lights', label: 'Stage lights' },
  { id: 'rangoli', label: 'Rangoli' },
  { id: 'sound', label: 'Sound bars' },
  { id: 'confetti', label: 'Confetti' },
];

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

const PI2 = Math.PI * 2;
export const luminance = (hex) => [1, 3, 5]
  .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const inkOn = (hex) => (contrast(hex, '#FFFFFF') >= contrast(hex, '#17132E') ? '#FFFFFF' : '#17132E');
const alpha = (hex, a) => `${hex}${Math.round(Math.min(1, Math.max(0, a)) * 255).toString(16).padStart(2, '0')}`;

/** Where the photo and the words go, as shares of the canvas. */
function plan(layout, ratio, hasPhoto) {
  const wide = ratio > 1.2;
  switch (layout) {
    case 'top':
      return wide ? plan('side', ratio, hasPhoto) : { photo: [0, 0, 1, 0.5], box: [0.07, 0.54, 0.86, 0.4], anchor: 0.5, align: 'left' };
    case 'framed':
      return wide
        ? { photo: [0.05, 0.1, 0.42, 0.8], frame: true, box: [0.52, 0.1, 0.43, 0.8], anchor: 0.5, align: 'left' }
        : { photo: [0.1, 0.06, 0.8, 0.43], frame: true, box: [0.08, 0.53, 0.84, 0.41], anchor: 0.5, align: 'center' };
    case 'side':
      return { photo: [0.52, 0, 0.48, 1], box: [0.05, 0.08, 0.43, 0.84], anchor: 0.5, align: 'left' };
    case 'words':
      return { photo: [0, 0, 1, 1], tint: 0.74, box: [0.07, 0.07, 0.86, 0.86], anchor: 0.35, align: 'left', big: 1.35 };
    case 'invite':
      return hasPhoto && !wide
        ? { photo: [0.27, 0.09, 0.46, 0.31], arch: true, border: true, box: [0.13, 0.43, 0.74, 0.48], anchor: 0.5, align: 'center' }
        : { photo: wide && hasPhoto ? [0.07, 0.13, 0.34, 0.74] : null, arch: true, border: true, box: wide && hasPhoto ? [0.45, 0.13, 0.48, 0.74] : [0.13, 0.13, 0.74, 0.74], anchor: 0.5, align: 'center' };
    default:
      return { photo: [0, 0, 1, 1], shade: true, box: [0.07, 0.07, 0.86, 0.86], anchor: 1, align: 'left' };
  }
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

function archPath(ctx, [x, y, w, h]) {
  const r = Math.min(w / 2, h);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arc(x + w / 2, y + r, w / 2, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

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

function measure(ctx, texts, design, where, width, unit, shrink) {
  let height = 0;
  const items = texts.map((text, index) => {
    const kind = KINDS[text.kind] || KINDS.extra;
    const fontId = text.font || (text.kind === 'headline' ? design.font : 'body');
    const big = text.kind === 'headline' ? where.big || 1 : 1;
    let size = kind.size * unit * big * (text.scale || 1) * (design.textScale || 1) * shrink;
    const words = design.caps && text.kind === 'headline' ? text.text.toUpperCase() : text.text;
    const pad = kind.button ? size * 0.9 : 0;
    ctx.font = fontCss(fontId, size);
    // Make a long word smaller rather than breaking it
    const longest = Math.max(...words.split(/\s+/).map((w) => ctx.measureText(w).width), 1);
    if (longest > width - pad * 2) {
      size *= Math.max(0.4, (width - pad * 2) / longest);
      ctx.font = fontCss(fontId, size);
    }
    const lines = wrap(ctx, words, width - pad * 2);
    const gap = index ? kind.gap * size : 0;
    const inner = lines.length * size * kind.line;
    const item = {
      text, kind, fontId, size, lines, pad, top: height + gap,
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
  const unit = Math.sqrt(W * H) / 100;
  const media = photo?.el || null;
  const where = { ...plan(design.layout, W / H, Boolean(media)) };
  if (design.place !== undefined && design.place !== null) where.anchor = design.place;
  if (design.align) where.align = design.align;
  const px = ([x, y, w, h]) => [x * W, y * H, w * W, h * H];

  ctx.save();
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, W, H);

  const area = where.photo && px(where.photo);
  const whole = area && where.photo[2] === 1 && where.photo[3] === 1;
  if (media && area) {
    const view = { zoom: (photo.zoom || 1) * (camera?.zoom || 1), x: Math.min(100, Math.max(0, (photo.x ?? 50) + (camera?.x || 0))), y: photo.y ?? 50 };
    ctx.save();
    if (where.arch) { archPath(ctx, area); ctx.clip(); } else { ctx.beginPath(); ctx.rect(...area); ctx.clip(); }
    cover(ctx, media, area, view);
    ctx.restore();
    if (where.frame) {
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = unit * 0.7;
      const out = unit * 1.4;
      ctx.strokeRect(area[0] - out, area[1] - out, area[2] + out * 2, area[3] + out * 2);
    }
    if (where.arch) { archPath(ctx, area); ctx.strokeStyle = palette.accent; ctx.lineWidth = unit * 0.5; ctx.stroke(); }
    const shade = (design.shade ?? 70) / 100;
    if (where.tint) { ctx.fillStyle = alpha(palette.background, 0.35 + shade * 0.6); ctx.fillRect(0, 0, W, H); }
    if (where.shade) {
      // Darker where the words are: low, high or in the middle
      const g = ctx.createLinearGradient(0, 0, 0, H);
      const strong = alpha(palette.background, shade * 1.25);
      const soft = alpha(palette.background, shade * 0.2);
      if (where.anchor > 0.7) [[0, soft], [0.35, alpha(palette.background, shade * 0.3)], [0.72, strong], [1, strong]].forEach((s) => g.addColorStop(...s));
      else if (where.anchor < 0.3) [[0, strong], [0.3, strong], [0.68, alpha(palette.background, shade * 0.3)], [1, soft]].forEach((s) => g.addColorStop(...s));
      else [[0, alpha(palette.background, shade * 0.4)], [0.5, alpha(palette.background, shade * 1.05)], [1, alpha(palette.background, shade * 0.4)]].forEach((s) => g.addColorStop(...s));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    if (whole) drawPattern(ctx, [0, 0, W, H], design.pattern, palette.accent, 0.16, t);
  } else if (area && !whole) {
    ctx.fillStyle = alpha(palette.accent, 0.18);
    if (where.arch) { archPath(ctx, area); ctx.fill(); } else ctx.fillRect(...area);
    drawPattern(ctx, area, design.pattern === 'none' ? 'none' : design.pattern || 'rangoli', palette.accent, 0.9, t);
  } else {
    drawPattern(ctx, [0, 0, W, H], design.pattern, palette.accent, 0.2, t);
  }

  if (where.border) {
    ctx.strokeStyle = palette.accent;
    [[3, 0.5], [4.6, 0.18]].forEach(([inset, line]) => {
      ctx.lineWidth = unit * line;
      ctx.strokeRect(unit * inset, unit * inset, W - unit * inset * 2, H - unit * inset * 2);
    });
  }

  // Words: shrink everything together until the column fits
  const [bx, by, bw, bh] = px(where.box);
  const texts = (design.texts || []).filter((x) => x.show !== false && x.text?.trim());
  let logoRoom = 0;
  const logo = design.logo?.el;
  if (logo) {
    const [lw, lh] = sizeOf(logo);
    const size = unit * 11 * (design.logo.scale || 1);
    const k = Math.min((size * 1.8) / lw, size / lh);
    const at = { left: [unit * 5.5, unit * 5.5], right: [W - unit * 5.5 - lw * k, unit * 5.5] }[design.logo.corner || 'right'];
    ctx.drawImage(logo, at[0], at[1], lw * k, lh * k);
    if (by < at[1] + lh * k && !(area && !whole)) logoRoom = at[1] + lh * k + unit * 2 - by;
  }
  const room = bh - logoRoom;
  let shrink = 1;
  let col = measure(ctx, texts, design, where, bw, unit, shrink);
  while (col.height > room && shrink > 0.3) {
    shrink *= 0.94;
    col = measure(ctx, texts, design, where, bw, unit, shrink);
  }

  const startY = by + logoRoom + (room - col.height) * where.anchor;
  const boxes = col.items.map((item, i) => {
    const { text, kind, size, lines, pad } = item;
    const left = where.align === 'center' ? bx + (bw - item.w) / 2 : where.align === 'right' ? bx + bw - item.w : bx;
    const x = Math.min(W - item.w * 0.3, Math.max(-item.w * 0.7, left + (text.dx || 0) * W));
    const y = Math.min(H - item.h * 0.5, Math.max(-item.h * 0.5, startY + item.top + (text.dy || 0) * H));
    const move = enter?.(i) || { alpha: 1, dy: 0, scale: 1 };
    if (move.alpha > 0) {
      ctx.save();
      ctx.globalAlpha = move.alpha;
      ctx.translate(x + item.w / 2, y + item.h / 2 + move.dy * unit);
      ctx.scale(move.scale, move.scale);
      ctx.translate(-item.w / 2, -item.h / 2);
      const color = text.color || (kind.tone === 'accent' ? palette.accent : palette.text);
      if (kind.button) {
        ctx.fillStyle = text.color || palette.accent;
        ctx.beginPath();
        ctx.roundRect(0, 0, item.w, item.h, size * 0.35);
        ctx.fill();
      }
      ctx.fillStyle = kind.button ? inkOn(text.color || palette.accent) : color;
      ctx.font = fontCss(item.fontId, size);
      ctx.textBaseline = 'middle';
      ctx.textAlign = where.align === 'left' ? 'left' : where.align;
      const tx = where.align === 'center' ? item.w / 2 : where.align === 'right' ? item.w - pad : pad;
      const top = kind.button ? size * 0.45 : 0;
      lines.forEach((line, n) => ctx.fillText(line, tx, top + (n + 0.5) * size * kind.line));
      ctx.restore();
    }
    return { id: text.id, x, y, w: item.w, h: item.h };
  });
  ctx.restore();
  return boxes;
}
