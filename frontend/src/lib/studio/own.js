// A person's own template: covers its old words, and gets it ready to draw on and to save
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const sizeOf = (el) => [el.naturalWidth || el.width, el.naturalHeight || el.height];

/** True when part of the design is see-through, so a photo can sit behind it. */
export function isSeeThrough(el) {
  const c = canvasOf(48, 48);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(el, 0, 0, 48, 48);
  const { data } = g.getImageData(0, 0, 48, 48);
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 40) clear += 1;
  return clear > 48 * 48 * 0.04;
}

/** How often the colour jumps along one edge. An edge that cuts through letters jumps a lot. */
function jumps(g, x, y, w, h) {
  const { data } = g.getImageData(x, y, w, h);
  let n = 0;
  for (let i = 8; i < data.length; i += 4) if (Math.abs(data[i] - data[i - 8]) + Math.abs(data[i + 1] - data[i - 7]) + Math.abs(data[i + 2] - data[i - 6]) > 60) n += 1;
  return n;
}

/** AI's box can cut through a letter. Moves each side out, a little at a time, until it is clear of the writing. */
function roomy(g, W, H, [x0, y0, x1, y1]) {
  const far = { x: Math.round(W * 0.12), y: Math.round(Math.min(H * 0.05, (y1 - y0) * 0.5)) };
  const side = (from, limit, step, count) => {
    let best = from;
    let least = count(from);
    for (let at = from + step; least > 1 && (step > 0 ? at <= limit : at >= limit); at += step) {
      const n = count(at);
      if (n < least) { least = n; best = at; }
    }
    return best;
  };
  const step = Math.max(1, Math.round(Math.min(W, H) / 400));
  const top = side(y0, Math.max(0, y0 - far.y), -step, (y) => jumps(g, x0, y, x1 - x0, 1));
  const bottom = side(y1, Math.min(H, y1 + far.y), step, (y) => jumps(g, x0, y - 1, x1 - x0, 1));
  const left = side(x0, Math.max(0, x0 - far.x), -step, (x) => jumps(g, x, top, 1, bottom - top));
  const right = side(x1, Math.min(W, x1 + far.x), step, (x) => jumps(g, x - 1, top, 1, bottom - top));
  return [left, top, right - left, bottom - top];
}

/**
 * Takes the writing out of one box. The colours around the box say what should be behind the letters,
 * so plain and softly shaded designs come out clean. Only pixels that stand out are painted over.
 */
function clean(g, W, H, [bx, by, bw, bh]) {
  const pad = Math.max(3, Math.round(Math.min(W, H) * 0.008));
  const [x0, y0, w, h] = roomy(g, W, H, [Math.max(0, Math.floor(bx * W) - pad), Math.max(0, Math.floor(by * H) - pad), Math.min(W, Math.ceil((bx + bw) * W) + pad), Math.min(H, Math.ceil((by + bh) * H) + pad)]);
  if (w < 4 || h < 4) return;
  const image = g.getImageData(x0, y0, w, h);
  const d = image.data;
  // Each edge as a smooth line of middle values, so one stray letter at the edge does not streak
  const edge = (length, at) => {
    const reach = Math.max(4, Math.round(length * 0.06));
    return Array.from({ length }, (_, i) => [0, 1, 2, 3].map((ch) => {
      const near = [];
      const step = Math.max(1, Math.round(reach / 6));
      for (let k = Math.max(0, i - reach); k <= Math.min(length - 1, i + reach); k += step) near.push(d[at(k) + ch], d[at(k, 1) + ch]);
      near.sort((a, b) => a - b);
      return near[near.length >> 1];
    }));
  };
  const at = (x, y) => (y * w + x) * 4;
  const top = edge(w, (i, n = 0) => at(i, n));
  const bottom = edge(w, (i, n = 0) => at(i, h - 1 - n));
  const left = edge(h, (i, n = 0) => at(n, i));
  const right = edge(h, (i, n = 0) => at(w - 1 - n, i));
  const behind = new Float32Array(w * h * 4);
  const marked = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const weights = [1 / (y + 1), 1 / (h - y), 1 / (x + 1), 1 / (w - x)];
      const sum = weights[0] + weights[1] + weights[2] + weights[3];
      let off = 0;
      for (let ch = 0; ch < 4; ch += 1) {
        const v = (top[x][ch] * weights[0] + bottom[x][ch] * weights[1] + left[y][ch] * weights[2] + right[y][ch] * weights[3]) / sum;
        behind[at(x, y) + ch] = v;
        off += Math.abs(d[at(x, y) + ch] - v);
      }
      if (off > 46) marked[y * w + x] = 1;
    }
  }
  const grow = Math.max(2, Math.round(Math.min(W, H) * 0.003));
  // Grow the marks sideways, then up and down, so soft letter edges go too
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const from = marked.slice();
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        for (let k = -grow; k <= grow && !marked[y * w + x]; k += 1) {
          const nx = x + dx * k;
          const ny = y + dy * k;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && from[ny * w + nx]) marked[y * w + x] = 1;
        }
      }
    }
  }
  for (let i = 0; i < marked.length; i += 1) if (marked[i]) for (let ch = 0; ch < 4; ch += 1) d[i * 4 + ch] = behind[i * 4 + ch];
  g.putImageData(image, x0, y0);
}

/** The template without the old words of every slot that asks for it. */
export function withoutWords(el, slots) {
  const boxes = slots.filter((s) => s.clean).map((s) => s.found || s.box);
  if (!boxes.length) return el;
  const [W, H] = sizeOf(el);
  const c = canvasOf(W, H);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(el, 0, 0);
  boxes.forEach((box) => clean(g, W, H, box));
  return c;
}

const SLOT = (id, box, line, more) => ({ id, kind: id, box, line, align: 'center', color: '', font: '', words: '', clean: false, ...more });
/** Places to start from when AI cannot read the design. */
export const plainSlots = () => [SLOT('headline', [0.1, 0.3, 0.8, 0.16], 0.08), SLOT('second', [0.15, 0.48, 0.7, 0.06], 0.045), SLOT('when', [0.15, 0.56, 0.7, 0.05], 0.035), SLOT('where', [0.15, 0.62, 0.7, 0.05], 0.03)];
/** What AI found, with a little more room, because new words are rarely as long as the old ones. */
export const fromAI = (slots) => slots.map((s) => {
  const extra = s.words ? Math.min(0.03, s.box[2] * 0.1) : 0;
  const x = Math.max(0.01, s.box[0] - (s.align === 'left' ? 0 : s.align === 'right' ? extra * 2 : extra));
  return { ...s, found: s.box, box: [x, s.box[1], Math.min(0.99 - x, s.box[2] + extra * 2), s.box[3]], clean: Boolean(s.words) };
});

/** A data URL small enough to send. Keeps see-through parts when `clear` is set. */
export function toDataUrl(el, { side, maxBytes, clear = false }) {
  const [W, H] = sizeOf(el);
  let k = Math.min(1, side / Math.max(W, H));
  for (let round = 0; round < 8; round += 1) {
    const c = canvasOf(W * k, H * k);
    const g = c.getContext('2d');
    if (!clear) { g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(el, 0, 0, c.width, c.height);
    // Safari cannot write WebP and gives a PNG instead, which also keeps see-through parts
    const url = clear ? c.toDataURL('image/webp', 0.88) : c.toDataURL('image/jpeg', 0.88);
    if (url.length * 0.75 < maxBytes) return url;
    k *= 0.8;
  }
  throw new Error('This picture is too detailed to save. Please use a smaller one.');
}
