// Turns the files people choose into pictures, clips and sound the makers can use. Nothing is uploaded.
const MAX_SIDE = 2400;
const MAX_CLIP_BYTES = 300 * 1024 * 1024;
const fail = (message) => { throw new Error(message); };

const waitFor = (el, good, seconds, message) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(message)), seconds * 1000);
  el.addEventListener(good, () => { clearTimeout(timer); resolve(); }, { once: true });
  el.addEventListener('error', () => { clearTimeout(timer); reject(new Error(message)); }, { once: true });
});

async function openImage(blob) {
  const el = new Image();
  const ready = waitFor(el, 'load', 20, 'This picture could not be opened. Please use a JPG, PNG or WebP file.');
  el.src = URL.createObjectURL(blob);
  await ready;
  return el;
}

/** A photo or logo, made smaller if it is very large so phones do not run out of memory. */
export async function readImage(blob) {
  let el = await openImage(blob);
  const side = Math.max(el.naturalWidth, el.naturalHeight);
  if (side > MAX_SIDE) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((el.naturalWidth * MAX_SIDE) / side);
    canvas.height = Math.round((el.naturalHeight * MAX_SIDE) / side);
    canvas.getContext('2d').drawImage(el, 0, 0, canvas.width, canvas.height);
    const keepsClear = /png|webp/.test(blob.type);
    blob = await new Promise((resolve) => { canvas.toBlob(resolve, keepsClear ? 'image/png' : 'image/jpeg', 0.92); });
    URL.revokeObjectURL(el.src);
    el = await openImage(blob);
  }
  return { kind: 'image', el, blob };
}

/** A picture from an address, such as an artist's profile photo or one made by AI. */
export async function readImageUrl(url) {
  let res;
  try { res = await fetch(url); } catch { /* the site does not share its pictures */ }
  if (!res?.ok) fail('That photo could not be copied here. Please add it from your device.');
  return readImage(await res.blob());
}

export async function readClip(blob) {
  if (blob.size > MAX_CLIP_BYTES) fail('This clip is over 300 MB. Please choose a shorter one.');
  const el = document.createElement('video');
  Object.assign(el, { muted: true, playsInline: true, preload: 'auto' });
  const ready = waitFor(el, 'loadeddata', 30, 'This browser cannot open that clip. An MP4 file works best.');
  el.src = URL.createObjectURL(blob);
  await ready;
  if (!el.videoWidth) fail('This file has no picture in it. Please choose a video.');
  return { kind: 'video', el, blob, seconds: Number.isFinite(el.duration) ? el.duration : 0 };
}

export const readMedia = (blob) => (blob.type.startsWith('video/') ? readClip(blob) : readImage(blob));

/** Sound from a music file or a clip, or null when there is none. */
export async function readSound(blob) {
  try {
    return await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

export const release = (media) => { if (media?.el?.src?.startsWith('blob:')) URL.revokeObjectURL(media.el.src); };

export function download(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// Plain letters only: some systems drop the whole name, ending included, for other scripts
export const fileName = (text, end) => `${String(text || '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60) || 'GoArts'}.${end}`;
