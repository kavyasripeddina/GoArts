// Drawings for posters and reels, made with code so they suit any size and colour.
// Each one gets c = { bg, ink, accent, a, b }, `rnd()` (the same numbers for the same seed) and the time t.
import { mix } from './color.js';

const PI = Math.PI;
const TAU = PI * 2;
export const random = (seed) => {
  let s = (seed || 1) * 2654435761 >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
};
const between = (rnd, lo, hi) => lo + rnd() * (hi - lo);
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const disc = (ctx, x, y, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };

/** A soft, uneven shape, like paper cut by hand. */
function blob(ctx, x, y, r, rnd, points = 7, rough = 0.28) {
  const p = Array.from({ length: points }, (_, i) => {
    const k = r * (1 - rough + rnd() * rough * 2);
    return [x + Math.cos((i / points) * TAU) * k, y + Math.sin((i / points) * TAU) * k];
  });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  ctx.beginPath();
  ctx.moveTo(...mid(p[points - 1], p[0]));
  p.forEach((q, i) => ctx.quadraticCurveTo(...q, ...mid(q, p[(i + 1) % points])));
  ctx.closePath();
}

function leaf(ctx, length, width, fill, vein) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(length * 0.25, -width, length * 0.75, -width * 0.8, length, 0);
  ctx.bezierCurveTo(length * 0.75, width * 0.8, length * 0.25, width, 0, 0);
  ctx.fill();
  if (vein) { ctx.strokeStyle = vein; ctx.lineWidth = width * 0.07; ctx.beginPath(); ctx.moveTo(length * 0.06, 0); ctx.lineTo(length * 0.9, 0); ctx.stroke(); }
}
function branch(ctx, length, U, colours, rnd) {
  const n = 7;
  const bend = between(rnd, -0.18, 0.18);
  ctx.save();
  ctx.strokeStyle = colours[0];
  ctx.lineWidth = U * 0.35;
  for (let i = 0; i < n; i += 1) {
    const step = length / n;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(step, 0); ctx.stroke();
    ctx.translate(step, 0);
    ctx.rotate(bend / 2);
    const size = length * 0.34 * (1 - (i / n) * 0.55);
    for (const side of [-1, 1]) { ctx.save(); ctx.rotate(side * between(rnd, 0.6, 0.95)); leaf(ctx, size, size * 0.25, colours[(i + (side > 0 ? 1 : 0)) % colours.length], mix(colours[0], '#FFFFFF', 0.25)); ctx.restore(); }
  }
  leaf(ctx, length * 0.2, length * 0.05, colours[1]);
  ctx.restore();
}
function flower(ctx, r, petals, fill, heart, rnd) {
  const turn = rnd() * TAU;
  for (let ring = 0; ring < 2; ring += 1) {
    for (let i = 0; i < petals; i += 1) {
      ctx.save();
      ctx.rotate(turn + ((i + ring * 0.5) / petals) * TAU);
      ctx.fillStyle = ring ? mix(fill, '#FFFFFF', 0.22) : fill;
      ctx.beginPath();
      ctx.ellipse(r * (ring ? 0.38 : 0.58), 0, r * (ring ? 0.34 : 0.44), r * (ring ? 0.19 : 0.27), 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
  disc(ctx, 0, 0, r * 0.2, heart);
}
/** A string between two points that hangs down, and points along it. */
function hang(ctx, x1, y1, x2, y2, drop, n) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + drop * 2, x2, y2);
  ctx.stroke();
  return Array.from({ length: n }, (_, i) => {
    const k = (i + 0.5) / n;
    const q = 1 - k;
    return [q * q * x1 + 2 * q * k * ((x1 + x2) / 2) + k * k * x2, q * q * y1 + 2 * q * k * ((y1 + y2) / 2 + drop * 2) + k * k * y2, Math.atan2((1 - 2 * k) * drop * 4 + (y2 - y1), x2 - x1)];
  });
}

const DRAW = {
  balloons(ctx, W, H, U, c, rnd, t) {
    const colours = [c.accent, c.a, c.b];
    const spots = [[0.1, 0.13], [0.27, 0.07], [0.9, 0.11], [0.74, 0.05], [0.02, 0.3], [0.98, 0.29], [0.5, 0.03], [0.14, 0.25], [0.87, 0.22]];
    spots.forEach(([px, py], i) => {
      const r = U * between(rnd, 6, 9);
      const x = W * px + between(rnd, -2, 2) * U;
      const y = H * py + between(rnd, -1, 3) * U + Math.sin(t * 1.2 + i * 1.9) * U * 0.9;
      const fill = colours[i % 3];
      ctx.strokeStyle = mix(c.bg, c.ink, 0.35);
      ctx.lineWidth = U * 0.14;
      ctx.beginPath(); ctx.moveTo(x, y + r * 1.25); ctx.bezierCurveTo(x - r * 0.4, y + r * 2, x + r * 0.5, y + r * 2.6, x, y + r * 3.4); ctx.stroke();
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.2, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, y + r * 1.15); ctx.lineTo(x - r * 0.14, y + r * 1.35); ctx.lineTo(x + r * 0.14, y + r * 1.35); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(x - r * 0.38, y - r * 0.5, r * 0.14, r * 0.3, 0.5, 0, TAU); ctx.fill();
    });
  },
  bunting(ctx, W, H, U, c, rnd, t) {
    const colours = [c.accent, c.a, c.b];
    [[-0.05, 0.02, 0.62, 0.05, 4.5], [0.45, 0.02, 1.05, 0.0, 6], [-0.05, 0.13, 1.05, 0.1, 6]].forEach(([x1, y1, x2, y2, drop], row) => {
      ctx.strokeStyle = mix(c.bg, c.ink, 0.5);
      ctx.lineWidth = U * 0.25;
      const n = Math.round(((x2 - x1) * W) / (U * 8));
      hang(ctx, W * x1, H * y1, W * x2, H * y2, U * drop, n).forEach(([x, y, angle], i) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle + Math.sin(t * 2 + i + row) * 0.08);
        ctx.fillStyle = colours[(i + row) % 3];
        ctx.beginPath(); ctx.moveTo(-U * 3, 0); ctx.lineTo(U * 3, 0); ctx.lineTo(0, U * 7); ctx.fill();
        ctx.restore();
      });
    });
  },
  lights(ctx, W, H, U, c, rnd, t) {
    [[-0.05, 0.03, 0.55, 0.1, 5], [0.45, 0.08, 1.05, 0.02, 6], [-0.05, 0.19, 1.05, 0.16, 5]].forEach(([x1, y1, x2, y2, drop], row) => {
      ctx.strokeStyle = mix(c.bg, c.ink, 0.45);
      ctx.lineWidth = U * 0.2;
      hang(ctx, W * x1, H * y1, W * x2, H * y2, U * drop, Math.round(((x2 - x1) * W) / (U * 9))).forEach(([x, y], i) => {
        const glow = 0.7 + 0.3 * Math.sin(t * 2.4 + i * 1.3 + row);
        const light = [c.accent, c.a][(i + row) % 2];
        const g = ctx.createRadialGradient(x, y + U * 2, 0, x, y + U * 2, U * 6);
        g.addColorStop(0, `${light}88`); g.addColorStop(1, `${light}00`);
        ctx.save();
        ctx.globalAlpha *= glow;
        ctx.fillStyle = g; ctx.fillRect(x - U * 6, y - U * 4, U * 12, U * 12);
        ctx.restore();
        ctx.fillStyle = mix(c.bg, c.ink, 0.45); ctx.fillRect(x - U * 0.45, y - U * 0.2, U * 0.9, U * 1);
        ctx.fillStyle = mix(light, '#FFFFFF', 0.35); ctx.beginPath(); ctx.ellipse(x, y + U * 2, U * 1.1, U * 1.5, 0, 0, TAU); ctx.fill();
      });
    });
  },
  leaves(ctx, W, H, U, c, rnd, t) {
    const greens = [c.b, c.a, c.accent];
    [[0, 0, 0.75, 46], [0.02, 0.02, 0.25, 36], [-0.01, 0.03, 1.25, 34], [1, 1, PI + 0.75, 48], [0.98, 0.99, PI + 0.25, 36], [1.01, 0.97, PI + 1.2, 36]].forEach(([x, y, angle, size], i) => {
      ctx.save();
      ctx.translate(W * x, H * y);
      ctx.rotate(angle + between(rnd, -0.12, 0.12) + Math.sin(t * 0.9 + i) * 0.015);
      branch(ctx, U * size * 0.74, U, i % 2 ? [greens[1], greens[0]] : [greens[0], greens[1], greens[2]].slice(0, 2), rnd);
      ctx.restore();
    });
  },
  flowers(ctx, W, H, U, c, rnd, t) {
    const colours = [c.accent, c.a, c.b];
    const spots = [[0.03, 0.03, 15], [0.2, 0.0, 10], [0.0, 0.15, 10], [0.13, 0.1, 7], [0.98, 0.98, 16], [0.8, 1.0, 11], [1.0, 0.85, 11], [0.87, 0.9, 7], [0.32, 0.02, 6], [0.69, 0.98, 6]];
    [[0.1, 0.05, 0.5], [0.03, 0.12, 1.1], [0.9, 0.96, PI + 0.4], [0.97, 0.88, PI + 1.1]].forEach(([x, y, a]) => {
      ctx.save(); ctx.translate(W * x, H * y); ctx.rotate(a); branch(ctx, U * 23, U, [mix(c.b, c.ink, 0.2), c.b], rnd); ctx.restore();
    });
    spots.forEach(([x, y, r], i) => {
      ctx.save();
      ctx.translate(W * x, H * y);
      ctx.rotate(Math.sin(t * 0.8 + i) * 0.05);
      flower(ctx, U * r, 7 + (i % 3), colours[(i + Math.floor(i / 4)) % 2], i % 2 ? c.bg : mix(colours[(i + 1) % 2], c.ink, 0.25), rnd);
      ctx.restore();
    });
  },
  hills(ctx, W, H, U, c, rnd, t) {
    disc(ctx, W * between(rnd, 0.3, 0.7), H * 0.64 - Math.min(2, t * 0.3) * U, U * 15, c.accent);
    [[0.7, c.a], [0.79, c.b], [0.89, mix(c.b, c.ink, 0.35)]].forEach(([y, fill], i) => {
      const shift = rnd() * TAU;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= 40; x += 1) ctx.lineTo((W * x) / 40, H * y + Math.sin((x / 40) * (4 + i * 1.6) + shift) * U * 5 + Math.sin((x / 40) * 11 + shift * 2) * U * 1.1);
      ctx.lineTo(W, H);
      ctx.fill();
    });
    ctx.strokeStyle = mix(c.b, c.ink, 0.6);
    ctx.lineWidth = U * 0.35;
    for (let i = 0; i < 4; i += 1) {
      const x = W * between(rnd, 0.1, 0.9) + t * U * 1.2;
      const y = H * between(rnd, 0.5, 0.57);
      ctx.beginPath(); ctx.moveTo(x - U * 2, y - U * 0.8); ctx.quadraticCurveTo(x - U, y - U * 1.4, x, y); ctx.quadraticCurveTo(x + U, y - U * 1.4, x + U * 2, y - U * 0.8); ctx.stroke();
    }
  },
  marigold(ctx, W, H, U, c, rnd, t) {
    const bead = (x, y, r, fill) => {
      disc(ctx, x, y, r, mix(fill, '#000000', 0.12));
      for (let i = 0; i < 9; i += 1) disc(ctx, x + Math.cos((i / 9) * TAU) * r * 0.62, y + Math.sin((i / 9) * TAU) * r * 0.62, r * 0.4, fill);
      disc(ctx, x, y, r * 0.5, mix(fill, '#FFFFFF', 0.22));
    };
    const n = Math.max(7, Math.round(W / (U * 12)));
    for (let i = 0; i <= n; i += 1) {
      const x = (W * i) / n;
      const edge = Math.abs(i / n - 0.5) * 2;
      const count = Math.round(4 + edge ** 1.6 * 11 + (i % 2) * 2);
      const sway = Math.sin(t * 1.1 + i) * U * 0.5;
      for (let k = 0; k < count; k += 1) bead(x + (sway * k) / count, U * (1 + k * 3.5), U * 2.05, k % 4 === 3 ? c.a : c.accent);
      ctx.save(); ctx.translate(x + sway, U * (0.6 + count * 3.5)); ctx.rotate(PI / 2); leaf(ctx, U * 5, U * 1.5, c.b, mix(c.b, '#FFFFFF', 0.3)); ctx.restore();
    }
  },
  lamps(ctx, W, H, U, c, rnd, t) {
    const n = Math.max(4, Math.round(W / (U * 21)));
    for (let row = 0; row < 2; row += 1) {
      for (let i = 0; i < n + row; i += 1) {
        const r = U * (row ? 8 : 5.6);
        const x = (W * (i + (row ? 0 : 0.5))) / n;
        const y = H - U * (row ? 7 : 17);
        const flick = 1 + Math.sin(t * 9 + i * 2.1 + row) * 0.06;
        const g = ctx.createRadialGradient(x, y - r * 0.9, 0, x, y - r * 0.9, r * 2.6);
        g.addColorStop(0, `${c.accent}99`); g.addColorStop(1, `${c.accent}00`);
        ctx.fillStyle = g; ctx.fillRect(x - r * 2.6, y - r * 3.5, r * 5.2, r * 5.2);
        ctx.fillStyle = c.accent; ctx.beginPath(); ctx.moveTo(x, y - r * 1.65 * flick); ctx.bezierCurveTo(x + r * 0.5, y - r * 0.8, x + r * 0.3, y - r * 0.25, x, y - r * 0.2); ctx.bezierCurveTo(x - r * 0.3, y - r * 0.25, x - r * 0.5, y - r * 0.8, x, y - r * 1.65 * flick); ctx.fill();
        ctx.fillStyle = '#FFF6D8'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.52, r * 0.13, r * 0.3, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = row ? c.a : c.b; ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.28); ctx.quadraticCurveTo(x, y + r * 0.05, x + r, y - r * 0.28); ctx.bezierCurveTo(x + r * 0.8, y + r * 0.75, x - r * 0.8, y + r * 0.75, x - r, y - r * 0.28); ctx.fill();
        for (let d = -2; d <= 2; d += 1) disc(ctx, x + d * r * 0.3, y + r * (0.22 - Math.abs(d) * 0.04), r * 0.07, c.accent);
      }
    }
  },
  splash(ctx, W, H, U, c, rnd, t) {
    const colours = [c.accent, c.a, c.b];
    [[0.08, 0.08, 22], [0.9, 0.05, 18], [0.98, 0.25, 12], [0.04, 0.93, 18], [0.95, 0.94, 23], [0.5, 1.0, 13], [0.0, 0.3, 8]].forEach(([px, py, r], i) => {
      const grow = 1 + Math.sin(t * 0.9 + i) * 0.03;
      ctx.fillStyle = colours[i % 3];
      ctx.save(); ctx.globalAlpha *= 0.92; blob(ctx, W * px, H * py, U * r * grow, rnd, 11, 0.38); ctx.fill(); ctx.restore();
      for (let k = 0; k < 16; k += 1) {
        const angle = rnd() * TAU;
        const far = U * r * between(rnd, 1.1, 1.9);
        disc(ctx, W * px + Math.cos(angle) * far, H * py + Math.sin(angle) * far, U * between(rnd, 0.25, 1.5), colours[i % 3]);
      }
    });
  },
  kites(ctx, W, H, U, c, rnd, t) {
    [[0.2, 0.15, 11, -0.3], [0.74, 0.1, 15, 0.35], [0.9, 0.31, 7, 0.15], [0.44, 0.06, 6, -0.1], [0.06, 0.33, 6, 0.3]].forEach(([px, py, s, a], i) => {
      const r = U * s;
      ctx.save();
      ctx.translate(W * px + Math.sin(t * 0.8 + i) * U * 1.5, H * py + Math.cos(t * 0.7 + i * 2) * U);
      ctx.rotate(a + Math.sin(t + i) * 0.06);
      const [main, other] = [[c.accent, c.a], [c.a, c.b], [c.b, c.accent]][i % 3];
      ctx.strokeStyle = mix(c.bg, c.ink, 0.4); ctx.lineWidth = U * 0.15;
      ctx.beginPath(); ctx.moveTo(0, r); ctx.bezierCurveTo(-r * 0.5, r * 2, r * 0.6, r * 2.6, -r * 0.2, r * 4); ctx.stroke();
      ctx.fillStyle = main; ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.85, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.85, 0); ctx.fill();
      ctx.fillStyle = other; ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.85, 0); ctx.lineTo(0, 0); ctx.fill(); ctx.beginPath(); ctx.moveTo(0, r); ctx.lineTo(-r * 0.85, 0); ctx.lineTo(0, 0); ctx.fill();
      ctx.fillStyle = other; ctx.beginPath(); ctx.moveTo(0, r * 0.9); ctx.lineTo(r * 0.28, r * 1.4); ctx.lineTo(-r * 0.28, r * 1.4); ctx.fill();
      ctx.restore();
    });
  },
  city(ctx, W, H, U, c, rnd, t) {
    for (let layer = 0; layer < 2; layer += 1) {
      let x = -U * 3;
      while (x < W) {
        const w = U * between(rnd, 6, 13);
        const h = U * Math.min(1, H / (U * 105)) * (layer ? between(rnd, 10, 30) : between(rnd, 24, 48));
        ctx.fillStyle = layer ? c.b : c.a;
        ctx.fillRect(x, H - h, w, h);
        if (rnd() > 0.55) { ctx.beginPath(); ctx.moveTo(x, H - h); ctx.lineTo(x + w / 2, H - h - U * 5); ctx.lineTo(x + w, H - h); ctx.fill(); }
        if (layer) {
          for (let wy = H - h + U * 2; wy < H - U * 2; wy += U * 3.2) {
            for (let wx = x + U * 1.5; wx < x + w - U * 1.8; wx += U * 2.7) if (rnd() > 0.45) { ctx.fillStyle = Math.sin(t * 0.7 + wx + wy) > -0.9 ? c.accent : c.a; ctx.fillRect(wx, wy, U * 1.2, U * 1.6); }
          }
        }
        x += w + U * (layer ? 0.5 : 0);
      }
    }
  },
  rays(ctx, W, H, U, c, rnd, t) {
    const cx = W * 0.5;
    const cy = H * between(rnd, 0.3, 0.42);
    const n = 14 + Math.floor(rnd() * 4) * 2;
    const far = Math.hypot(W, H);
    for (let i = 0; i < n; i += 1) {
      const a = ((i + t * 0.12) / n) * TAU;
      ctx.fillStyle = mix(c.bg, i % 2 ? c.a : c.b, i % 2 ? 0.34 : 0.1);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far); ctx.lineTo(cx + Math.cos(a + TAU / n) * far, cy + Math.sin(a + TAU / n) * far); ctx.fill();
    }
  },
  record(ctx, W, H, U, c, rnd, t) {
    const r = Math.min(W * 0.52, H * 0.42);
    ctx.save();
    ctx.translate(W * pick(rnd, [0.5, 0.72, 0.28]), H * 0.99);
    disc(ctx, 0, 0, r, mix(c.ink, c.bg, 0.08) === c.ink ? c.ink : '#17141F');
    for (let k = 0.42; k < 0.98; k += 0.05) { ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = U * 0.18; ctx.beginPath(); ctx.arc(0, 0, r * k, 0, TAU); ctx.stroke(); }
    ctx.rotate(t * 1.6);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    for (const a of [0.3, 0.3 + PI]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 0.97, a, a + 0.4); ctx.fill(); }
    disc(ctx, 0, 0, r * 0.35, c.accent);
    ctx.fillStyle = c.a; ctx.beginPath(); ctx.arc(0, 0, r * 0.35, 0, PI); ctx.fill();
    disc(ctx, 0, 0, r * 0.05, c.bg);
    ctx.restore();
  },
  cutouts(ctx, W, H, U, c, rnd, t) {
    const colours = [c.accent, c.a, c.b];
    [[0.02, 0.05, 20], [0.95, 0.12, 17], [0.06, 0.95, 21], [0.97, 0.9, 19], [0.6, 0.0, 10], [0.45, 1.0, 11]].forEach(([x, y, r], i) => {
      ctx.fillStyle = colours[i % 3];
      blob(ctx, W * x + Math.sin(t * 0.6 + i) * U * 0.6, H * y, U * r, rnd, 6, 0.3);
      ctx.fill();
    });
    [[0.1, 0.1, 0.5], [0.89, 0.15, 2.4], [0.13, 0.9, -0.7], [0.9, 0.86, -2.3]].forEach(([x, y, a], i) => {
      ctx.save();
      ctx.translate(W * x, H * y);
      ctx.rotate(a + Math.sin(t + i) * 0.04);
      // Seaweed-like leaves with rounded fingers
      ctx.fillStyle = [c.bg, c.b, c.a, c.bg][i];
      for (let k = 0; k < 5; k += 1) for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(U * (k * 2.9 - 5), s * U * (3.6 - k * 0.5), U * 3.5 * (1 - k * 0.12), U * 1.1, s * 1.05, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(U * 0.5, 0, U * 8.5, U * 1.1, 0, 0, TAU); ctx.fill();
      ctx.restore();
    });
  },
  waves(ctx, W, H, U, c, rnd, t) {
    const colours = [c.b, c.a, c.accent];
    const shift = rnd() * TAU;
    for (let i = 0; i < 9; i += 1) {
      ctx.fillStyle = colours[i % 3];
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= 50; x += 1) {
        const k = x / 50;
        ctx.lineTo(W * k, H * (0.62 + i * 0.045) + Math.sin(k * 5 + shift + t * 0.8 + i * 0.22) * U * 7 + Math.sin(k * 9 - shift + i * 0.35) * U * 2.4);
      }
      ctx.lineTo(W, H);
      ctx.fill();
    }
  },
  mic(ctx, W, H, U, c, rnd, t) {
    const x = W * 0.74;
    const y = H * 0.24;
    const s = U * 1.15;
    ctx.fillStyle = mix(c.bg, c.a, 0.3);
    ctx.beginPath(); ctx.moveTo(x - s * 4, -s); ctx.lineTo(x + s * 4, -s); ctx.lineTo(x + s * (34 + Math.sin(t) * 3), H); ctx.lineTo(x - s * (30 - Math.sin(t) * 3), H); ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.32 + Math.sin(t * 1.4) * 0.03);
    ctx.fillStyle = '#26232E'; ctx.beginPath(); ctx.moveTo(-s * 4.4, s * 7); ctx.lineTo(s * 4.4, s * 7); ctx.lineTo(s * 2.6, s * 38); ctx.lineTo(-s * 2.6, s * 38); ctx.fill();
    ctx.fillStyle = c.accent; ctx.fillRect(-s * 5.6, s * 4.6, s * 11.2, s * 2.8);
    disc(ctx, 0, -s * 2, s * 8.4, '#C9CBD3');
    ctx.save(); ctx.beginPath(); ctx.arc(0, -s * 2, s * 8.4, 0, TAU); ctx.clip();
    ctx.strokeStyle = '#8D909C'; ctx.lineWidth = s * 0.35;
    for (let k = -10; k <= 10; k += 1) { ctx.beginPath(); ctx.moveTo(k * s * 1.7 - s * 10, -s * 12); ctx.lineTo(k * s * 1.7 + s * 10, s * 8); ctx.moveTo(k * s * 1.7 + s * 10, -s * 12); ctx.lineTo(k * s * 1.7 - s * 10, s * 8); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-s * 3, -s * 5, s * 1.5, s * 2.8, 0.6, 0, TAU); ctx.fill();
    ctx.restore();
  },
  halftone(ctx, W, H, U, c, rnd, t) {
    const gap = U * 3.3;
    const corner = rnd() > 0.5;
    ctx.fillStyle = c.a;
    for (let y = 0; y * gap < H + gap; y += 1) {
      for (let x = 0; x * gap < W + gap; x += 1) {
        const px = x * gap + (y % 2 ? gap / 2 : 0);
        const py = y * gap;
        const far = Math.hypot((corner ? W - px : px) / W, py / H) + Math.sin(t + x * 0.3) * 0.02;
        const r = gap * 0.62 * Math.max(0, 1 - far * 1.35);
        if (r > U * 0.12) { ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill(); }
      }
    }
  },
  blocks(ctx, W, H, U, c, rnd, t) {
    const n = Math.max(4, Math.round(W / (U * 20)));
    const s = W / n;
    const rows = Math.max(2, Math.round((H * 0.4) / s));
    const colours = [c.accent, c.a, c.b, c.ink];
    for (let row = 0; row < rows; row += 1) {
      for (let i = 0; i < n; i += 1) {
        const back = pick(rnd, colours);
        const front = pick(rnd, colours.filter((x) => x !== back));
        const kind = Math.floor(rnd() * 5);
        const turn = Math.floor(rnd() * 4);
        ctx.save();
        ctx.translate(s * (i + 0.5), H - s * (row + 0.5));
        ctx.fillStyle = back; ctx.fillRect(-s / 2 - 0.5, -s / 2 - 0.5, s + 1, s + 1);
        ctx.rotate((turn * PI) / 2);
        ctx.fillStyle = front; ctx.beginPath();
        if (kind === 0) ctx.arc(0, 0, s * 0.36 * (1 + Math.sin(t * 1.5 + i + row) * 0.05), 0, TAU);
        else if (kind === 1) { ctx.moveTo(-s / 2, -s / 2); ctx.arc(-s / 2, -s / 2, s, 0, PI / 2); }
        else if (kind === 2) { ctx.moveTo(-s / 2, s / 2); ctx.lineTo(s / 2, s / 2); ctx.lineTo(-s / 2, -s / 2); }
        else if (kind === 3) ctx.arc(0, s / 2, s / 2, PI, 0);
        else for (let k = 0; k < 3; k += 1) ctx.rect(-s / 2, -s / 2 + (k * s) / 3, s, s / 6);
        ctx.fill();
        ctx.restore();
      }
    }
  },
  night(ctx, W, H, U, c, rnd, t) {
    for (let i = 0; i < 90; i += 1) {
      const [x, y, r] = [rnd() * W, rnd() ** 1.5 * H, U * between(rnd, 0.12, 0.45)];
      ctx.save(); ctx.globalAlpha *= 0.45 + 0.55 * Math.abs(Math.sin(t * 1.3 + i)); disc(ctx, x, y, r, i % 4 ? c.ink : c.accent); ctx.restore();
    }
    const [mx, my, r] = [W * (rnd() > 0.5 ? 0.86 : 0.14), H * 0.15, U * 10];
    disc(ctx, mx, my, r, c.accent);
    disc(ctx, mx + r * 0.42, my - r * 0.2, r * 0.86, c.bg);
    ctx.fillStyle = c.b;
    for (let i = 0; i < 9; i += 1) { ctx.beginPath(); ctx.ellipse((W * i) / 8, H + U, U * between(rnd, 9, 15), U * between(rnd, 5, 10), 0, 0, TAU); ctx.fill(); }
  },
  crowd(ctx, W, H, U, c, rnd, t) {
    for (let row = 0; row < 3; row += 1) {
      const fill = [c.a, c.b, mix(c.b, '#000000', 0.45)][row];
      const n = Math.round(W / (U * (11 + row * 2)));
      ctx.fillStyle = fill; ctx.strokeStyle = fill; ctx.lineCap = 'round';
      for (let i = -1; i <= n; i += 1) {
        const r = U * (3 + row * 0.7);
        const x = (W * (i + 0.5 + between(rnd, -0.25, 0.25))) / n;
        const jump = Math.abs(Math.sin(t * 4 + i * 1.3 + row)) * U * 1.2;
        const y = H - U * (23 - row * 8.5) + between(rnd, -1.5, 1.5) * U - jump;
        disc(ctx, x, y, r, fill);
        ctx.beginPath(); ctx.ellipse(x, y + r * 3.2, r * 1.9, r * 2.3, 0, 0, TAU); ctx.fill(); ctx.fillRect(x - r * 1.9, y + r * 3, r * 3.8, H);
        const arms = rnd();
        ctx.lineWidth = r * 0.72;
        if (arms > 0.3) { ctx.beginPath(); ctx.moveTo(x - r * 1.4, y + r * 2); ctx.lineTo(x - r * 1.9, y - r * 0.6); ctx.lineTo(x - r * 1.3, y - r * 3); ctx.stroke(); }
        if (arms > 0.55) { ctx.beginPath(); ctx.moveTo(x + r * 1.4, y + r * 2); ctx.lineTo(x + r * 2, y - r * 0.4); ctx.lineTo(x + r * 1.5, y - r * 2.8); ctx.stroke(); }
      }
    }
  },
  piano(ctx, W, H, U, c, rnd, t) {
    const n = Math.max(7, Math.round(W / (U * 10)));
    const w = W / n;
    const top = H * 0.72;
    const press = Math.floor(t * 3) % n;
    for (let i = 0; i < n; i += 1) { ctx.fillStyle = Math.floor(t) && i === press ? c.accent : '#FBF8F2'; ctx.fillRect(i * w, top, w - U * 0.25, H - top); }
    const first = Math.floor(rnd() * 7);
    for (let i = 0; i < n; i += 1) if (![2, 6].includes((i + first) % 7)) { ctx.fillStyle = '#1B1822'; ctx.fillRect((i + 1) * w - w * 0.3, top, w * 0.58, (H - top) * 0.6); }
    ctx.fillStyle = c.accent; ctx.fillRect(0, top - U * 1.4, W, U * 1.4);
  },
  gifts(ctx, W, H, U, c, rnd) {
    const colours = [c.accent, c.a, c.b];
    let x = -U * 4;
    let i = 0;
    while (x < W) {
      const w = U * between(rnd, 13, 22);
      const h = U * between(rnd, 11, 25);
      const main = colours[i % 3];
      const ribbon = colours[(i + 1) % 3];
      const y = H - h;
      ctx.fillStyle = main; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = mix(main, '#000000', 0.12); ctx.fillRect(x - U * 0.6, y, w + U * 1.2, U * 3);
      ctx.fillStyle = ribbon; ctx.fillRect(x + w / 2 - U, y, U * 2, h);
      ctx.strokeStyle = ribbon; ctx.lineWidth = U * 1;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + w / 2 + s * U * 2.6, y - U * 1.8, U * 2.6, U * 1.5, s * 0.5, 0, TAU); ctx.stroke(); }
      x += w + U * 1.5;
      i += 1;
    }
  },
  drums(ctx, W, H, U, c, rnd, t) {
    const drum = (x, y, s, tilt, hit) => {
      ctx.save();
      ctx.translate(x, y + Math.abs(Math.sin(t * 5 + hit)) * U * 0.6);
      ctx.rotate(tilt);
      ctx.fillStyle = c.accent; ctx.beginPath(); ctx.moveTo(-s * 1.5, -s); ctx.quadraticCurveTo(0, -s * 1.45, s * 1.5, -s); ctx.lineTo(s * 1.5, s); ctx.quadraticCurveTo(0, s * 1.45, -s * 1.5, s); ctx.fill();
      ctx.strokeStyle = c.ink; ctx.lineWidth = s * 0.07;
      for (let i = 0; i < 6; i += 1) { const a = -s * 1.45 + i * s * 0.48; ctx.beginPath(); ctx.moveTo(a, -s * 1.1); ctx.lineTo(a + s * 0.24, s * 1.1); ctx.lineTo(a + s * 0.48, -s * 1.1); ctx.stroke(); }
      for (const side of [-1, 1]) { ctx.fillStyle = c.a; ctx.beginPath(); ctx.ellipse(side * s * 1.5, 0, s * 0.38, s * 1.08, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#FBF3E2'; ctx.beginPath(); ctx.ellipse(side * s * 1.5, 0, s * 0.27, s * 0.86, 0, 0, TAU); ctx.fill(); disc(ctx, side * s * 1.5, 0, s * 0.18, c.b); }
      ctx.restore();
    };
    drum(W * 0.25, H - U * 13, U * 10, -0.22, 0);
    drum(W * 0.76, H - U * 11, U * 8.5, 0.2, 1.5);
    for (let i = 0; i < 26; i += 1) disc(ctx, rnd() * W, H - U * between(rnd, 3, 38) - Math.abs(Math.sin(t * 2 + i)) * U, U * between(rnd, 0.4, 1.1), pick(rnd, [c.accent, c.a, c.b]));
  },
  border(ctx, W, H, U, c, rnd) {
    // Hand-printed cloth: a row of triangles and dots around the edge
    const s = U * 5;
    const kind = Math.floor(rnd() * 3);
    const edge = (length, draw) => { const n = Math.round(length / s); for (let i = 0; i < n; i += 1) draw((length / n) * (i + 0.5), length / n); };
    [[0, 0, 0, W], [W, 0, PI / 2, H], [W, H, PI, W], [0, H, -PI / 2, H]].forEach(([x, y, a, length]) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = c.b; ctx.fillRect(0, 0, length, U * 1.6);
      edge(length, (at, w) => {
        ctx.fillStyle = c.accent; ctx.beginPath();
        if (kind === 0) { ctx.moveTo(at - w / 2, U * 2.2); ctx.lineTo(at + w / 2, U * 2.2); ctx.lineTo(at, U * 6); }
        else if (kind === 1) ctx.arc(at, U * 2.2, w * 0.48, 0, PI);
        else { ctx.moveTo(at, U * 2); ctx.lineTo(at + w * 0.42, U * 4.2); ctx.lineTo(at, U * 6.4); ctx.lineTo(at - w * 0.42, U * 4.2); }
        ctx.fill();
        disc(ctx, at, U * (kind === 2 ? 4.2 : 3.6), U * 0.6, c.bg);
        disc(ctx, at, U * 7.8, U * 0.5, c.a);
      });
      ctx.restore();
    });
  },
};

