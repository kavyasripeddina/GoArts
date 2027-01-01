// Lettering for posters and reels. Loaded from Google Fonts only when a maker is opened.
export const FONTS = [
  { id: 'friendly', label: 'Friendly', family: 'Gabarito', weight: 800 },
  { id: 'tall', label: 'Tall and bold', family: 'Anton', weight: 400 },
  { id: 'clean', label: 'Clean', family: 'Poppins', weight: 700 },
  { id: 'classic', label: 'Classic', family: 'Playfair Display', weight: 800 },
  { id: 'royal', label: 'Royal', family: 'Cinzel', weight: 700 },
  { id: 'hand', label: 'Handwritten', family: 'Great Vibes', weight: 400 },
  { id: 'round', label: 'Round', family: 'Baloo 2', weight: 800 },
  { id: 'desi', label: 'Desi', family: 'Yatra One', weight: 400 },
  { id: 'marker', label: 'Marker pen', family: 'Permanent Marker', weight: 400 },
  { id: 'casual', label: 'Casual hand', family: 'Caveat', weight: 700 },
  { id: 'heavy', label: 'Heavy serif', family: 'Abril Fatface', weight: 400 },
  { id: 'retro', label: 'Retro', family: 'Righteous', weight: 400 },
  { id: 'sign', label: 'Shop sign', family: 'Bungee', weight: 400 },
  { id: 'modern', label: 'Modern', family: 'Space Grotesk', weight: 700 },
  { id: 'brush', label: 'Brush', family: 'Kaushan Script', weight: 400 },
];
const BODY = { family: 'Figtree', weight: 600 };
// Used letter by letter when the chosen font has no such script
const SCRIPTS = ['Devanagari', 'Telugu', 'Tamil', 'Kannada', 'Malayalam', 'Bengali', 'Gujarati', 'Gurmukhi'].map((s) => `Noto Sans ${s}`);
const FALLBACK = [...SCRIPTS.map((s) => `"${s}"`), 'sans-serif'].join(', ');
const SHEET = `https://fonts.googleapis.com/css2?${[
  'Gabarito:wght@800', 'Anton', 'Poppins:wght@700', 'Playfair+Display:wght@800', 'Cinzel:wght@700', 'Great+Vibes', 'Baloo+2:wght@800', 'Yatra+One',
  'Permanent+Marker', 'Caveat:wght@700', 'Abril+Fatface', 'Righteous', 'Bungee', 'Space+Grotesk:wght@700', 'Kaushan+Script', 'Figtree:wght@600',
  ...SCRIPTS.map((s) => `${s.replace(/ /g, '+')}:wght@600;800`),
].map((f) => `family=${f}`).join('&')}&display=swap`;

export const fontOf = (id) => FONTS.find((f) => f.id === id) || BODY;
export const fontCss = (id, size) => {
  const { family, weight } = fontOf(id);
  return `${weight} ${size}px "${family}", ${FALLBACK}`;
};

let sheet;
function addSheet() {
  sheet ||= new Promise((resolve) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: SHEET, onload: resolve, onerror: resolve });
    document.head.append(link);
  });
  return sheet;
}

/** Waits until the letters in `text` can be drawn with these fonts. Never fails: a system font is used instead. */
export async function loadFonts(ids, text) {
  await addSheet();
  const wanted = [...new Set([...ids, 'body'])].map((id) => fontCss(id, 40));
  const patience = new Promise((resolve) => { setTimeout(resolve, 6000); });
  await Promise.race([patience, Promise.allSettled(wanted.map((font) => document.fonts.load(font, text || 'A')))]);
}
