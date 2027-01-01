// GoArts AI - Newest approved artists, so new profiles are seen before they have ratings
import { useEffect, useState } from 'react';
import { ArtistCard } from './shared';
import { artistsAPI } from '../lib/api';

export default function NewArtistsRow({ favorites, onFavoriteToggle, limit = 3 }) {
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
    <section aria-labelledby="new-artists-heading" style={{ marginBottom: '2rem' }}>
      <h2 id="new-artists-heading" style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '1rem' }}>
        New on GoArts
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.25rem' }}>
        {artists.map((artist) => (
          <ArtistCard key={artist.id} artist={artist} isFavorite={favorites?.has(artist.id)} onFavoriteToggle={onFavoriteToggle} />
        ))}
      </div>
    </section>
  );
}
