// GoArts AI - Newest approved artists, so new profiles are seen before they have ratings
import { useEffect, useState } from 'react';
import { ArtistCard } from './shared';
import { artistsAPI } from '../lib/api';

export default function NewArtistsRow({ favorites, onFavoriteToggle, limit = 5 }) {
  const [artists, setArtists] = useState([]);

  useEffect(() => {
    let current = true;
    artistsAPI
      .list({ sort: 'newest', limit })
      .then(({ data }) => current && setArtists(data.artists || []))
      .catch(() => {});
    return () => { current = false; };
  }, [limit]);

  if (artists.length === 0) return null;

  return (
    <section className="new-artists" aria-labelledby="new-artists-heading">
      <h2 id="new-artists-heading">New on GoArts</h2>
      <div className="artist-row artist-row--inset">
        {artists.map((artist) => (
          <ArtistCard key={artist.id} compact artist={artist} isFavorite={favorites?.has(artist.id)} onFavoriteToggle={onFavoriteToggle} />
        ))}
      </div>
    </section>
  );
}
