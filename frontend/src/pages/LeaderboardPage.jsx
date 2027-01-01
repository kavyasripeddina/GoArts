// GoArts AI - Artists ranked by rating, reviews and completed shows
import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Music, Star, ShieldCheck } from 'lucide-react';
import ArtistPhoto from '../components/ArtistPhoto';
import { Navbar, Footer, Spinner, EmptyState, formatINR } from '../components/shared';
import { PageHead, HeadTabs } from '../components/Tool';
import BookingModal from './BookingModal';
import { artistsAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import toast from 'react-hot-toast';

const CATEGORIES = [
  { id: 'All', label: 'Everyone' },
  { id: 'Singer', label: 'Singers' },
  { id: 'Band', label: 'Bands' },
  { id: 'Dancer', label: 'Dancers' },
  { id: 'DJ', label: 'DJs' },
  { id: 'Comedian', label: 'Comedians' },
  { id: 'Cultural Troupe', label: 'Cultural troupes' },
];

const PRICE_RANGES = [
  { label: 'Any budget', min: '', max: '' },
  { label: 'Under ₹50,000', min: '0', max: '50000' },
  { label: '₹50,000 to ₹1.5 lakh', min: '50000', max: '150000' },
  { label: '₹1.5 lakh to ₹5 lakh', min: '150000', max: '500000' },
  { label: 'Above ₹5 lakh', min: '500000', max: '' },
];

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function LeaderboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get('category') || 'Singer';
  const [range, setRange] = useState(0);
  const [artists, setArtists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bookingArtist, setBookingArtist] = useState(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    const { min, max } = PRICE_RANGES[range];
    const params = {};
    if (category !== 'All') params.category = category;
    if (min) params.minPrice = min;
    if (max) params.maxPrice = max;
    artistsAPI.leaderboard(params)
      .then(({ data }) => { if (current) setArtists(data.leaderboard || []); })
      .catch(() => { if (current) toast.error('Could not load the leaderboard.'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [category, range]);

  return (
    <>
      <Navbar />
      <main style={{ minHeight: '100vh' }}>
        <PageHead title="Leaderboard" text="Ranked by customer ratings, then by number of reviews and completed shows.">
          <HeadTabs tabs={CATEGORIES} active={category} onChange={(id) => setSearchParams({ category: id })} label="Category" />
        </PageHead>

        <div className="container" style={{ paddingBottom: '4rem' }}>
          <div className="ranks-bar">
            <h2>{CATEGORIES.find((c) => c.id === category)?.label || category}</h2>
            <label>
              Budget
              <select className="form-select" value={range} onChange={(e) => setRange(Number(e.target.value))}>
                {PRICE_RANGES.map((r, i) => <option key={r.label} value={i}>{r.label}</option>)}
              </select>
            </label>
          </div>

          {loading ? (
            <div className="ranks--loading"><Spinner center /></div>
          ) : artists.length === 0 ? (
            <EmptyState
              icon={Music}
              title="No artists here yet"
              description="Try another category or a different budget."
              action={<Link to="/artists" className="btn btn-primary">See all artists</Link>}
            />
          ) : (
            <ol className="ranks ranks--top">
              {artists.map((artist, i) => {
                const [name, ...rest] = artist.displayName.split(' - ');
                const review = i < 3 && artist.reviews?.find((r) => r.comment);
                return (
                  <li key={artist.id}>
                    <span className="ranks__n">{artist.rank || i + 1}</span>
                    <Link to={`/artists/${artist.id}`} className="ranks__photo" tabIndex={-1} aria-hidden="true">
                      <ArtistPhoto src={artist.image} name={artist.displayName} />
                    </Link>
                    <div className="ranks__who">
                      <Link to={`/artists/${artist.id}`}>{name}</Link>
                      <p>{[rest.join(' - ') || artist.category, artist.city].filter(Boolean).join(', ')}</p>
                      {(artist.aadhaarVerified || artist.verified) && <p className="ranks__star"><ShieldCheck size={16} aria-hidden="true" /> ID verified</p>}
                    </div>
                    <div className="ranks__fact ranks__fact--a">
                      <strong className="ranks__star">
                        {artist.reviewCount > 0 ? <><Star size={16} fill="currentColor" aria-hidden="true" /> {Number(artist.rating).toFixed(1)}</> : 'New'}
                      </strong>
                      <small>{artist.reviewCount > 0 ? plural(artist.reviewCount, 'review') : 'No reviews yet'}{artist.completedBookings > 0 && `, ${plural(artist.completedBookings, 'show')}`}</small>
                    </div>
                    <div className="ranks__fact">
                      <strong>{formatINR(artist.startingPrice)}</strong>
                      <small>{artist.talentScore ? `Score ${artist.talentScore} out of 100` : 'Starting price'}</small>
                    </div>
                    <div className="ranks__actions">
                      <Link to={`/artists/${artist.id}`} className="btn btn-outline btn-sm">Profile</Link>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => setBookingArtist(artist)}>Book</button>
                    </div>
                    {review && <p className="ranks__why">“{review.comment}” {review.reviewerName || review.customerName || ''}</p>}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </main>
      <Footer />

      {bookingArtist && (
        <BookingModal
          artist={bookingArtist}
          onClose={() => setBookingArtist(null)}
          onSuccess={() => {
            setBookingArtist(null);
            navigate(user?.role === 'artist' ? '/artist/dashboard?tab=bookings' : user?.role === 'admin' ? '/admin' : '/dashboard?tab=bookings');
          }}
        />
      )}
    </>
  );
}