export const ARTS = [
  { id: 'none', label: 'No drawing' },
  { id: 'balloons', label: 'Balloons' }, { id: 'bunting', label: 'Flags' }, { id: 'lights', label: 'String lights' }, { id: 'gifts', label: 'Gifts' },
  { id: 'leaves', label: 'Leaves' }, { id: 'flowers', label: 'Flowers' }, { id: 'hills', label: 'Hills and sun' }, { id: 'night', label: 'Night sky' },
  { id: 'marigold', label: 'Marigolds' }, { id: 'lamps', label: 'Lamps' }, { id: 'splash', label: 'Colour splash' }, { id: 'kites', label: 'Kites' }, { id: 'drums', label: 'Drums' }, { id: 'border', label: 'Printed border' },
  { id: 'crowd', label: 'Crowd' }, { id: 'record', label: 'Record' }, { id: 'mic', label: 'Microphone' }, { id: 'piano', label: 'Piano' }, { id: 'rays', label: 'Rays' }, { id: 'halftone', label: 'Dots' },
  { id: 'city', label: 'City' }, { id: 'blocks', label: 'Shapes' }, { id: 'waves', label: 'Waves' }, { id: 'cutouts', label: 'Paper cut-outs' },
];

export function drawArt(ctx, W, H, id, colours, { seed = 1, t = 0, strength = 1 } = {}) {
  if (!DRAW[id]) return;
  ctx.save();
  ctx.globalAlpha *= strength;
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  DRAW[id](ctx, W, H, Math.sqrt(W * H) / 100, colours, random(seed), t);
  ctx.restore();
}

let grain;
/** A light paper feel over the whole design. */
export function drawPaper(ctx, W, H) {
  if (!grain) {
    grain = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    const g = grain.getContext('2d');
    const data = g.createImageData(256, 256);
    const rnd = random(7);
    for (let i = 0; i < data.data.length; i += 4) { const v = rnd() > 0.5 ? 255 : 0; data.data.set([v, v, v, rnd() * 20], i); }
    g.putImageData(data, 0, 0);
  }
  ctx.save();
  const k = Math.max(1, Math.sqrt(W * H) / 900);
  ctx.scale(k, k);
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.fillRect(0, 0, W / k, H / k);
  ctx.restore();
}
