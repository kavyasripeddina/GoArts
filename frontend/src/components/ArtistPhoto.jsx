// GoArts AI - An artist's own photo, or the first letter of their name
import { useState } from 'react';
import { firstLetter, ownPhoto } from '../lib/artistPhoto';

const TONES = 4;
const toneOf = (name) => [...name].reduce((sum, ch) => sum + ch.codePointAt(0), 0) % TONES;

export default function ArtistPhoto({ src, name = '', alt = '', className = '', style, loading }) {
  const [broken, setBroken] = useState(null);
  const photo = ownPhoto(src);
  if (photo && broken !== photo) {
    return <img src={photo} alt={alt} className={className} style={style} loading={loading} onError={() => setBroken(photo)} />;
  }
  // The tile has its own colour, so a backdrop meant for photos must not cover it
  const tileStyle = { ...style, background: undefined };
  return (
    <span className={`letter letter--${toneOf(name || '')} ${className}`} style={tileStyle} {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}>
      <span>{firstLetter(name)}</span>
    </span>
  );
}
