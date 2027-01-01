// GoArts AI - Premium Homepage (v3 — Business Plan Complete)
import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Search, Music, Mic2, Disc3, Dumbbell, Laugh, Zap, Star, Users, Shield,
  ArrowRight, ChevronRight, Sparkles, Check, Bot, Globe, BarChart2,
  CreditCard, FileText, Calendar, MapPin, Video, TrendingUp,
  Building2, GraduationCap, Utensils, Briefcase, HeartHandshake, PartyPopper,
  Landmark, BrainCircuit, Smartphone, Cpu, Megaphone
} from 'lucide-react';
import { Navbar, Footer, ArtistCard, formatINR } from '../components/shared';
import { artistsAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import CityPicker from '../components/CityPicker';

// Category icons & data (The 5-Color Swatch Theme)
const CATEGORIES = [
  { name: 'Singers', icon: Mic2, color: 'var(--accent)', artists: '120+', desc: 'Sid Sriram to Bollywood' },
  { name: 'Bands', icon: Music, color: 'var(--accent)', artists: '45+', desc: 'Anirudh Band & Live Acts' },
  { name: 'DJs', icon: Disc3, color: 'var(--accent)', artists: '88+', desc: 'Club & Wedding Mashups' },
  { name: 'Dancers', icon: Dumbbell, color: 'var(--accent)', artists: '65+', desc: 'Poorna Dance & Classical' },
  { name: 'Comedians', icon: Laugh, color: 'var(--color-success)', artists: '30+', desc: 'Stand-up & Corporate' },
  { name: 'Instrumentalists', icon: Music, color: 'var(--accent)', artists: '40+', desc: 'Sitar to Electric Violin' },
  { name: 'Magicians', icon: Sparkles, color: 'var(--accent)', artists: '20+', desc: 'Mentalism & Illusion' },
  { name: 'Cultural Troupes', icon: Users, color: 'var(--accent)', artists: '35+', desc: 'Folk & Regional Fusion' },
];

const TESTIMONIALS = [
  { name: 'Priya Sharma', event: 'Wedding Reception, Hyderabad', rating: 5, text: 'GoArts booked Poorna Dance Troupe and a fabulous singer for our wedding reception. Truly world-class coordination!', avatar: 'P' },
  { name: 'Rahul Verma', event: 'TechCorp Arena Gala, Bengaluru', rating: 5, text: 'We managed to book an arena live band and DJ within 48 hours through GoArts. The escrow security made budgeting completely effortless.', avatar: 'R' },
  { name: 'Ananya Reddy', event: 'College Festival, Chennai', rating: 5, text: 'The AI Event Planner helped us curate our college fest headliner lineup within budget. The crowd went completely wild!', avatar: 'A' },
];

const HOW_IT_WORKS = [
  { step: '01', title: 'Describe Your Event', desc: 'Tell our AI about your event type, date, city, budget, and the energy you envision.', color: 'var(--accent)' },
  { step: '02', title: 'Discover Matched Artists', desc: 'Our AI surfaces top compatible artists like Anirudh Band, Poorna Dance Troupe, and verified acts.', color: 'var(--accent)' },
  { step: '03', title: 'Book with Escrow Protection', desc: 'Review pricing, confirm the contract with guaranteed escrow protection, and enjoy an unforgettable show.', color: 'var(--accent)' },
];

const EVENT_VENUES = [
  { label: 'Weddings', icon: HeartHandshake, color: 'var(--accent)' },
  { label: 'Corporate Events', icon: Briefcase, color: 'var(--accent)' },
  { label: 'College Festivals', icon: GraduationCap, color: 'var(--accent)' },
  { label: 'Hotels & Resorts', icon: Building2, color: 'var(--accent)' },
  { label: 'Pubs & Lounges', icon: Utensils, color: 'var(--accent)' },
  { label: 'Government Events', icon: Landmark, color: 'var(--accent)' },
  { label: 'Private Parties', icon: PartyPopper, color: 'var(--accent)' },
  { label: 'Concerts & Festivals', icon: Music, color: 'var(--accent)' },
];

const MUSIC_PRICING_TABLE = [
  { service: 'Solo Singer', range: '₹5,000 - ₹25,000', icon: Mic2, color: 'var(--accent)' },
  { service: 'Duo Performers', range: '₹10,000 - ₹50,000', icon: Users, color: 'var(--accent)' },
  { service: 'Music Band', range: '₹20,000 - ₹2 Lakhs', icon: Music, color: 'var(--accent)' },
  { service: 'Celebrity Singer', range: '₹1 Lakh - ₹25 Lakhs', icon: Star, color: 'var(--accent)' },
  { service: 'DJ Nights', range: '₹10,000 - ₹5 Lakhs', icon: Disc3, color: 'var(--accent)' },
];

const ENTERTAINMENT_PRICING_TABLE = [
  { service: 'Stand-up Comedy', range: '₹10,000 - ₹2 Lakhs', icon: Laugh, color: 'var(--accent)' },
  { service: 'Dance Groups', range: '₹15,000 - ₹3 Lakhs', icon: Dumbbell, color: 'var(--accent)' },
  { service: 'Magicians', range: '₹10,000 - ₹1 Lakh', icon: Sparkles, color: 'var(--accent)' },
  { service: 'Cultural Acts', range: '₹5,000 - ₹2 Lakhs', icon: Globe, color: 'var(--accent)' },
];

const WORKFLOW_STEPS = [
  { step: '01', title: 'Customer Posts Event', desc: 'Share event type, date, city, budget, and audience size.' },
  { step: '02', title: 'AI Understands Requirements', desc: 'Our Gemini-powered engine parses your vision instantly.' },
  { step: '03', title: 'Shortlists Suitable Artists', desc: 'Top matching artists are ranked by compatibility score.' },
  { step: '04', title: 'Artists Submit Quotes', desc: 'Vetted performers send transparent proposals.' },
  { step: '05', title: 'Customer Selects Artist', desc: 'Compare portfolios, demos, and ratings side by side.' },
  { step: '06', title: 'Online Agreement Generated', desc: 'Digital contract created with all agreed terms.' },
  { step: '07', title: 'Payment Escrow', desc: 'Half upfront held securely until performance is confirmed.' },
  { step: '08', title: 'Performance Completed', desc: 'Artist performs at your event seamlessly.' },
  { step: '09', title: 'Final Payment Released', desc: 'Remaining balance released to the artist post-event.' },
  { step: '10', title: 'Ratings & Reviews', desc: 'Both parties review for community trust.' },
];

const AI_FEATURES = [
  { title: 'AI Artist Matching Engine', icon: BrainCircuit, color: 'var(--accent)', desc: 'Enter Event Type, City, Budget, Language Preference & Audience Size (e.g. Wedding + Hyderabad + ₹50K) — AI recommends Telugu Bands, DJs & Folk acts.' },
  { title: 'AI Event Planner', icon: Sparkles, color: 'var(--accent)', desc: 'Describe your event in plain language ("college fest for 2000 students") and get Artist List, Budget Estimate, Stage Requirements & Timeline.' },
  { title: 'AI Talent Rating System', icon: BarChart2, color: 'var(--accent)', desc: 'Evaluates Reviews, Audience Engagement, Booking Frequency, Social Media Growth & Professionalism to score every artist out of 100.' },
  { title: 'AI Audience Analytics', icon: TrendingUp, color: 'var(--accent)', desc: 'Tracks Crowd Reactions, Popular Songs, Event Attendance & Engagement Rate to deliver actionable performance intelligence to artists.' },
  { title: 'AI Chat Assistant (24x7)', icon: Bot, color: 'var(--accent)', desc: 'Available 24x7 with multilingual support — handles Artist Search, Event Booking, Quotations, Contracts, and Escrow Payments.' },
];

const AI_GROWTH_TOOLS = [
  { title: 'AI Video Reel Generator', desc: 'Creates promotional videos automatically.', link: '/ai-reel', icon: Video, color: 'var(--accent)', badge: 'Elite Tier' },
  { title: 'AI Poster Creator', desc: 'Generates event posters instantly.', link: '/ai-poster', icon: Sparkles, color: 'var(--accent)', badge: 'Elite Tier' },
  { title: 'AI Social Media Manager', desc: 'Schedules content, creates captions, suggests hashtags.', link: '/ai-social', icon: Megaphone, color: 'var(--accent)', badge: 'Elite Tier' },
  { title: 'AI Event Prediction', desc: 'Predicts demand, best event dates & revenue opportunity.', link: '/ai-ecosystem', icon: TrendingUp, color: 'var(--accent)', badge: 'AI Engine' },
];

const EXPANSION_PHASES = [
  { phase: 'Phase 1 — India', cities: ['Hyderabad', 'Chennai', 'Bengaluru', 'Mumbai', 'Delhi'], color: 'var(--accent)' },
  { phase: 'Phase 2 — South Asia', cities: ['Sri Lanka', 'Nepal', 'Bangladesh'], color: 'var(--accent)' },
  { phase: 'Phase 3 — Global', cities: ['UAE', 'Singapore', 'UK', 'USA'], color: 'var(--accent)' },
];

const ARTIST_BENEFITS = [
  { icon: FileText, label: 'Digital Portfolio', desc: 'Showcase your work with verified video reels' },
  { icon: CreditCard, label: 'Secure Payments', desc: 'Escrow-backed payouts — no chasing clients' },
  { icon: Sparkles, label: 'AI Promotion', desc: 'AI-powered matching puts you in front of bookers' },
  { icon: Calendar, label: 'Calendar Management', desc: 'Smart schedule & availability management' },
  { icon: BarChart2, label: 'Earnings Dashboard', desc: 'Track bookings and income in real time' },
  { icon: Globe, label: 'Brand Collaborations', desc: 'Unlock sponsored events and music brand deals' },
];

export default function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [establishedArtists, setEstablishedArtists] = useState([]);
  const [emergingArtists, setEmergingArtists] = useState([]);
  const [platformStats, setPlatformStats] = useState(null);
  const [searchForm, setSearchForm] = useState({ eventType: '', city: '', date: '', budget: '' });
  const [loading, setLoading] = useState(true);
  const [favorites, setFavorites] = useState(new Set());

  useEffect(() => {
    Promise.allSettled([
      artistsAPI.list({ tier: 'established', limit: 4 }),
      artistsAPI.list({ tier: 'emerging', limit: 4 }),
    ])
      .then(([estRes, emRes]) => {
        if (estRes.status === 'fulfilled') {
          setEstablishedArtists(estRes.value.data.artists || []);
          if (estRes.value.data.platformStats) setPlatformStats(estRes.value.data.platformStats);
        }
        if (emRes.status === 'fulfilled') {
          setEmergingArtists(emRes.value.data.artists || []);
          if (!platformStats && emRes.value.data.platformStats) setPlatformStats(emRes.value.data.platformStats);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchForm.eventType) params.set('eventType', searchForm.eventType);
    if (searchForm.city) params.set('city', searchForm.city);
    if (searchForm.budget) params.set('maxPrice', searchForm.budget);
    navigate(`/artists?${params.toString()}`);
  };

  const handleAISearch = () => {
    navigate('/ai-planner', { state: searchForm });
  };

  return (
    <div>
      <Navbar transparent />

      {/* ── Hero ────────────────────────────────────────────── */}
      <section className="home-hero">
        <div className="container">
          <div>
            <h1>Where talent meets <em>opportunity.</em></h1>
            <p>Find and book singers, bands, dancers, DJs and comedians across India. Pay half in advance and the rest after the show.</p>

            {/* Search Bar */}
            <div className="home-hero__search">
              <form onSubmit={handleSearch}>
                <div>
                  <div className="form-label">Event Type</div>
                  <select className="form-select" value={searchForm.eventType} onChange={e => setSearchForm(p => ({ ...p, eventType: e.target.value }))}>
                    <option value="">Any Event</option>
                    {['Wedding', 'Corporate Event', 'College Festival', 'Concert', 'Birthday Party', 'Brand Launch', 'Hotel Event', 'Government Event', 'Pub Night', 'Private Party'].map(e => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>

                <div>
                  <div className="form-label">City</div>
                  <CityPicker
                    label={null}
                    value={searchForm.city}
                    onChange={(cityVal) => setSearchForm(p => ({ ...p, city: cityVal }))}
                    emptyLabel="Any City"
                    showIcon={false}
                    placeholder="Type any city..."
                  />
                </div>

                <div>
                  <div className="form-label">Max Budget</div>
                  <select className="form-select" value={searchForm.budget} onChange={e => setSearchForm(p => ({ ...p, budget: e.target.value }))}>
                    <option value="">Any Budget</option>
                    <option value="50000">Under ₹50,000</option>
                    <option value="100000">Under ₹1 Lakh</option>
                    <option value="500000">Under ₹5 Lakhs</option>
                    <option value="2000000">Under ₹20 Lakhs (Concerts)</option>
                  </select>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', alignSelf: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary">
                    <Search size={18} /> Search
                  </button>
                  <button type="button" onClick={handleAISearch} className="btn btn-secondary" >
                    Plan with AI
                  </button>
                </div>
              </form>
            </div>

            {/* Trust indicators (Genuine live platform counters) */}
            <div className="home-hero__stats">
              {[
                [platformStats ? `${platformStats.totalArtists}` : '—', 'Verified Artists'],
                [platformStats ? `${platformStats.completedBookings} / ${platformStats.totalBookings}` : '—', 'Completed / Total Shows'],
                [platformStats ? (platformStats.avgRating > 0 ? `${platformStats.avgRating}★` : 'New') : '—', 'Avg Client Rating'],
                [platformStats ? `${platformStats.activeCities}` : '—', 'Active Cities'],
              ].map(([num, label]) => (
                <div key={label}><strong>{num}</strong> <span>{label}</span></div>
              ))}
            </div>
          </div>
        </div>

      </section>

      {/* ── Categories ───────────────────────────────────────── */}
      <section className="section" style={{ background: 'var(--color-midnight)' }}>
        <div className="container">
          <div className="section-header">
            <div className="section-header__label"><Music size={12} /> Explore by Discipline</div>
            <h2 className="section-header__title" style={{ color: 'var(--text-primary)' }}>Find the Right Performer<br />for Every Occasion</h2>
            <p className="section-header__subtitle" style={{ color: 'var(--text-secondary)' }}>From high-energy rock arenas to intimate classical recitals and viral dance acts.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))', gap: '1rem' }}>
            {CATEGORIES.map(({ name, icon: Icon, color, desc }) => {
              const singularCat = name.replace(/s$/, '');
              const liveCount = platformStats?.categoryCounts?.[singularCat];
              return (
              <Link key={name} to={`/artists?category=${encodeURIComponent(singularCat)}`}
                style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', textDecoration: 'none', transition: 'all 0.25s', display: 'block', cursor: 'pointer', boxShadow: 'var(--shadow-sm)' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = color;   }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = 'var(--shadow-sm)'; }}>
                <div style={{ width: '52px', height: '52px', background: `color-mix(in srgb, ${color} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 25%, transparent)`, borderRadius: 'var(--radius-lg)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
                  <Icon size={24} color={color} />
                </div>
                <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '0.25rem' }}>{name}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>{desc}</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.75rem', color, fontWeight: 700 }}>{liveCount !== undefined ? `${liveCount} verified artist${liveCount === 1 ? '' : 's'}` : 'Explore'}</span>
                  <ChevronRight size={16} color={color} />
                </div>
              </Link>
            );})}
          </div>
        </div>
      </section>

      {/* ── Section 1: Famous & Established Headline Artists ── */}
      <section className="section" style={{ background: 'var(--color-deep)' }}>
        <div className="container">
          <div className="section-header" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.5rem' }}>
            <div>
              <div className="section-header__label">
                Authenticated Headliners
              </div>
              <h2 className="section-header__title" style={{ color: 'var(--text-primary)', margin: '0.5rem 0' }}>
                Famous & Established Artists
              </h2>
              <p className="section-header__subtitle" style={{ color: 'var(--text-secondary)', margin: 0 }}>
                Recognized celebrities, arena bands & iconic performers with verified identity and stadium track records.
              </p>
            </div>
            <Link to="/artists?tier=established" className="btn btn-outline btn-sm" style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}>
              View All Established Acts <ArrowRight size={14} />
            </Link>
          </div>

          <div className="artist-grid">
            {establishedArtists.map((artist) => (
              <ArtistCard
                key={artist.id}
                artist={artist}
                isFavorite={favorites.has(artist.id)}
                onFavoriteToggle={(id) => setFavorites(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; })}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ── Section 2: Emerging & New Talent Spotlight ─────────── */}
      <section className="section" style={{ background: 'var(--color-midnight)', borderTop: '1px solid var(--color-border)' }}>
        <div className="container">
          <div className="section-header" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.5rem' }}>
            <div>
              <div className="section-header__label">
                Rising Talent Showcase
              </div>
              <h2 className="section-header__title" style={{ color: 'var(--text-primary)', margin: '0.5rem 0' }}>
                Emerging & New Talent
              </h2>
              <p className="section-header__subtitle" style={{ color: 'var(--text-secondary)', margin: 0 }}>
                Upcoming singers, independent bands, campus favorites, and fresh voices evaluated on skill, reels, and crowd reviews.
              </p>
            </div>
            <Link to="/artists?tier=emerging" className="btn btn-outline btn-sm" style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}>
              Discover Emerging Talent <ArrowRight size={14} />
            </Link>
          </div>

          <div className="artist-grid">
            {emergingArtists.map((artist) => (
              <ArtistCard
                key={artist.id}
                artist={artist}
                isFavorite={favorites.has(artist.id)}
                onFavoriteToggle={(id) => setFavorites(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; })}
              />
            ))}
          </div>

          <div style={{ textAlign: 'center', marginTop: '3rem' }}>
            <Link to="/artists" className="btn btn-primary btn-lg">
              Explore All Artists ({establishedArtists.length + emergingArtists.length}+) <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>

      {/* ── AI Event Planner Promo ──────────────────────────── */}
      <section className="section" style={{ background: 'var(--color-midnight)' }}>
        <div className="container">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 'clamp(2rem, 4vw, 4rem)', alignItems: 'center' }}>
            <div>
              <div className="section-header__label">
                <Sparkles size={12} color="var(--accent)" /> AI-Powered Planning
              </div>
              <h2 style={{ fontSize: 'clamp(1.75rem, 4vw, 2.5rem)', fontWeight: 700, lineHeight: 1.2, marginBottom: '1.25rem', color: 'var(--text-primary)' }}>
                Plan Your Entire Event with
                <span style={{ display: 'block', color: 'var(--accent)' }}>One Smart Prompt</span>
              </h2>
              <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: '2rem', fontSize: '1.05rem' }}>
                Describe your dream concert or celebration in natural language. Our AI engine evaluates your vision, curates top headline acts like The Anirudh Band or Poorna Dance Troupe, allocates your budget intelligently, and formats a production schedule.
              </p>
              <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '2rem' }}>
                {['Natural language event prompt parsing', 'Celebrity talent matching & rider checklist', 'Budget allocation across headline & supporting acts', 'Technical stage PA & lighting verification', 'Escrow milestone-backed contracts'].map(item => (
                  <li key={item} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                    <div style={{ width: '20px', height: '20px', background: 'rgba(var(--accent-rgb), 0.07)', border: '1px solid var(--color-border)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Check size={11} color="var(--accent)" strokeWidth={3} />
                    </div>
                    {item}
                  </li>
                ))}
              </ul>
              <Link to="/ai-planner" className="btn btn-primary btn-lg"><Sparkles size={18} /> Launch AI Event Planner</Link>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '2rem', boxShadow: 'var(--shadow-md)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
                <div style={{ width: '40px', height: '40px', background: 'var(--accent-fill)', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Sparkles size={20} color="white" />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>GoArts Event Engine</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Realtime Talent Matching Engine</div>
                </div>
              </div>
              <div style={{ background: 'var(--color-deep)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1rem' }}>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-primary)', fontStyle: 'italic', lineHeight: 1.6 }}>
                  "We want a high-voltage youth college fest in Hyderabad for 5,000 students. We want an arena live band headliner (Anirudh or DSP style), plus Poorna Dance Troupe for an explosive fusion opening."
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <div style={{ width: '8px', height: '8px', background: 'var(--success-fill)', borderRadius: '50%', animation: 'pulse 2s infinite' }} />
                <span style={{ fontSize: '0.8rem', color: 'var(--color-success)', fontWeight: 600 }}>Optimal acts matched (99% confidence)...</span>
              </div>
              {[
                { cat: 'Rockstar Arena Headliner', artist: 'The Anirudh Band - Live', price: '₹18,00,000', match: '99%' },
                { cat: 'Cinematic Dance Troupe', artist: 'Poorna Dance Troupe - Fusion', price: '₹1,50,000', match: '98%' },
                { cat: 'Soul & Carnatic Live', artist: 'Sid Sriram - Soul Live', price: '₹8,50,000', match: '95%' }
              ].map((r, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', marginBottom: '0.5rem', border: '1px solid var(--color-border)', boxShadow: 'var(--shadow-sm)' }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 700 }}>{r.cat}</div>
                    <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)' }}>{r.artist}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Starting {r.price}</div>
                  </div>
                  <div style={{ background: 'rgba(var(--accent-rgb), 0.07)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '0.25rem 0.6rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent)' }}>{r.match}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Testimonials ─────────────────────────────────────── */}
      <section className="section" style={{ background: 'var(--color-deep)' }}>
        <div className="container">
          <div className="section-header">
            <div className="section-header__label"><Star size={12} /> Verified Reviews</div>
            <h2 className="section-header__title" style={{ color: 'var(--text-primary)' }}>Events That Created History</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1.5rem' }}>
            {TESTIMONIALS.map(({ name, event, rating, text, avatar }) => (
              <div key={name} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.75rem', transition: 'all 0.25s', boxShadow: 'var(--shadow-sm)' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(var(--accent-rgb), 0.07)';  }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.transform = ''; }}>
                <div style={{ display: 'flex', gap: '3px', marginBottom: '1rem' }}>
                  {Array(rating).fill(null).map((_, i) => <Star key={i} size={14} color="var(--accent)" fill="var(--accent)" />)}
                </div>
                <p style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', lineHeight: 1.7, fontStyle: 'italic', marginBottom: '1.5rem' }}>"{text}"</p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ width: '40px', height: '40px', background: 'var(--accent-fill)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '1rem', color: 'white', flexShrink: 0 }}>{avatar}</div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{event}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Become an Artist CTA ──────────────────────────────── */}
      <section className="section" style={{ background: 'var(--color-midnight)' }}>
        <div className="container" style={{ textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(var(--accent-rgb), 0.07)', border: '1px solid var(--color-border)', borderRadius: '999px', padding: '0.4rem 1.1rem', marginBottom: '1.5rem' }}>
            <Mic2 size={14} color="var(--accent)" />
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent)' }}>For Headline & Emerging Artists</span>
          </div>
          <h2 style={{ fontSize: 'clamp(1.75rem, 4vw, 2.5rem)', fontWeight: 700, marginBottom: '1rem', color: 'var(--text-primary)' }}>
            Share Your Art with<br />
            <span style={{ color: 'var(--accent)' }}>Thousands of Event Organizers</span>
          </h2>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '520px', margin: '0 auto 2.5rem', lineHeight: 1.7 }}>
            Join India's premiere talent platform. Showcase verified video reels, configure multi-tier packages, and secure bookings with escrow transparency.
          </p>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/register?role=artist" className="btn btn-terracotta btn-xl"><Music size={18} /> Join as Talent</Link>
            <Link to="/artists" className="btn btn-secondary btn-xl">Explore the Roster</Link>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '3rem', marginTop: '3rem', flexWrap: 'wrap' }}>
            {[['Zero listing fee', 'Free registration and instant portfolio listing'], ['Smart schedule management', 'Calendar sync, technical riders & contracts'], ['15% platform commission', 'Strictly on successful payouts — no hidden charges']].map(([title, desc]) => (
              <div key={title} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ width: '20px', height: '20px', background: 'rgba(var(--accent-rgb), 0.07)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Check size={11} color="var(--accent)" strokeWidth={3} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{title}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── EVENT VENUES ──────────────────────────────────────────────────── */}
      <section className="section" style={{ background: 'var(--color-deep)' }}>
        <div className="container">
          <div className="section-header">
            <div className="section-header__label">
              <MapPin size={12} /> Where We Perform
            </div>
            <h2 className="section-header__title" style={{ color: 'var(--text-primary)' }}>Every Venue. Every Occasion.</h2>
            <p className="section-header__subtitle" style={{ color: 'var(--text-secondary)' }}>From intimate private parties to large-scale government galas — GoArts has you covered.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
            {EVENT_VENUES.map(({ label, icon: Icon, color }) => (
              <Link key={label} to={`/artists?eventType=${encodeURIComponent(label)}`}
                style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.875rem', transition: 'all 0.22s', boxShadow: 'var(--shadow-sm)' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = color;  }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.transform = ''; }}>
                <div style={{ width: '44px', height: '44px', background: `color-mix(in srgb, ${color} 10%, transparent)`, borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon size={22} color={color} />
                </div>
                <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{label}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── AI FEATURES ──────────────────────────────────────────────────────── */}
      <section className="section" style={{ background: 'var(--color-midnight)' }}>
        <div className="container">
          <div className="section-header">
            <div className="section-header__label">
              <BrainCircuit size={12} /> AI Ecosystem
            </div>
            <h2 className="section-header__title" style={{ color: 'var(--text-primary)' }}>Powered by AI.<br />Built for Entertainment.</h2>
            <p className="section-header__subtitle" style={{ color: 'var(--text-secondary)' }}>GoArts handles every stage — from discovery to booking to post-event analytics.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '1.25rem', marginBottom: '2.5rem' }}>
            {AI_FEATURES.map(({ title, icon: Icon, color, desc }) => (
              <div key={title} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.75rem', boxShadow: 'var(--shadow-sm)', transition: 'all 0.25s' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = color;  }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.transform = ''; }}>
                <div style={{ width: '52px', height: '52px', background: `color-mix(in srgb, ${color} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 25%, transparent)`, borderRadius: 'var(--radius-lg)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.25rem' }}>
                  <Icon size={26} color={color} />
                </div>
                <h3 style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }}>{title}</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.6 }}>{desc}</p>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '2.5rem', marginBottom: '2rem' }}>
            <h3 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', textAlign: 'center', marginBottom: '1.25rem' }}>AI Features for Growth</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '1rem' }}>
              {AI_GROWTH_TOOLS.map(({ title, desc, link, icon: Icon, color, badge }) => (
                <Link key={title} to={link} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.35rem', textDecoration: 'none', display: 'flex', alignItems: 'flex-start', gap: '0.9rem', boxShadow: 'var(--shadow-sm)' }}>
                  <div style={{ width: '44px', height: '44px', background: `color-mix(in srgb, ${color} 10%, transparent)`, borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon size={22} color={color} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{title}</span>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.12rem 0.45rem', borderRadius: '999px', background: `color-mix(in srgb, ${color} 10%, transparent)`, color }}>{badge}</span>
                    </div>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>{desc}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div style={{ textAlign: 'center', marginTop: '2rem', display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/ai-planner" className="btn btn-primary btn-lg"><Sparkles size={18} /> Launch AI Event Planner</Link>
            <Link to="/ai-ecosystem" className="btn btn-secondary btn-lg"><BrainCircuit size={18} /> Explore Full AI Ecosystem</Link>
          </div>
        </div>
      </section>

      {/* ── PLATFORM WORKFLOW ───────────────────────────────────────────────── */}
      <section className="section" style={{ background: 'var(--color-deep)' }}>
        <div className="container">
          <div className="section-header">
            <div className="section-header__label">
              <Zap size={12} /> Platform Workflow
            </div>
            <h2 className="section-header__title" style={{ color: 'var(--text-primary)' }}>From Idea to Standing Ovation<br />in 10 Simple Steps</h2>
            <p className="section-header__subtitle" style={{ color: 'var(--text-secondary)' }}>GoArts manages every step — discovery, booking, escrow, performance, and reviews.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '1rem' }}>
            {WORKFLOW_STEPS.map(({ step, title, desc }, idx) => {
              const colors = ['var(--accent)','var(--accent)','var(--accent)','var(--accent)','var(--accent)','var(--accent)','var(--accent)','var(--accent)','var(--accent)','var(--accent)'];
              const color = colors[idx % colors.length];
              return (
                <div key={step} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', position: 'relative', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
                  <div style={{ fontSize: '2.5rem', fontWeight: 700, color: `color-mix(in srgb, ${color} 10%, transparent)`, position: 'absolute', top: '0.75rem', right: '1rem', lineHeight: 1, userSelect: 'none' }}>{step}</div>
                  <div style={{ width: '36px', height: '36px', background: `color-mix(in srgb, ${color} 10%, transparent)`, borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.875rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color }}>{step}</span>
                  </div>
                  <h4 style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>{title}</h4>
                  <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>{desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── TRANSPARENT PRICING (SECTION 3: SERVICES OFFERED) ───────────────── */}
      <section className="section" style={{ background: 'var(--color-midnight)' }}>
        <div className="container">
          <div className="section-header">
            <div className="section-header__label">
              <CreditCard size={12} /> Services Offered
            </div>
            <h2 className="section-header__title" style={{ color: 'var(--text-primary)' }}>Official Category Price Ranges</h2>
            <p className="section-header__subtitle" style={{ color: 'var(--text-secondary)' }}>Standardized pricing bands across Music and Entertainment categories — transparent for both artists and event organizers.</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '2rem', marginBottom: '1.5rem' }}>
            {/* Music Category */}
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.75rem', boxShadow: 'var(--shadow-sm)' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Music size={18} color="var(--accent)" /> Music Category
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {MUSIC_PRICING_TABLE.map(({ service, range, icon: Icon, color }) => (
                  <div key={service} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                      <div style={{ width: '40px', height: '40px', background: `color-mix(in srgb, ${color} 10%, transparent)`, borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Icon size={19} color={color} />
                      </div>
                      <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{service}</span>
                    </div>
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color, whiteSpace: 'nowrap' }}>{range}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Entertainment Category */}
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.75rem', boxShadow: 'var(--shadow-sm)' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Sparkles size={18} color="var(--accent)" /> Entertainment Category
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {ENTERTAINMENT_PRICING_TABLE.map(({ service, range, icon: Icon, color }) => (
                  <div key={service} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                      <div style={{ width: '40px', height: '40px', background: `color-mix(in srgb, ${color} 10%, transparent)`, borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Icon size={19} color={color} />
                      </div>
                      <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{service}</span>
                    </div>
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color, whiteSpace: 'nowrap' }}>{range}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <p style={{ textAlign: 'center', marginTop: '1.5rem', color: 'var(--text-muted)', fontSize: '0.825rem' }}>
            Every artist sets their starting price strictly within their category range. 10–20% platform commission applies per confirmed booking (10% Elite, 12% Pro, 15% Basic, 20% Standard).
          </p>
        </div>
      </section>

      {/* ── ECOSYSTEM ARCHITECTURE & CLOUD STACK (SECTIONS 5, 6, 7) ──────── */}
      <section className="section" style={{ background: 'var(--color-deep)' }}>
        <div className="container">
          <div className="section-header">
            <div className="section-header__label">
              <Cpu size={12} /> Platform & Technology Ecosystem
            </div>
            <h2 className="section-header__title" style={{ color: 'var(--text-primary)' }}>Customer App, Artist App & Admin Cloud</h2>
            <p className="section-header__subtitle" style={{ color: 'var(--text-secondary)' }}>Built for web and mobile scale on ReactJS, Flutter, Node.js, Express.js, PostgreSQL, MongoDB, and Microsoft Azure AI.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '1.25rem' }}>
            {[
              {
                title: 'Customer App Experience',
                icon: Smartphone,
                color: 'var(--accent)',
                items: ['Browse Artists & Watch Demo Videos', 'AI Recommendations & Event Budget Calculator', 'Instant Booking & Secure 50/50 Escrow Payments', 'Live Event Tracking, Contract Management & Reviews'],
              },
              {
                title: 'Artist App Command',
                icon: Mic2,
                color: 'var(--accent)',
                items: ['Create Artist Profile & Upload Performance Videos', 'Manage Calendar & Accept Bookings', 'Earnings Dashboard & Fan Management', 'AI Performance Insights & Social Media Integration'],
              },
              {
                title: 'Admin Intelligence & Cloud Stack',
                icon: Shield,
                color: 'var(--color-success)',
                items: ['Trending Genres, Popular Locations & Demand Heatmaps', 'Revenue Forecasting & KYC Verification Governance', 'Microsoft Azure: OpenAI, AI Vision, Media Services & Maps', 'ReactJS + Flutter + Node.js / Express + PostgreSQL & MongoDB'],
              },
            ].map(({ title, icon: Icon, color, items }) => (
              <div key={title} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.6rem', boxShadow: 'var(--shadow-sm)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1rem' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', background: `color-mix(in srgb, ${color} 10%, transparent)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon size={20} color={color} />
                  </div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>{title}</h3>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  {items.map((item) => (
                    <div key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                      <Check size={14} color={color} style={{ flexShrink: 0, marginTop: '3px' }} />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── ARTIST BENEFITS ──────────────────────────────────────────────────── */}
      <section className="section" style={{ background: 'var(--color-deep)' }}>
        <div className="container">
          <div className="section-header">
            <div className="section-header__label">
              <Mic2 size={12} /> For Artists
            </div>
            <h2 className="section-header__title" style={{ color: 'var(--text-primary)' }}>Everything an Artist Needs<br />
              <span style={{ color: 'var(--accent)' }}>to Grow & Earn</span>
            </h2>
            <p className="section-header__subtitle" style={{ color: 'var(--text-secondary)' }}>Digital portfolio, AI promotion, secure payments, and brand collaborations — all in one platform.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: '1rem', marginBottom: '2.5rem' }}>
            {ARTIST_BENEFITS.map(({ icon: Icon, label, desc }) => (
              <div key={label} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', display: 'flex', gap: '0.875rem', boxShadow: 'var(--shadow-sm)' }}>
                <div style={{ width: '40px', height: '40px', background: 'rgba(var(--accent-rgb), 0.07)', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon size={20} color="var(--accent)" />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.25rem' }}>{label}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{desc}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ textAlign: 'center' }}>
            <Link to="/register?role=artist" className="btn btn-terracotta btn-xl"><Music size={18} /> Join as Talent</Link>
          </div>
        </div>
      </section>

      {/* ── EXPANSION ROADMAP ────────────────────────────────────────────────── */}
      <section className="section" style={{ background: 'var(--color-midnight)' }}>
        <div className="container">
          <div className="section-header">
            <div className="section-header__label">
              <Globe size={12} /> Expansion Roadmap
            </div>
            <h2 className="section-header__title" style={{ color: 'var(--text-primary)' }}>Growing from India<br />to the World</h2>
            <p className="section-header__subtitle" style={{ color: 'var(--text-secondary)' }}>Starting with India's top cities and scaling globally — Phase by Phase.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1.5rem' }}>
            {EXPANSION_PHASES.map(({ phase, cities, color }) => (
              <div key={phase} style={{ background: 'var(--color-card)', border: `1px solid color-mix(in srgb, ${color} 25%, transparent)`, borderRadius: 'var(--radius-lg)', padding: '1.75rem', boxShadow: 'var(--shadow-sm)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                  <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: color, boxShadow: 'none' }} />
                  <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{phase}</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {cities.map(city => (
                    <span key={city} style={{ background: `color-mix(in srgb, ${color} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 25%, transparent)`, borderRadius: '999px', padding: '0.3rem 0.75rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>{city}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── GOARTS STUDIO ────────────────────────────────────────────────────── */}
      <section className="section" style={{ background: 'var(--color-deep)' }}>
        <div className="container">
          <div style={{ background: 'rgba(var(--accent-rgb), 0.07)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: 'clamp(1.5rem, 3vw, 3rem)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 'clamp(1.5rem, 3vw, 3rem)', alignItems: 'center', boxShadow: 'var(--shadow-md)' }}>
            <div>
              <div className="section-header__label">
                <Video size={12} /> GoArts Studio Division
              </div>
              <h2 style={{ fontSize: 'clamp(1.5rem, 3.5vw, 2.2rem)', fontWeight: 700, lineHeight: 1.25, marginBottom: '1rem', color: 'var(--text-primary)' }}>
                Beyond Booking —<br />
                <span style={{ color: 'var(--accent)' }}>A Full Creative Studio</span>
              </h2>
              <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: '1.75rem', fontSize: '0.95rem' }}>
                GoArts Studios is an additional revenue vertical providing end-to-end creative production services for artists and brands.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.6rem' }}>
                {['Music Recording', 'Podcast Production', 'Video Production', 'Artist Branding', 'Digital Marketing', 'Album Launch Management'].map(s => (
                  <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-primary)' }}>
                    <Check size={14} color="var(--color-success)" />
                    <span>{s}</span>
                  </div>
                ))}
              </div>
            </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {[
                { label: 'Basic Plan', price: '₹999/mo', features: 'Artist Profile listing', color: 'var(--accent)' },
                { label: 'Pro Plan', price: '₹2,999/mo', features: 'Featured Listings + Priority Visibility', color: 'var(--accent)' },
                { label: 'Elite Plan', price: '₹9,999/mo', features: 'AI Marketing + Lead Generation + Brand Partnerships', color: 'var(--accent)' },
              ].map(({ label, price, features, color }) => (
                <div key={label} style={{ background: 'var(--color-card)', border: `1px solid color-mix(in srgb, ${color} 25%, transparent)`, borderRadius: 'var(--radius-lg)', padding: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: 'var(--shadow-sm)' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{label}</div>
                    <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{features}</div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '1.05rem', color }}>{price}</div>
                </div>
              ))}
              <Link to="/premium" className="btn btn-primary btn-full" style={{ marginTop: '0.25rem' }}>
                Explore Plans, Brand Ads & Sponsorships <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
