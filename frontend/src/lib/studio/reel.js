// Draws a reel at any moment, and saves the whole of it as a video file
import { drawDesign } from './draw.js';

export const REEL_SIZES = [
  { id: 'story', label: 'Reel or status (9:16)', w: 1080, h: 1920 },
  { id: 'post', label: 'Instagram post (4:5)', w: 1080, h: 1350 },
  { id: 'square', label: 'Square (1:1)', w: 1080, h: 1080 },
  { id: 'wide', label: 'YouTube (16:9)', w: 1920, h: 1080 },
];
export const MOVES = [
  { id: 'in', label: 'Move closer' }, { id: 'out', label: 'Move away' }, { id: 'across', label: 'Move across' }, { id: 'still', label: 'Stay still' },
];
export const ENTRANCES = [
  { id: 'rise', label: 'Slide up' }, { id: 'fade', label: 'Fade in' }, { id: 'pop', label: 'Pop' }, { id: 'none', label: 'Show at once' },
];
export const CHANGES = [{ id: 'fade', label: 'Fade' }, { id: 'slide', label: 'Slide' }, { id: 'cut', label: 'Cut' }];
const CHANGE_SECONDS = 0.45;
const FPS = 30;

export const lengthOf = (reel) => reel.scenes.reduce((sum, s) => sum + Number(s.seconds), 0);
export function sceneAt(reel, t) {
  let start = 0;
  for (let i = 0; i < reel.scenes.length; i += 1) {
    const end = start + Number(reel.scenes[i].seconds);
    if (t < end || i === reel.scenes.length - 1) return { index: i, start, local: Math.min(t - start, end - start) };
    start = end;
  }
  return { index: 0, start: 0, local: 0 };
}
export const startOf = (reel, index) => reel.scenes.slice(0, index).reduce((sum, s) => sum + Number(s.seconds), 0);
/** Where a clip should be when its scene has played for `local` seconds. Short clips repeat. */
export function clipTime(scene, media, local) {
  const from = Math.min(Number(scene.clipStart) || 0, Math.max(0, media.seconds - 0.2));
  const length = media.seconds - from;
  return from + (length > 0.1 ? local % length : 0);
}

const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
const ENTER = {
  rise: (p) => ({ alpha: p, dy: (1 - p) * 5, scale: 1 }),
  fade: (p) => ({ alpha: p, dy: 0, scale: 1 }),
  pop: (p) => ({ alpha: Math.min(1, p * 2), dy: 0, scale: 0.7 + 0.3 * p }),
  none: () => ({ alpha: 1, dy: 0, scale: 1 }),
};

/** On a person's own template, the large words take the main place and the small words the next one. */
function ownForReel(own) {
  if (!own) return null;
  const main = own.slots.find((s) => s.kind === 'headline') || own.slots[0];
  const next = ['second', 'tagline', 'when', 'where'].map((k) => own.slots.find((s) => s.kind === k && s !== main)).find(Boolean) || own.slots.find((s) => s !== main);
  return { ...own, slots: [main && { ...main, id: 'words' }, next && { ...next, id: 'small' }].filter(Boolean) };
}

function drawScene(ctx, W, H, reel, index, local, t, media, logo) {
  const scene = reel.scenes[index];
  const file = media.get(scene.media);
  const p = Math.min(1, local / Number(scene.seconds));
  const camera = file?.kind === 'image' ? {
    in: { zoom: 1 + p * 0.14 }, out: { zoom: 1.14 - p * 0.14 }, across: { zoom: 1.16, x: (p - 0.5) * 70 }, still: {},
  }[scene.move || 'in'] : {};
  // Layouts with a second part show the small words there
  const small = ['ticket', 'split', 'grid'].includes(reel.layout) ? 'when' : 'second';
  return drawDesign(ctx, W, H, {
    ...reel, texts: undefined, own: reel.layout === 'own' ? ownForReel(reel.own) : null,
    textScale: (reel.textScale || 1) * 1.1, place: typeof reel.place === 'string' ? (['full', 'words'].includes(reel.layout) ? { top: 0.1, middle: 0.5, bottom: 0.9 }[reel.place] : null) : reel.place,
    photo: file && { el: file.el, zoom: scene.zoom, x: scene.x, y: scene.y },
    logo: logo && { el: logo.el, corner: reel.logoCorner },
    texts: [
      { id: 'words', kind: 'headline', text: scene.words, dx: scene.dx, dy: scene.dy },
      { id: 'small', kind: small, text: scene.small, dx: scene.dx, dy: scene.dy },
    ],
  }, { t, camera, enter: (i) => ENTER[reel.entrance || 'rise'](ease((local - 0.15 - i * 0.22) / 0.55)) });
}

