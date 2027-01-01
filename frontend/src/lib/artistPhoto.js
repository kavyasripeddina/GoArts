// Demo artists and older sign-ups were saved with stock photos or generated
// initials from these sites. Neither is the artist's own picture.
const STOCK_HOSTS = ['images.unsplash.com', 'plus.unsplash.com', 'source.unsplash.com', 'ui-avatars.com'];

// The artist's own photo, or '' when they have none
export const ownPhoto = (src) => {
  const url = typeof src === 'string' ? src.trim() : '';
  if (!url || url.includes('undefined')) return '';
  const host = url.match(/^(?:https?:)?\/\/([^/?#]+)/i)?.[1].toLowerCase();
  return STOCK_HOSTS.includes(host) ? '' : url;
};

export const firstLetter = (name) => (String(name || '').match(/[\p{L}\p{N}]/u)?.[0] || 'A').toUpperCase();
