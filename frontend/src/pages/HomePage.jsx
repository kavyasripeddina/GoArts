// GoArts AI - Homepage
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Search, Music, Mic2, Disc3, Footprints, Laugh, Guitar, WandSparkles, Users, ArrowRight,
  ClipboardList, CalendarCheck, PartyPopper, Wallet, Image, Video, BrainCircuit,
} from 'lucide-react';
import { Navbar, Footer, ArtistCard } from '../components/shared';
import { artistsAPI } from '../lib/api';
import CityPicker from '../components/CityPicker';

const CATEGORIES = [
  { id: 'Singer', name: 'Singers', icon: Mic2 },
  { id: 'Band', name: 'Bands', icon: Music },
  { id: 'DJ', name: 'DJs', icon: Disc3 },
  { id: 'Dancer', name: 'Dancers', icon: Footprints },
  { id: 'Comedian', name: 'Comedians', icon: Laugh },
  { id: 'Instrumentalist', name: 'Instrumentalists', icon: Guitar },
  { id: 'Magician', name: 'Magicians', icon: WandSparkles },
  { id: 'Cultural Troupe', name: 'Cultural troupes', icon: Users },
];

const EVENT_TYPES = ['Wedding', 'Corporate Event', 'College Festival', 'Concert', 'Birthday Party', 'Brand Launch', 'Hotel Event', 'Government Event', 'Pub Night', 'Private Party'];

const STEPS = [
  { icon: ClipboardList, title: 'Tell us about your event', text: 'Pick a date, a city and a budget. Or post a gig and let artists come to you.' },
  { icon: Mic2, title: 'Choose your artist', text: 'Compare photos, prices and reviews. Ask for a quote before you pay anything.' },
  { icon: Wallet, title: 'Pay half to hold the date', text: 'The artist accepts, you pay 50%, and the date is confirmed.' },
  { icon: PartyPopper, title: 'Enjoy the show', text: 'Pay the other half after the performance, then leave a review.' },
];

// Usual price ranges in rupees
const PRICES = [
  { name: 'Solo singer', category: 'Singer', from: 5000, to: 25000 },
  { name: 'Duo', category: 'Singer', from: 10000, to: 50000 },
  { name: 'Live band', category: 'Band', from: 20000, to: 200000 },
  { name: 'Celebrity singer', category: 'Singer', from: 100000, to: 2500000 },
  { name: 'DJ night', category: 'DJ', from: 10000, to: 500000 },
  { name: 'Stand-up comedy', category: 'Comedian', from: 10000, to: 200000 },
  { name: 'Dance group', category: 'Dancer', from: 15000, to: 300000 },
  { name: 'Magician', category: 'Magician', from: 10000, to: 100000 },
  { name: 'Cultural act', category: 'Cultural Troupe', from: 5000, to: 200000 },
];
const PRICE_MIN = 5000;
const PRICE_MAX = 2500000;
// Prices run from thousands to lakhs, so each step along the bar multiplies the price
const pricePosition = (n) => (Math.log(n / PRICE_MIN) / Math.log(PRICE_MAX / PRICE_MIN)) * 100;
const shortPrice = (n) => (n >= 100000 ? `₹${n / 100000} lakh` : `₹${n.toLocaleString('en-IN')}`);

const TOOLS = [
  { icon: CalendarCheck, title: 'Plan the whole event', text: 'Get a budget split, a stage checklist and a running order.', to: '/ai-planner' },
  { icon: BrainCircuit, title: 'Find a matching artist', text: 'Match by event, city, budget and language.', to: '/ai-ecosystem' },
  { icon: Image, title: 'Make a poster', text: 'Turn your event details into a poster to share.', to: '/ai-poster' },
  { icon: Video, title: 'Make a short reel', text: 'Create a promo video for your show.', to: '/ai-reel' },
];

const avatarFor = (name) => `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=E7E5F0&color=241A5E&size=600`;

function ArtistPhoto({ artist, ...props }) {
  const [failed, setFailed] = useState(false);
  return <img src={(!failed && artist.image) || avatarFor(artist.displayName)} alt="" onError={() => setFailed(true)} {...props} />;
}