let layer;
/** Draws the reel at `t` seconds and returns where the words are. */
export function drawReel(ctx, W, H, reel, t, media, logo) {
  const { index, local } = sceneAt(reel, t);
  const p = index > 0 && reel.change !== 'cut' ? Math.min(1, local / CHANGE_SECONDS) : 1;
  if (p >= 1) return drawScene(ctx, W, H, reel, index, local, t, media, logo);
  layer ||= document.createElement('canvas');
  if (layer.width !== W || layer.height !== H) { layer.width = W; layer.height = H; }
  const boxes = drawScene(layer.getContext('2d'), W, H, reel, index, local, t, media, logo);
  drawScene(ctx, W, H, reel, index - 1, Number(reel.scenes[index - 1].seconds), t, media, logo);
  ctx.save();
  if (reel.change === 'slide') ctx.drawImage(layer, W * (1 - ease(p)), 0);
  else { ctx.globalAlpha = p; ctx.drawImage(layer, 0, 0); }
  ctx.restore();
  return boxes;
}

const seek = (el, time) => new Promise((resolve) => {
  if (Math.abs(el.currentTime - time) < 0.004 && el.readyState >= 2) { resolve(); return; }
  const timer = setTimeout(resolve, 2000);
  el.addEventListener('seeked', () => { clearTimeout(timer); resolve(); }, { once: true });
  el.currentTime = time;
});

export const canSaveVideo = () => typeof VideoEncoder !== 'undefined';

/**
 * Saves the full reel. Picks MP4 (which every phone and app plays) when this browser can make it, else WebM.
 * `maxBytes` makes a half-size copy that stays under that size.
 * `onProgress(0..1)` reports how far it is. `signal` stops it.
 */
export async function saveReel({ reel, media, logo, sound, small, maxBytes, onProgress, signal }) {
  const mb = await import('mediabunny');
  const size = REEL_SIZES.find((s) => s.id === reel.size) || REEL_SIZES[0];
  const k = maxBytes ? 1 / 2 : small ? 2 / 3 : 1;
  const soundRate = maxBytes ? 96000 : 160000;
  const W = Math.round((size.w * k) / 2) * 2;
  const H = Math.round((size.h * k) / 2) * 2;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });

  // Encoders can go over what they are asked for, so this leaves some room
  const quality = maxBytes ? undefined : mb.QUALITY_HIGH;
  const bitrate = maxBytes ? Math.round(Math.min(1.6e6, ((maxBytes * 8) / lengthOf(reel) - soundRate) * 0.8)) : undefined;
  const wanted = maxBytes ? { bitrate } : { quality };
  const avc = await mb.getFirstEncodableVideoCodec(['avc'], { width: W, height: H, ...wanted });
  const codec = avc || await mb.getFirstEncodableVideoCodec(['vp9', 'vp8'], { width: W, height: H, ...wanted });
  if (!codec) throw new Error('This browser cannot save videos. Please use the latest Chrome, Edge or Safari.');
  const audioCodec = sound && await mb.getFirstEncodableAudioCodec(avc ? ['aac', 'opus'] : ['opus'], { numberOfChannels: 2, sampleRate: sound.sampleRate, bitrate: soundRate });
  const output = new mb.Output({
    format: avc ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(),
    target: new mb.BufferTarget(),
  });
  const video = new mb.CanvasSource(canvas, { codec, ...wanted, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: FPS });
  const audio = audioCodec && new mb.AudioBufferSource({ codec: audioCodec, bitrate: soundRate });
  if (audio) output.addAudioTrack(audio);
  await output.start();
  try {
    if (audio) { await audio.add(sound); audio.close(); }
    const frames = Math.round(lengthOf(reel) * FPS);
    for (let f = 0; f < frames; f += 1) {
      if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
      const t = f / FPS;
      const { index, local } = sceneAt(reel, t);
      const file = media.get(reel.scenes[index].media);
      if (file?.kind === 'video') await seek(file.el, clipTime(reel.scenes[index], file, local));
      drawReel(ctx, W, H, reel, t, media, logo);
      await video.add(t, 1 / FPS);
      if (f % 10 === 0) { onProgress?.(f / frames); await new Promise((r) => { setTimeout(r); }); }
    }
    video.close();
    await output.finalize();
  } catch (err) {
    await output.cancel().catch(() => {});
    throw err;
  }
  return {
    blob: new Blob([output.target.buffer], { type: avc ? 'video/mp4' : 'video/webm' }),
    type: avc ? 'mp4' : 'webm',
    playsEverywhere: Boolean(avc) && (!sound || audioCodec === 'aac'),
    hasSound: Boolean(audio) || !sound,
  };
}
