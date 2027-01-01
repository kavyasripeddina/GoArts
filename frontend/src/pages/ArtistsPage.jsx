// GoArts AI - Artist Discovery Page
import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X, ChevronLeft, ChevronRight, Mic2, Music, Disc3, Footprints, Laugh, Guitar, WandSparkles, Users } from 'lucide-react';
import { Navbar, Footer, ArtistCard, EmptyState } from '../components/shared';
import { artistsAPI, miscAPI } from '../lib/api';
import NewArtistsRow from '../components/NewArtistsRow';
import ChoiceOrText from '../components/ChoiceOrText';
import { useAuth } from '../context/useAuth';
import toast from 'react-hot-toast';

const CATEGORIES = ['Singer', 'Band', 'DJ', 'Dancer', 'Comedian', 'Instrumentalist', 'Magician', 'Cultural Troupe'];
const CATEGORY_ICONS = { Singer: Mic2, Band: Music, DJ: Disc3, Dancer: Footprints, Comedian: Laugh, Instrumentalist: Guitar, Magician: WandSparkles, 'Cultural Troupe': Users };
const CITIES = ['Hyderabad', 'Bengaluru', 'Chennai', 'Mumbai', 'Delhi', 'Pune', 'Kolkata'];
const EVENT_TYPES = ['Wedding', 'Corporate Event', 'College Festival', 'Concert', 'Birthday Party', 'Brand Launch', 'Cultural Event', 'Hotel Event'];
const TIERS = [
  { id: 'all', label: 'All artists' },
  { id: 'established', label: 'Famous & established', note: 'Well-known performers. GoArts checks their identity, official channels and past shows before they are listed.' },
  { id: 'emerging', label: 'Emerging talent', note: 'New and independent performers, rated on their talent score, performance videos and client reviews.' },
];
const SORT_OPTIONS = [{ value: 'rating', label: 'Top Rated' }, { value: 'popularity', label: 'Most Popular' }, { value: 'price_asc', label: 'Price: Low to High' }, { value: 'price_desc', label: 'Price: High to Low' }, { value: 'newest', label: 'Newest First' }];