function ArtistRow({ id, title, text, link, linkLabel, artists, loading, favorites, onFavoriteToggle }) {
  if (!loading && artists.length === 0) return null;
  return (
    <section className="band" aria-labelledby={id}>
      <div className="container">
        <div className="band__head">
          <div>
            <h2 id={id}>{title}</h2>
            <p>{text}</p>
          </div>
          <Link to={link} className="band__link">{linkLabel} <ArrowRight size={18} /></Link>
        </div>
        <div className="artist-row" aria-busy={loading}>
          {loading
            ? [0, 1, 2, 3, 4].map((i) => <div key={i} className="artist-card"><div className="artist-card__image skeleton" /></div>)
            : artists.map((a) => <ArtistCard key={a.id} compact artist={a} isFavorite={favorites.has(a.id)} onFavoriteToggle={onFavoriteToggle} />)}
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const [established, setEstablished] = useState([]);
  const [emerging, setEmerging] = useState([]);
  const [roster, setRoster] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchForm, setSearchForm] = useState({ eventType: '', city: '', date: '', budget: '' });
  const [favorites, setFavorites] = useState(new Set());

  useEffect(() => {
    Promise.allSettled([
      artistsAPI.list({ tier: 'established', limit: 6 }),
      artistsAPI.list({ tier: 'emerging', limit: 6 }),
      artistsAPI.list({ limit: 50 }),
    ])
      .then(([est, em, all]) => {
        if (est.status === 'fulfilled') setEstablished(est.value.data.artists || []);
        if (em.status === 'fulfilled') setEmerging(em.value.data.artists || []);
        if (all.status === 'fulfilled') setRoster(all.value.data.artists || []);
        const withStats = [est, em, all].find((r) => r.status === 'fulfilled' && r.value.data.platformStats);
        if (withStats) setStats(withStats.value.data.platformStats);
      })
      .finally(() => setLoading(false));
  }, []);

  const wall = useMemo(() => {
    const seen = new Set();
    return [...established, ...emerging, ...roster].filter((a) => a.image && !seen.has(a.id) && seen.add(a.id)).slice(0, 9);
  }, [established, emerging, roster]);

  const toggleFavorite = (id) => setFavorites((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const setField = (key) => (e) => setSearchForm((p) => ({ ...p, [key]: e.target.value }));

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchForm.eventType) params.set('eventType', searchForm.eventType);
    if (searchForm.city) params.set('city', searchForm.city);
    if (searchForm.budget) params.set('maxPrice', searchForm.budget);
    navigate(`/artists?${params.toString()}`);
  };

  const facts = stats ? [
    stats.totalArtists > 0 && `${stats.totalArtists} artists`,
    stats.activeCities > 0 && `${stats.activeCities} cities`,
    stats.completedBookings > 0 && `${stats.completedBookings} shows played`,
    stats.avgRating > 0 && `${stats.avgRating} average rating`,
  ].filter(Boolean) : [];

  return (
    <div className="home">
      <Navbar />

      <header className="hero">
        <div className="hero__copy">
          <h1>Where talent meets opportunity.</h1>
          <p>Book singers, bands, dancers, DJs and comedians anywhere in India. Pay half to hold the date and the rest after the show.</p>

          <form className="hero__search" onSubmit={handleSearch}>
            <div>
              <label className="form-label" htmlFor="home-event">What is the event?</label>
              <select id="home-event" className="form-select" value={searchForm.eventType} onChange={setField('eventType')}>
                <option value="">Any event</option>
                {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <div className="form-label">Where?</div>
              <CityPicker label={null} value={searchForm.city} onChange={(city) => setSearchForm((p) => ({ ...p, city }))} emptyLabel="Any city" showIcon={false} placeholder="Type any city..." />
            </div>
            <div>
              <label className="form-label" htmlFor="home-budget">Budget</label>
              <select id="home-budget" className="form-select" value={searchForm.budget} onChange={setField('budget')}>
                <option value="">Any budget</option>
                <option value="50000">Under ₹50,000</option>
                <option value="100000">Under ₹1 lakh</option>
                <option value="500000">Under ₹5 lakh</option>
                <option value="2000000">Under ₹20 lakh</option>
              </select>
            </div>
            <button type="submit" className="btn btn-hot"><Search size={18} /> Find artists</button>
          </form>

          <p className="hero__facts">
            {facts.map((f) => <span key={f}>{f}</span>)}
            <button type="button" onClick={() => navigate('/ai-planner', { state: searchForm })}>Not sure yet? Plan with AI</button>
          </p>
        </div>

        {wall.length > 0 && (
          <div className="hero__wall">
            {wall.map((a) => (
              <Link key={a.id} to={`/artists/${a.id}`}>
                <ArtistPhoto artist={a} />
                <span><strong>{a.displayName.split(' - ')[0]}</strong>{a.category}</span>
              </Link>
            ))}
          </div>
        )}
      </header>

      <section className="band" aria-labelledby="home-categories">
        <div className="container">
          <div className="band__head">
            <h2 id="home-categories">Who do you want on stage?</h2>
            <Link to="/artists" className="band__link">See all artists <ArrowRight size={18} /></Link>
          </div>
          <div className="cats">
            {CATEGORIES.map(({ id, name, icon: Icon }) => {
              const artist = roster.find((a) => a.category === id && a.image);
              const count = stats?.categoryCounts?.[id];
              return (
                <Link key={id} to={`/artists?category=${encodeURIComponent(id)}`} className={`cats__item${artist ? '' : ' cats__item--plain'}`}>
                  {artist ? <ArtistPhoto artist={artist} loading="lazy" /> : <Icon size={44} strokeWidth={1.5} />}
                  <span><strong>{name}</strong>{count ? `${count} artist${count === 1 ? '' : 's'}` : 'Explore'}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <ArtistRow id="home-established" title="Famous and established" text="Well-known performers with a checked identity." link="/artists?tier=established" linkLabel="See all" artists={established} loading={loading} favorites={favorites} onFavoriteToggle={toggleFavorite} />
      <ArtistRow id="home-emerging" title="Emerging talent" text="Fresh voices and new acts, ready for their next stage." link="/artists?tier=emerging" linkLabel="See all" artists={emerging} loading={loading} favorites={favorites} onFavoriteToggle={toggleFavorite} />

      <section id="how-it-works" className="band band--brand" aria-labelledby="home-steps">
        <div className="container">
          <div className="band__head"><h2 id="home-steps">From first idea to last song</h2></div>
          <ol className="steps">
            {STEPS.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <span className="steps__icon"><Icon size={26} /></span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="band" aria-labelledby="home-prices">
        <div className="container prices">
          <div className="prices__intro">
            <h2 id="home-prices">What artists usually cost</h2>
            <p>Each bar shows the usual range for one show. Every artist sets their own price, and you see it before you book.</p>
            <div className="prices__events">
              {EVENT_TYPES.slice(0, 7).map((t) => <Link key={t} to={`/artists?eventType=${encodeURIComponent(t)}`}>{t}</Link>)}
            </div>
          </div>
          <ul className="prices__list">
            {PRICES.map(({ name, category, from, to }) => (
              <li key={name}>
                <Link to={`/artists?category=${encodeURIComponent(category)}`}>
                  <strong>{name}</strong>
                  <span className="prices__bar" aria-hidden="true"><i style={{ left: `${pricePosition(from)}%`, right: `${100 - pricePosition(to)}%` }} /></span>
                  <span className="prices__range">{shortPrice(from)} to {shortPrice(to)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="band band--tint" aria-labelledby="home-tools">
        <div className="container">
          <div className="band__head">
            <div>
              <h2 id="home-tools">Let AI do the planning</h2>
              <p>Describe your event in your own words and get a plan you can act on.</p>
            </div>
            <Link to="/ai-planner" className="btn btn-primary btn-lg">Start a plan</Link>
          </div>
          <div className="tools">
            {TOOLS.map(({ icon: Icon, title, text, to }) => (
              <Link key={to} to={to}>
                <Icon size={30} strokeWidth={1.75} />
                <h3>{title}</h3>
                <p>{text}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="band band--hot" aria-labelledby="home-join">
        <div className="container join">
          <div>
            <h2 id="home-join">Are you an artist? Get on stage.</h2>
            <p>Create your profile for free, set your own price, and get booking requests from people planning real events.</p>
            <div className="join__actions">
              <Link to="/register?role=artist" className="btn btn-lg">Join as an artist</Link>
              <Link to="/premium" className="join__link">Compare plans <ArrowRight size={18} /></Link>
            </div>
          </div>
          <ul>
            <li>Show your photos, videos and packages</li>
            <li>Pitch for open gigs in your city</li>
            <li>Get half the fee before the show</li>
            <li>Keep 80% to 90% of every booking, depending on your plan</li>
          </ul>
        </div>
      </section>

      <Footer />
    </div>
  );
}
