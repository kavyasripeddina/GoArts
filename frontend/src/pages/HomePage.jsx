// GoArts AI - Homepage
import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Search, Music, Mic2, Disc3, Footprints, Laugh, Guitar, WandSparkles, Users, ArrowRight,
  CalendarCheck, Image, Video, BrainCircuit,
} from 'lucide-react';
import { Navbar, Footer, ArtistCard } from '../components/shared';
import StageArt from '../components/StageArt';
import { CUSTOMER_STEPS } from '../lib/howItWorks';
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

// Usual price ranges in rupees
const PRICES = [
  { name: 'Solo singer', category: 'Singer', from: 5000, to: 25000 },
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

const TIERS = [
  { id: 'established', label: 'Famous and established' },
  { id: 'emerging', label: 'Emerging talent' },
];
// Artists always fill one row: four across on computers, two by two on phones
const ROW = 4;
const RETRIES = 2;

function SectionHead({ id, title, text, to, linkLabel }) {
  return (
    <div className="band__head">
      <div>
        <h2 id={id}>{title}</h2>
        <p>{text}</p>
      </div>
      {to && <Link to={to} className="band__link">{linkLabel} <ArrowRight size={18} /></Link>}
    </div>
  );
}

// Same lines as a real card, so nothing moves when the artists arrive
const CardPlaceholder = () => (
  <div className="artist-card" aria-hidden="true">
    <div className="artist-card__image skeleton" />
    <div className="artist-card__body">
      <div className="artist-card__name"><span className="skeleton home-line">&nbsp;</span></div>
      <div className="artist-card__line"><span className="skeleton home-line home-line--short">&nbsp;</span></div>
      <div className="artist-card__line">&nbsp;</div>
      <div className="artist-card__footer"><div className="artist-card__price">&nbsp;</div></div>
    </div>
  </div>
);

function FeaturedArtists({ artists, status, slow, onRetry, favorites, onFavoriteToggle }) {
  const [tier, setTier] = useState('established');
  // With too few artists to fill both rows, everyone shares one
  const split = TIERS.every(({ id }) => artists[id].length >= ROW);
  const shown = (split ? artists[tier] : [...new Map([...artists.established, ...artists.emerging].map((a) => [a.id, a])).values()]).slice(0, ROW);
  const loading = status === 'loading';

  return (
    <section className="band band--tint" aria-labelledby="home-artists">
      <div className="container">
        <SectionHead id="home-artists" title="Meet the artists" text={loading && slow ? 'Still loading. This can take up to a minute.' : 'Open a profile to see their work, price and city.'} to={split ? `/artists?tier=${tier}` : '/artists'} linkLabel="See all artists" />
        {(split || loading) && (
          <div className="home-tabs" role="group" aria-label="Kind of artist">
            {TIERS.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={tier === id} onClick={() => setTier(id)}>{label}</button>
            ))}
          </div>
        )}
        {status === 'failed' ? (
          <div className="home-note">
            <div>
              <h3>The artists did not load</h3>
              <p>The server may still be starting. Try again in a minute.</p>
            </div>
            <button type="button" className="btn btn-primary" onClick={onRetry}>Try again</button>
          </div>
        ) : (
          <div className="home-artists" aria-busy={loading}>
            {loading
              ? Array.from({ length: ROW }, (_, i) => <CardPlaceholder key={i} />)
              : shown.map((a) => <ArtistCard key={a.id} compact artist={{ ...a, displayName: a.displayName.split(' - ')[0] }} isFavorite={favorites.has(a.id)} onFavoriteToggle={onFavoriteToggle} />)}
            {!loading && shown.length < ROW && (
              <Link to="/register?role=artist" className={`home-artists__join home-artists__join--${ROW - shown.length}`}>
                <strong>Your act could be here</strong>
                <span>Join as an artist <ArrowRight size={18} /></span>
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const [artists, setArtists] = useState({ established: [], emerging: [] });
  const [stats, setStats] = useState(null);
  const [status, setStatus] = useState('loading');
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [searchForm, setSearchForm] = useState({ eventType: '', city: '', budget: '' });
  const [favorites, setFavorites] = useState(new Set());

  // The server may need a while to wake up, so a failed load is tried again before we say so
  useEffect(() => {
    let active = true;
    let timer;
    const slowTimer = setTimeout(() => setSlow(true), 5000);
    const load = async (triesLeft) => {
      const results = await Promise.allSettled(TIERS.map(({ id }) => artistsAPI.list({ tier: id, limit: ROW })));
      if (!active) return;
      if (results.some((r) => r.status === 'rejected') && triesLeft > 0) {
        timer = setTimeout(() => load(triesLeft - 1), 3000);
        return;
      }
      const loaded = results.find((r) => r.status === 'fulfilled');
      if (!loaded) { setStatus('failed'); return; }
      const [established, emerging] = results.map((r) => (r.status === 'fulfilled' && r.value.data.artists) || []);
      setArtists({ established, emerging });
      setStats(loaded.value.data.platformStats || null);
      setStatus('ready');
    };
    load(RETRIES);
    return () => { active = false; clearTimeout(timer); clearTimeout(slowTimer); };
  }, [attempt]);

  const retry = () => { setSlow(false); setStatus('loading'); setAttempt((n) => n + 1); };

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

  return (
    <div className="home">
      <Navbar />

      <header className="hero">
        <div className="container hero__grid">
          <div className="hero__copy">
            <h1>Where talent meets opportunity.</h1>
            <p>Book singers, bands, dancers, DJs and comedians anywhere in India. Pay half to hold the date and the rest after the show.</p>
          </div>
          <StageArt className="hero__art" />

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

        </div>
      </header>

      <section className="band" aria-labelledby="home-categories">
        <div className="container">
          <SectionHead id="home-categories" title="Who do you want on stage?" text="Pick a kind of act to see who you can book." />
          <div className="cats">
            {CATEGORIES.map(({ id, name, icon: Icon }) => {
              const count = stats?.categoryCounts?.[id];
              return (
                <Link key={id} to={`/artists?category=${encodeURIComponent(id)}`}>
                  <Icon size={30} strokeWidth={1.75} />
                  <span><strong>{name}</strong>{count ? `${count} artist${count === 1 ? '' : 's'}` : 'Browse'}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <FeaturedArtists artists={artists} status={status} slow={slow} onRetry={retry} favorites={favorites} onFavoriteToggle={toggleFavorite} />

      <section id="how-it-works" className="band band--brand" aria-labelledby="home-steps">
        <div className="container">
          <SectionHead id="home-steps" title="How it works" text="You pay nothing until an artist gives you a price." to="/how-it-works" linkLabel="See each step" />
          <ol className="steps">
            {CUSTOMER_STEPS.map(({ title, short }, i) => (
              <li key={title}>
                <span className="steps__number" aria-hidden="true">{i + 1}</span>
                <h3>{title}</h3>
                <p>{short}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="band" aria-labelledby="home-prices">
        <div className="container">
          <SectionHead id="home-prices" title="What artists usually cost" text="The usual range for one show. Every artist sets their own price, and you see it before you book." to="/artists" linkLabel="Compare artists" />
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
          <SectionHead id="home-tools" title="Let AI do the planning" text="Describe your event in your own words and get a plan you can act on." to="/ai-planner" linkLabel="Start a plan" />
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
