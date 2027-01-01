// GoArts AI - Pictures sent by the browser as data URLs
/** Reads a picture sent as a data URL. Checks the first bytes, so nothing else can be stored as a picture. */
export function readPicture(value) {
  const [, type, data] = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(value || '')) || [];
  if (!data) return null;
  const bytes = Buffer.from(data, 'base64');
  const real = { 'image/png': bytes.subarray(1, 4).toString() === 'PNG', 'image/jpeg': bytes[0] === 0xff && bytes[1] === 0xd8, 'image/webp': bytes.subarray(8, 12).toString() === 'WEBP' }[type];
  return real ? { type, data, bytes } : null;
}