export default function ArtistsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const [artists, setArtists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
  const [tierCounts, setTierCounts] = useState({ all: 0, established: 0, emerging: 0 });
  const [favorites, setFavorites] = useState(new Set());
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    tier: searchParams.get('tier') || 'all',
    category: searchParams.get('category') || '',
    city: searchParams.get('city') || '',
    eventType: searchParams.get('eventType') || '',
    minPrice: searchParams.get('minPrice') || '',
    maxPrice: searchParams.get('maxPrice') || '',
    minRating: searchParams.get('minRating') || '',
    verified: searchParams.get('verified') || '',
    sort: searchParams.get('sort') || 'rating',
    page: 1,
  });

  // Load favorites
  useEffect(() => {
    if (user) {
      miscAPI.getFavorites().then(({ data }) => {
        setFavorites(new Set(data.favorites?.map(f => f.artistId) || []));
      }).catch(() => {});
    }
  }, [user]);

  const fetchArtists = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
      const { data } = await artistsAPI.list(params);
      setArtists(data.artists || []);
      setPagination(data.pagination || { total: 0, page: 1, pages: 1 });
      if (data.tierCounts) setTierCounts(data.tierCounts);
    } catch {
      toast.error('Failed to load artists.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { fetchArtists(); }, [fetchArtists]);

  const updateFilter = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value, page: 1 }));
    setSearchParams(prev => {
      const p = new URLSearchParams(prev);
      if (value && value !== 'all') p.set(key, value);
      else p.delete(key);
      return p;
    });
  };

  const clearFilters = () => {
    setFilters({
      search: '',
      tier: 'all',
      category: '',
      city: '',
      eventType: '',
      minPrice: '',
      maxPrice: '',
      minRating: '',
      verified: '',
      sort: 'rating',
      page: 1,
    });
    setSearchParams({});
  };

  const toggleFavorite = async (artistId) => {
    if (!user) { toast.error('Sign in to save favorites.'); return; }
    const isFav = favorites.has(artistId);
    try {
      if (isFav) {
        await miscAPI.removeFavorite(artistId);
        setFavorites(prev => { const n = new Set(prev); n.delete(artistId); return n; });
        toast.success('Removed from favorites.');
      } else {
        await miscAPI.addFavorite(artistId);
        setFavorites(prev => new Set([...prev, artistId]));
        toast.success('Added to favorites!');
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update favorites.');
    }
  };

  const sheetFilterCount = [filters.category, filters.city, filters.eventType, filters.minPrice || filters.maxPrice, filters.minRating, filters.verified].filter(Boolean).length;
  const hasActiveFilters = Boolean(filters.search) || sheetFilterCount > 0;
  const activeTier = TIERS.find((t) => t.id === filters.tier) || TIERS[0];
  const chips = [
    filters.search && ['search', `“${filters.search}”`],
    filters.category && ['category', filters.category],
    filters.city && ['city', filters.city],
    filters.eventType && ['eventType', filters.eventType],
    filters.minPrice && ['minPrice', `From ₹${Number(filters.minPrice).toLocaleString('en-IN')}`],
    filters.maxPrice && ['maxPrice', `Up to ₹${Number(filters.maxPrice).toLocaleString('en-IN')}`],
    filters.minRating && ['minRating', `${filters.minRating}+ stars`],
    filters.verified && ['verified', 'Verified only'],
  ].filter(Boolean);

  // The filter sheet covers the page on phones, so the page behind it must not scroll
  useEffect(() => {
    if (!showFilters) return undefined;
    const closeOnEscape = (e) => e.key === 'Escape' && setShowFilters(false);
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [showFilters]);

  const goToPage = (page) => {
    setFilters((p) => ({ ...p, page }));
    window.scrollTo({ top: 0 });
  };

  return (
    <div>
      <Navbar />
      <div className="explore">
        <header className="explore__header">
          <div className="container">
            <div className="explore__top">
              <div>
                <h1>Explore artists</h1>
                <p>Find singers, bands, dancers, DJs and comedians for your event.</p>
              </div>
            <div className="explore__search">
              <Search size={18} aria-hidden="true" />
              <input
                className="form-input"
                type="text"
                aria-label="Search artists"
                placeholder="Search by name, category or city"
                value={filters.search}
                onChange={(e) => updateFilter('search', e.target.value)}
              />
              {filters.search && (
                <button type="button" aria-label="Clear search" onClick={() => updateFilter('search', '')}><X size={18} /></button>
              )}
            </div>
            </div>
            <div className="explore__cats" role="group" aria-label="Category">
              <button type="button" aria-pressed={!filters.category} className={filters.category ? '' : 'active'} onClick={() => updateFilter('category', '')}>All</button>
              {CATEGORIES.map((category) => {
                const Icon = CATEGORY_ICONS[category];
                const on = filters.category === category;
                return (
                  <button key={category} type="button" aria-pressed={on} className={on ? 'active' : ''} onClick={() => updateFilter('category', on ? '' : category)}>
                    <Icon size={18} /> {category === 'DJ' ? 'DJs' : `${category}s`}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        <div className="container explore__layout">
          {showFilters && <div className="explore__backdrop" onClick={() => setShowFilters(false)} />}
          <aside className={`explore__filters${showFilters ? ' open' : ''}`} aria-label="Filters">
            <div className="explore__filters-head">
              <h2>Filters</h2>
              {sheetFilterCount > 0 && <button type="button" className="explore__clear" onClick={clearFilters}>Clear all</button>}
              <button type="button" className="explore__close" aria-label="Close filters" onClick={() => setShowFilters(false)}><X size={22} /></button>
            </div>

            <div className="explore__filters-body">
              <ChoiceOrText label="Category" value={filters.category} options={CATEGORIES} anyLabel="All categories" placeholder="e.g. Flutist, Anchor" onChange={(v) => updateFilter('category', v)} />
              <ChoiceOrText label="City" value={filters.city} options={CITIES} anyLabel="All cities" placeholder="e.g. Vijayawada, Goa" onChange={(v) => updateFilter('city', v)} />
              <ChoiceOrText label="Event type" value={filters.eventType} options={EVENT_TYPES} anyLabel="All event types" placeholder="e.g. Sangeet, Dandiya" onChange={(v) => updateFilter('eventType', v)} />

              <fieldset className="explore__budget">
                <legend className="form-label">Budget (₹)</legend>
                <input className="form-input" type="number" inputMode="numeric" min="0" aria-label="Minimum budget" placeholder="Min" value={filters.minPrice} onChange={(e) => updateFilter('minPrice', e.target.value)} />
                <input className="form-input" type="number" inputMode="numeric" min="0" aria-label="Maximum budget" placeholder="Max" value={filters.maxPrice} onChange={(e) => updateFilter('maxPrice', e.target.value)} />
              </fieldset>

              <div className="form-group">
                <label className="form-label" htmlFor="explore-rating">Minimum rating</label>
                <select id="explore-rating" className="form-select" value={filters.minRating} onChange={(e) => updateFilter('minRating', e.target.value)}>
                  <option value="">Any rating</option>
                  <option value="4.5">4.5+ stars</option>
                  <option value="4.0">4.0+ stars</option>
                  <option value="3.5">3.5+ stars</option>
                </select>
              </div>

              <label className="explore__check">
                <input type="checkbox" checked={filters.verified === 'true'} onChange={(e) => updateFilter('verified', e.target.checked ? 'true' : '')} />
                Verified artists only
              </label>
            </div>

            <div className="explore__apply">
              <button type="button" className="btn btn-primary btn-full" onClick={() => setShowFilters(false)}>
                {loading ? 'Loading…' : `Show ${pagination.total} artist${pagination.total === 1 ? '' : 's'}`}
              </button>
            </div>
          </aside>

          <section className="explore__results" aria-label="Artists">
            <div className="explore__tiers" role="group" aria-label="Artist type">
              {TIERS.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={activeTier.id === id} className={activeTier.id === id ? 'active' : ''} onClick={() => updateFilter('tier', id)}>
                  {label} <span>{tierCounts[id] || 0}</span>
                </button>
              ))}
            </div>
            {activeTier.note && <p className="explore__note">{activeTier.note}</p>}

            {/* The default order puts rated artists first, so new ones need a place of their own */}
            {!hasActiveFilters && filters.tier === 'all' && filters.sort === 'rating' && filters.page === 1 && pagination.pages > 1 && (
              <NewArtistsRow favorites={favorites} onFavoriteToggle={toggleFavorite} />
            )}

            <div className="explore__bar">
              <h2>{activeTier.label} <span aria-live="polite">{loading ? '' : pagination.total}</span></h2>
              <button type="button" className="btn btn-secondary explore__open" aria-expanded={showFilters} onClick={() => setShowFilters(true)}>
                <SlidersHorizontal size={16} /> Filters{sheetFilterCount > 0 ? ` (${sheetFilterCount})` : ''}
              </button>
              <select className="form-select" aria-label="Sort artists" value={filters.sort} onChange={(e) => updateFilter('sort', e.target.value)}>
                {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>

            {chips.length > 0 && (
              <div className="explore__chips">
                {chips.map(([key, label]) => (
                  <button key={key} type="button" aria-label={`Remove filter: ${label}`} onClick={() => updateFilter(key, '')}>{label} <X size={14} /></button>
                ))}
              </div>
            )}

            {loading ? (
              <div className="artist-grid" aria-busy="true">
                {[...Array(10)].map((_, i) => (
                  <div key={i} className="artist-card">
                    <div className="artist-card__image skeleton" />
                    <div className="artist-card__body">
                      <div className="skeleton" style={{ height: '18px', width: '80%' }} />
                      <div className="skeleton" style={{ height: '14px', width: '55%' }} />
                      <div className="skeleton" style={{ height: '18px', width: '40%', marginTop: '0.75rem' }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : artists.length === 0 ? (
              <EmptyState icon={Search} title="No artists match these filters" description="Try a wider budget, another city, or clear the filters."
                action={<button className="btn btn-secondary" onClick={clearFilters}>Clear all filters</button>} />
            ) : (
              <>
                <div className="artist-grid">
                  {artists.map((artist) => (
                    <ArtistCard key={artist.id} artist={artist} isFavorite={favorites.has(artist.id)} onFavoriteToggle={toggleFavorite} />
                  ))}
                </div>

                {pagination.pages > 1 && (
                  <nav className="explore__pages" aria-label="Pages">
                    <button className="btn btn-secondary" disabled={filters.page <= 1} onClick={() => goToPage(filters.page - 1)}><ChevronLeft size={16} /> Previous</button>
                    <span>Page {pagination.page} of {pagination.pages}</span>
                    <button className="btn btn-secondary" disabled={filters.page >= pagination.pages} onClick={() => goToPage(filters.page + 1)}>Next <ChevronRight size={16} /></button>
                  </nav>
                )}
              </>
            )}
          </section>
        </div>
      </div>
      <Footer />
    </div>
  );
}
