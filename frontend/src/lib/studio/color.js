// Colour sums shared by the drawing code
export const luminance = (hex) => [1, 3, 5]
  .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
export const inkOn = (hex) => (contrast(hex, '#FFFFFF') >= contrast(hex, '#17132E') ? '#FFFFFF' : '#17132E');
export const alpha = (hex, a) => `${hex}${Math.round(Math.min(1, Math.max(0, a)) * 255).toString(16).padStart(2, '0')}`;
/** `share` of b in a. */
export const mix = (a, b, share) => `#${[1, 3, 5].map((i) => {
  const [x, y] = [a, b].map((h) => parseInt(h.slice(i, i + 2), 16));
  return Math.round(x + (y - x) * share).toString(16).padStart(2, '0');
}).join('')}`;
/** The two extra colours for drawings: the person's own, or ones that go with the main three. */
export const extras = (p) => p.extra || [mix(p.accent, p.text, 0.45), mix(p.accent, p.background, 0.45)];
