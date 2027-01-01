// GoArts AI Ecosystem - Comprehensive AI Tools Hub
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Navbar, Footer } from '../components/shared';
import { aiAPI, artistsAPI, adminAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import CityPicker from '../components/CityPicker';
import {
  Brain,
  Zap,
  Star,
  BarChart2,
  Calendar,
  Users,
  MapPin,
  Music,
  DollarSign,
  ChevronRight,
  Loader2,
  AlertCircle,
  TrendingUp,
  Target,
  Award,
  Sparkles,
  Flame,
  Repeat,
  Mic2,
  ThumbsUp,
  Volume2,
  Radio,
  CheckCircle2,
  Video,
  Image,
  Share2,
  Crown,
} from 'lucide-react';
import toast from 'react-hot-toast';

const TABS = [
  { id: 'matching', label: 'AI Artist Matching', icon: Zap },
  { id: 'planner', label: 'AI Event Planner', icon: Calendar },
  { id: 'rating', label: 'AI Talent Rating', icon: Star },
  { id: 'analytics', label: 'Audience Analytics', icon: BarChart2 },
  { id: 'prediction', label: 'Event Prediction', icon: TrendingUp },
];

const EVENT_TYPES = ['Wedding', 'College Festival', 'Corporate Event', 'Birthday Party', 'Concert', 'Cultural Event', 'Brand Launch', 'Anniversary'];
const CATEGORIES = ['Singer', 'Band', 'DJ', 'Dancer', 'Comedian', 'Instrumentalist', 'Magician', 'Cultural Troupe'];
const CITIES = ['Hyderabad', 'Mumbai', 'Delhi', 'Bengaluru', 'Chennai', 'Pune', 'Kolkata', 'Ahmedabad'];
const LANGUAGES = ['Telugu', 'Hindi', 'Tamil', 'Kannada', 'English', 'Gujarati', 'Marathi', 'Punjabi'];

export const generateAvatarSvg = (name = 'Artist', category = 'Performer', size = 200) => {
  const safeName = (name && typeof name === 'string' && name.trim()) ? name.trim() : 'Artist';
  const initials = safeName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase() || 'GA';
  
  const gradients = [
    ['var(--accent)', 'var(--accent)'],
    ['var(--accent)', 'var(--color-error)'],
    ['var(--color-success)', 'var(--color-success)'],
    ['var(--accent)', 'var(--accent)'],
    ['var(--accent)', 'var(--accent)'],
  ];
  let hash = 0;
  for (let i = 0; i < safeName.length; i++) hash = (hash << 5) - hash + safeName.charCodeAt(i);
  const [c1, c2] = gradients[Math.abs(hash) % gradients.length];
  const catLabel = (category || 'Talent').toUpperCase();
  const gradId = 'ga_g_' + Math.abs(hash);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs>
      <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="${size}" height="${size}" rx="${size > 80 ? 18 : 10}" fill="${c1}"/>
    <rect width="${size}" height="${size}" rx="${size > 80 ? 18 : 10}" fill="url(#${gradId})"/>
    <text x="50%" y="46%" font-family="system-ui, -apple-system, sans-serif" font-weight="900" font-size="${Math.round(size * 0.34)}" fill="#ffffff" dominant-baseline="central" text-anchor="middle">${initials}</text>
    <text x="50%" y="78%" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="${Math.max(9, Math.round(size * 0.11))}" fill="rgba(255,255,255,0.92)" letter-spacing="1px" dominant-baseline="central" text-anchor="middle">${catLabel}</text>
  </svg>`;
  try {
    const b64 = typeof window !== 'undefined' ? window.btoa(unescape(encodeURIComponent(svg))) : Buffer.from(svg).toString('base64');
    return `data:image/svg+xml;base64,${b64}`;
  } catch {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
};

const getArtistName = (artist) => {
  if (!artist) return 'Verified Artist';
  const candidate = (
    artist.displayName ||
    artist.name ||
    artist.stageName ||
    artist.userName ||
    ''
  ).trim();
  if (candidate && candidate.length > 0) return candidate;
  return artist.category ? `${artist.category} Performer` : 'GoArts Artist';
};

const getArtistImage = (artist) => {
  if (!artist) return generateAvatarSvg('Artist', 'Talent');
  const name = getArtistName(artist);
  const category = artist.category || 'Talent';
  const img = artist.image || artist.profileImage || artist.avatar || artist.images?.[0] || artist.userAvatar;
  return (img && typeof img === 'string' && img.trim().length > 0 && !img.includes('undefined')) ? img.trim() : generateAvatarSvg(name, category);
};

function ScoreBar({ score, max = 100, color = 'var(--accent)' }) {
  return (
    <div style={{ background: 'var(--color-surface)', borderRadius: '99px', height: '8px', overflow: 'hidden', flex: 1 }}>
      <div style={{ width: `${Math.min(100, (score / max) * 100)}%`, height: '100%', background: color, borderRadius: '99px', transition: 'width 0.8s ease' }} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// TAB 1: AI ARTIST MATCHING ENGINE
// ─────────────────────────────────────────────────────────────
function MatchingTab() {
  const [form, setForm] = useState({ eventType: '', category: '', city: '', budget: '', language: '', audienceSize: '', date: '' });
  const [isCustomEvent, setIsCustomEvent] = useState(false);
  const [customEvent, setCustomEvent] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleMatch = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const resolvedEventType = isCustomEvent ? customEvent.trim() : form.eventType;
      const { data } = await aiAPI.match({ ...form, eventType: resolvedEventType });
      setResult(data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Matching failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>AI Artist Matching Engine</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>Enter Event Type, City, Budget, Language Preference, and Audience Size — our AI recommends the top compatible performers.</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setIsCustomEvent(false);
            setForm({ eventType: 'Wedding', category: '', city: 'Hyderabad', budget: '50000', language: 'Telugu', audienceSize: '400', date: '' });
          }}
        >
          Try Example: Wedding + Hyderabad + ₹50K
        </button>
      </div>

      <form onSubmit={handleMatch} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
              <label className="form-label" style={{ margin: 0 }}>Event Type</label>
              <button
                type="button"
                onClick={() => {
                  setIsCustomEvent(!isCustomEvent);
                  if (!isCustomEvent) setCustomEvent(form.eventType || '');
                }}
                style={{ background: 'transparent', border: 'none', color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                {isCustomEvent ? '← Choose list' : 'Customized'}
              </button>
            </div>
            {isCustomEvent ? (
              <input
                className="form-input"
                placeholder="e.g. Sangeet, Housewarming, Dandiya"
                value={customEvent}
                onChange={e => setCustomEvent(e.target.value)}
                autoFocus
              />
            ) : (
              <select
                className="form-input"
                value={form.eventType}
                onChange={e => {
                  if (e.target.value === '__custom__') {
                    setIsCustomEvent(true);
                  } else {
                    setForm(p => ({ ...p, eventType: e.target.value }));
                  }
                }}
              >
                <option value="">Any event type</option>
                {EVENT_TYPES.map(et => <option key={et} value={et}>{et}</option>)}
                <option value="__custom__">Customized / Other Event...</option>
              </select>
            )}
          </div>
          <div>
            <label className="form-label">Performer Category</label>
            <select className="form-input" value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
              <option value="">Any category</option>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <CityPicker
              label="City"
              value={form.city}
              onChange={(cityVal) => setForm(p => ({ ...p, city: cityVal }))}
              emptyLabel="Any city"
              showIcon={false}
            />
          </div>
          <div>
            <label className="form-label">Budget (₹)</label>
            <input className="form-input" type="number" placeholder="e.g. 50000" value={form.budget} onChange={e => setForm(p => ({ ...p, budget: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Language Preference</label>
            <select className="form-input" value={form.language} onChange={e => setForm(p => ({ ...p, language: e.target.value }))}>
              <option value="">Any language</option>
              {LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Audience Size</label>
            <input className="form-input" type="number" placeholder="e.g. 500" value={form.audienceSize} onChange={e => setForm(p => ({ ...p, audienceSize: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Event Date</label>
            <input className="form-input" type="date" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} min={new Date().toISOString().split('T')[0]} />
          </div>
        </div>
        <button type="submit" className="btn btn-primary" disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {loading ? <><Loader2 size={16} className="spin" /> Matching Artists...</> : <><Zap size={16} /> Find Best Artists</>}
        </button>
      </form>

      {result && (
        <div>
          <div style={{ background: 'rgba(var(--accent-rgb), 0.07)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1rem', display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}><strong style={{ color: 'var(--text-primary)' }}>{result.matches?.length || 0} matches</strong> found</span>
            {result.summary?.eventType && <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{result.summary.eventType}</span>}
            {result.summary?.city && <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{result.summary.city}</span>}
            {result.summary?.budget && <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{result.summary.budget}</span>}
          </div>
          {result.matches?.length === 0 && (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
              <AlertCircle size={40} style={{ marginBottom: '1rem', opacity: 0.5 }} />
              <p>No exact matches found. Try widening your criteria — remove the category filter or increase budget.</p>
            </div>
          )}
          <div style={{ display: 'grid', gap: '1rem' }}>
            {(result.matches || []).map((m) => {
              const artistName = getArtistName(m.artist);
              const artistImg = getArtistImage(m.artist);
              return (
                <div key={m.artist.id} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                  <div style={{ width: '64px', height: '64px', borderRadius: 'var(--radius-md)', overflow: 'hidden', flexShrink: 0 }}>
                    <img
                      src={artistImg}
                      alt={artistName}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(e) => { e.currentTarget.src = generateAvatarSvg(artistName, m.artist.category, 120); }}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1rem' }}>{artistName}</span>
                      <span style={{ background: 'rgba(var(--accent-rgb), 0.07)', color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 600, padding: '0.2rem 0.6rem', borderRadius: '99px' }}>{m.artist.category}</span>
                      <span style={{ background: 'rgba(var(--success-rgb), 0.12)', color: 'var(--color-success)', fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.6rem', borderRadius: '99px' }}>Match Score: {m.score}/100</span>
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.825rem', marginBottom: '0.5rem' }}>{m.artist.city} • {m.artist.rating}/5 • Starting ₹{m.artist.startingPrice?.toLocaleString('en-IN')}</div>
                    {m.reasons?.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                        {m.reasons.map((r) => <span key={r} style={{ background: 'rgba(var(--success-rgb), 0.08)', color: 'var(--color-success)', fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>✓ {r}</span>)}
                      </div>
                    )}
                  </div>
                  <a href={`/artists/${m.artist.id}`} className="btn btn-sm btn-outline" style={{ flexShrink: 0 }}>View Profile</a>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// TAB 2: AI EVENT PLANNER
// ─────────────────────────────────────────────────────────────
function PlannerTab() {
  const [description, setDescription] = useState('');
  const [extraFields, setExtraFields] = useState({ eventType: '', city: '', budget: '', audienceSize: '' });
  const [isCustomEvent, setIsCustomEvent] = useState(false);
  const [customEvent, setCustomEvent] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const handlePlan = async (e) => {
    e.preventDefault();
    const resolvedEventType = isCustomEvent ? customEvent.trim() : extraFields.eventType;
    if (!description.trim() && !resolvedEventType) { toast.error('Please describe your event or select an event type.'); return; }
    setLoading(true);
    try {
      const { data } = await aiAPI.plan({ description, ...extraFields, eventType: resolvedEventType });
      setResult(data.plan);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Planning failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>AI Event Planner</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Describe your event in plain language and AI will synthesize an end-to-end blueprint with artist lineup, budget, technical rider, and timeline.</p>
      </div>

      <form onSubmit={handlePlan} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ marginBottom: '1rem' }}>
          <label className="form-label">Describe Your Event</label>
          <textarea className="form-input" rows={4} placeholder={`Example: "I need a college fest for 2000 students with live music and celebrity appearance in Hyderabad with a budget of ₹5 lakhs."`} value={description} onChange={e => setDescription(e.target.value)} style={{ resize: 'vertical' }} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
              <label className="form-label" style={{ margin: 0 }}>Event Type (optional)</label>
              <button
                type="button"
                onClick={() => {
                  setIsCustomEvent(!isCustomEvent);
                  if (!isCustomEvent) setCustomEvent(extraFields.eventType || '');
                }}
                style={{ background: 'transparent', border: 'none', color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                {isCustomEvent ? '← List' : 'Customized'}
              </button>
            </div>
            {isCustomEvent ? (
              <input
                className="form-input"
                placeholder="e.g. Sangeet, Haldi, Alumni Gala"
                value={customEvent}
                onChange={e => setCustomEvent(e.target.value)}
                autoFocus
              />
            ) : (
              <select
                className="form-input"
                value={extraFields.eventType}
                onChange={e => {
                  if (e.target.value === '__custom__') {
                    setIsCustomEvent(true);
                  } else {
                    setExtraFields(p => ({ ...p, eventType: e.target.value }));
                  }
                }}
              >
                <option value="">Auto-detect</option>
                {EVENT_TYPES.map(et => <option key={et} value={et}>{et}</option>)}
                <option value="__custom__">Customized / Other Event...</option>
              </select>
            )}
          </div>
          <div>
            <CityPicker
              label="City (optional)"
              value={extraFields.city}
              onChange={(cityVal) => setExtraFields(p => ({ ...p, city: cityVal }))}
              emptyLabel="Auto-detect"
              showIcon={false}
            />
          </div>
          <div><label className="form-label">Budget ₹ (optional)</label><input className="form-input" type="number" placeholder="Auto-detect" value={extraFields.budget} onChange={e => setExtraFields(p => ({ ...p, budget: e.target.value }))} /></div>
          <div><label className="form-label">Audience Size</label><input className="form-input" type="number" placeholder="Auto-detect" value={extraFields.audienceSize} onChange={e => setExtraFields(p => ({ ...p, audienceSize: e.target.value }))} /></div>
        </div>
        <button type="submit" className="btn btn-primary" disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {loading ? <><Loader2 size={16} className="spin" /> Generating Plan...</> : <><Brain size={16} /> Generate Event Plan</>}
        </button>
      </form>

      {result && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {/* Summary */}
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
            <h3 style={{ fontWeight: 700, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>Event Summary</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
              {Object.entries(result.interpretedRequirements || {}).map(([k, v]) => v && v !== 'Not specified' && (
                <div key={k} style={{ fontSize: '0.85rem' }}>
                  <span style={{ color: 'var(--text-muted)', textTransform: 'capitalize' }}>{k}: </span>
                  <strong style={{ color: 'var(--text-primary)' }}>{String(v)}</strong>
                </div>
              ))}
            </div>
          </div>

          {/* Artist Recommendations */}
          {result.artistRecommendations?.length > 0 && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
              <h3 style={{ fontWeight: 700, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>Recommended Artists</h3>
              {result.artistRecommendations.map(rec => (
                <div key={rec.category} style={{ marginBottom: '1rem' }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '0.5rem' }}>{rec.category}</div>
                  <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    {rec.artists?.map(a => {
                      const name = getArtistName(a);
                      const img = getArtistImage(a);
                      return (
                        <a key={a.id} href={`/artists/${a.id}`} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.5rem 0.75rem', textDecoration: 'none', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                          <img src={img} alt={name} style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }} onError={e => { e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=E7E5F0&color=241A5E&size=32`; }} />
                          <span style={{ fontWeight: 600 }}>{name}</span>
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{a.rating}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Budget Allocation */}
          {result.budgetAllocation?.length > 0 && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
              <h3 style={{ fontWeight: 700, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>Budget Allocation</h3>
              {result.budgetAllocation.map(b => (
                <div key={b.category} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid var(--color-border)' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{b.category}</span>
                  <strong style={{ color: 'var(--text-primary)' }}>₹{Number(b.allocated).toLocaleString('en-IN')}</strong>
                </div>
              ))}
            </div>
          )}

          {/* Timeline */}
          {result.timeline?.length > 0 && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
              <h3 style={{ fontWeight: 700, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>Event Timeline</h3>
              {result.timeline.map((t, i) => (
                <div key={i} style={{ display: 'flex', gap: '1rem', padding: '0.5rem 0', borderBottom: i < result.timeline.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                  <span style={{ fontWeight: 700, color: 'var(--accent)', minWidth: '90px', fontSize: '0.8rem' }}>{t.time}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{t.task}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// TAB 3: AI TALENT RATING SYSTEM
// ─────────────────────────────────────────────────────────────
function RatingTab() {
  const [artists, setArtists] = useState([]);
  const [selected, setSelected] = useState(null);
  const [ratingData, setRatingData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingArtists, setLoadingArtists] = useState(false);

  const fetchRating = async (artistId) => {
    setLoading(true);
    setRatingData(null);
    try {
      const { data } = await aiAPI.talentScore(artistId);
      setRatingData(data);
    } catch {
      toast.error('Failed to load talent score.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (artist) => {
    setSelected(artist);
    fetchRating(artist.id);
  };

  useEffect(() => {
    setLoadingArtists(true);
    artistsAPI
      .list({ limit: 50 })
      .then(({ data }) => {
        const list = data.artists || [];
        setArtists(list);
        if (list.length > 0) {
          setSelected(list[0]);
          fetchRating(list[0].id);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingArtists(false));
  }, []);

  return (
    <div>
      <div style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>AI Talent Rating System</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>AI continuously evaluates artists across Profile Completeness, Verified Identity, Client Reviews, Booking Completion, and Responsiveness to generate a verified Score out of 100.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1.5rem' }}>
        {/* Left: Artists Selector List */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1rem', maxHeight: '580px', overflowY: 'auto' }}>
          <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem', letterSpacing: '0.5px' }}>SELECT ARTIST</div>
          {loadingArtists && (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
              <Loader2 size={20} className="spin" />
            </div>
          )}
          {artists.map((a) => {
            const isSelected = selected?.id === a.id;
            const name = getArtistName(a);
            const img = getArtistImage(a);
            return (
              <button
                key={a.id}
                onClick={() => handleSelect(a)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.65rem 0.65rem',
                  borderRadius: 'var(--radius-md)',
                  border: isSelected ? '1px solid var(--accent)' : '1px solid transparent',
                  cursor: 'pointer',
                  background: isSelected ? 'rgba(var(--accent-rgb), 0.07)' : 'transparent',
                  color: 'var(--text-primary)',
                  transition: 'all 0.15s',
                  textAlign: 'left',
                  marginBottom: '0.35rem',
                }}
              >
                <img
                  src={img}
                  alt={name}
                  style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--color-border)', background: 'var(--color-surface)' }}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = generateAvatarSvg(name, a.category, 80);
                  }}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '0.875rem', fontWeight: 700, color: isSelected ? 'var(--accent)' : 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {name}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {a.category || 'Performer'} {a.city ? `• ${a.city}` : ''}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Selected Artist AI Score Breakdown */}
        <div>
          {!selected && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Star size={40} style={{ marginBottom: '1rem', opacity: 0.3 }} />
              <p>Select an artist to view their AI Talent Score</p>
            </div>
          )}
          {loading && (
            <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>
              <Loader2 size={36} className="spin" style={{ color: 'var(--accent)', marginBottom: '0.75rem' }} />
              <p>Analyzing talent score data...</p>
            </div>
          )}
          {ratingData && !loading && selected && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginBottom: '1.75rem', flexWrap: 'wrap' }}>
                <img
                  src={getArtistImage(selected)}
                  alt={getArtistName(selected)}
                  style={{ width: '76px', height: '76px', borderRadius: 'var(--radius-lg)', objectFit: 'cover', border: '2px solid var(--accent)' }}
                  onError={(e) => { e.currentTarget.src = generateAvatarSvg(getArtistName(selected), selected.category, 150); }}
                />
                <div style={{ flex: 1, minWidth: '200px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                      {getArtistName(selected)}
                    </h3>
                    <span style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem', borderRadius: '99px', background: 'rgba(var(--accent-rgb), 0.07)', color: 'var(--accent)', fontWeight: 700 }}>
                      {selected.category}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                    <span style={{ background: ratingData.label === 'Excellent' || ratingData.label === 'Exceptional' ? 'rgba(var(--success-rgb), 0.12)' : 'rgba(var(--accent-rgb), 0.07)', color: ratingData.label === 'Excellent' || ratingData.label === 'Exceptional' ? 'var(--color-success)' : 'var(--accent)', fontWeight: 700, fontSize: '0.85rem', padding: '0.25rem 0.75rem', borderRadius: '99px' }}>
                      {ratingData.label}
                    </span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{selected.city}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      {selected.reviewCount > 0 ? `${Number(selected.rating).toFixed(1)}/5 (${selected.reviewCount})` : 'New (0 reviews)'}
                    </span>
                  </div>
                </div>

                <div style={{ width: '82px', height: '82px', borderRadius: '50%', background: 'var(--accent-fill)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: 'none' }}>
                  <span style={{ fontSize: '1.65rem', fontWeight: 700, color: 'white', lineHeight: 1 }}>{ratingData.talentScore ?? '—'}</span>
                  <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.85)', fontWeight: 700, textTransform: 'uppercase' }}>/ 100</span>
                </div>
              </div>

              {/* Factors Breakdown */}
              <div style={{ display: 'grid', gap: '1rem' }}>
                {(ratingData.factors || []).map((f) => (
                  <div key={f.name}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                      <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>{f.name}</span>
                      <span style={{ fontSize: '0.875rem', fontWeight: 700, color: f.score === null ? 'var(--text-muted)' : 'var(--color-success)' }}>
                        {f.score === null ? '—' : `${f.score}/${f.max}`}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <ScoreBar score={f.score || 0} max={f.max} color={f.score >= f.max * 0.7 ? 'var(--color-success)' : f.score >= f.max * 0.4 ? 'var(--accent)' : 'var(--accent)'} />
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', minWidth: '140px' }}>{f.note}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: '1.5rem', padding: '0.85rem 1rem', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                ℹ️ {ratingData.disclaimer || 'Talent score is calculated dynamically using real booking history, milestone escrow completion, and verified client feedback.'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// TAB 4: AI AUDIENCE ANALYTICS
// ─────────────────────────────────────────────────────────────
function AnalyticsTab() {
  const [artists, setArtists] = useState([]);
  const [artistQuery, setArtistQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchAnalytics = async (artistId) => {
    setLoading(true);
    setAnalytics(null);
    try {
      const { data } = await aiAPI.audienceAnalytics(artistId);
      setAnalytics(data);
    } catch {
      toast.error('Failed to load audience analytics.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (a) => {
    setSelected(a);
    fetchAnalytics(a.id);
  };

  useEffect(() => {
    artistsAPI
      .list({ limit: 50 })
      .then(({ data }) => {
        const list = data.artists || [];
        setArtists(list);
        if (list.length > 0) {
          setSelected(list[0]);
          fetchAnalytics(list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const filteredArtists = artists.filter((a) => {
    if (!artistQuery.trim()) return true;
    const q = artistQuery.toLowerCase();
    return (
      getArtistName(a).toLowerCase().includes(q) ||
      (a.category || '').toLowerCase().includes(q) ||
      (a.city || '').toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>AI Audience Analytics</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Real-time audience intelligence updated by artists and verified GoArts shows — crowd reactions, popular songs, event attendance, and engagement rate.</p>
      </div>

      {/* Clean 2-Column Layout: Searchable Artist Selector + Analytics Dashboard */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))', gap: '1.5rem', alignItems: 'start' }}>
        {/* Left: Clean Searchable Performer List (No Overlapping Horizontal Pills) */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1rem', maxWidth: '340px', width: '100%' }}>
          <div style={{ fontWeight: 700, fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.6rem', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
            Select Artist ({filteredArtists.length})
          </div>
          <input
            type="text"
            className="form-input"
            placeholder="Filter by artist, category, or city..."
            value={artistQuery}
            onChange={(e) => setArtistQuery(e.target.value)}
            style={{ marginBottom: '0.75rem', fontSize: '0.825rem', padding: '0.45rem 0.75rem' }}
          />
          <div style={{ maxHeight: '540px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem', paddingRight: '0.2rem' }}>
            {filteredArtists.map((a) => {
              const isSelected = selected?.id === a.id;
              const name = getArtistName(a);
              const img = getArtistImage(a);
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => handleSelect(a)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.7rem',
                    padding: '0.6rem 0.7rem',
                    borderRadius: 'var(--radius-md)',
                    border: isSelected ? '1px solid var(--accent)' : '1px solid transparent',
                    background: isSelected ? 'rgba(var(--accent-rgb), 0.07)' : 'transparent',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s',
                  }}
                >
                  <img
                    src={img}
                    alt={name}
                    style={{ width: '38px', height: '38px', borderRadius: 'var(--radius-md)', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--color-border)' }}
                    onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = generateAvatarSvg(name, a.category, 80); }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: isSelected ? 'var(--accent)' : 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {name}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {a.serviceType || a.category || 'Performer'}{a.city ? ` • ${a.city}` : ''}
                    </div>
                  </div>
                </button>
              );
            })}
            {filteredArtists.length === 0 && (
              <div style={{ padding: '1.5rem 0.5rem', textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                No artists match "{artistQuery}"
              </div>
            )}
          </div>
        </div>

        {/* Right: Analytics Panel */}
        <div style={{ minWidth: 0 }}>
          {loading && (
            <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>
              <Loader2 size={36} className="spin" style={{ color: 'var(--accent)', marginBottom: '0.75rem' }} />
              <p>Loading authentic audience telemetry...</p>
            </div>
          )}

          {analytics && !loading && (
            <div style={{ display: 'grid', gap: '1.25rem' }}>
              {/* Header Banner */}
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
                <img
                  src={analytics.artistImage || getArtistImage(selected)}
                  alt={analytics.artistName}
                  style={{ width: '70px', height: '70px', borderRadius: 'var(--radius-lg)', objectFit: 'cover', border: '2px solid var(--accent)' }}
                  onError={(e) => { e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(analytics.artistName)}&background=E7E5F0&color=241A5E&size=70`; }}
                />
                <div style={{ flex: 1, minWidth: '220px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                      {analytics.artistName}
                    </h3>
                    <span style={{ background: 'rgba(var(--accent-rgb), 0.07)', color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.6rem', borderRadius: '99px' }}>
                      {analytics.category}
                    </span>
                    {analytics.updatedByArtist && (
                      <span style={{ background: 'rgba(var(--success-rgb), 0.12)', color: 'var(--color-success)', fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.6rem', borderRadius: '99px' }}>
                        Updated by Artist
                      </span>
                    )}
                  </div>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.35rem' }}>
                    {analytics.city} • Tier: <strong style={{ color: 'var(--text-primary)', textTransform: 'capitalize' }}>{analytics.artistTier}</strong> • Venue Fill Rate: <strong style={{ color: 'var(--color-success)' }}>{analytics.analytics.venueFillRate}</strong>
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>CROWD ENGAGEMENT</div>
                  <div style={{ fontSize: '1.85rem', fontWeight: 700, color: 'var(--color-success)' }}>{analytics.analytics.engagementRate}%</div>
                </div>
              </div>

          {/* 4 Core Intelligence Stat Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
            {[
              { label: 'Event Attendance (Avg)', value: analytics.analytics.estimatedAvgAudienceSize > 0 ? analytics.analytics.estimatedAvgAudienceSize.toLocaleString('en-IN') : '0', Icon: Users, color: 'var(--accent)', note: `Peak: ${(analytics.analytics.peakAudienceRecorded ?? 0).toLocaleString('en-IN')}` },
              { label: 'Audience Engagement', value: `${analytics.analytics.engagementRate ?? 0}%`, Icon: Flame, color: 'var(--accent)', note: analytics.analytics.totalReviews > 0 ? `${analytics.analytics.averageRating?.toFixed(1) || '0.0'}/5 from ${analytics.analytics.totalReviews} review(s)` : 'Awaiting verified reviews' },
              { label: 'Completed Shows', value: analytics.analytics.completedShows ?? 0, Icon: Mic2, color: 'var(--color-success)', note: `${analytics.analytics.totalBookings ?? 0} Total Bookings` },
              { label: 'Repeat Client Rate', value: `${analytics.analytics.repeatClientRate ?? 0}%`, Icon: Repeat, color: 'var(--accent)', note: 'Verified repeat bookers' },
            ].map((stat) => {
              const StatIcon = stat.Icon;
              return (
              <div key={stat.label} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <div style={{ width: '34px', height: '34px', borderRadius: 'var(--radius-md)', background: `color-mix(in srgb, ${stat.color} 10%, transparent)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <StatIcon size={18} color={stat.color} />
                  </div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>{stat.note}</span>
                </div>
                <div style={{ fontSize: '1.65rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
                  {stat.value}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{stat.label}</div>
              </div>
            );})}
          </div>

          {/* 2-Column: Crowd Reactions + Popular Songs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '1.25rem' }}>
            {/* Crowd Reactions */}
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <Sparkles size={18} color="var(--accent)" />
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>Crowd Reactions & Sentiment</h3>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
                {analytics.analytics.crowdReactions?.sentimentLabel || 'Universal Praise & High Standing Ovation Record'}
              </p>

              <div style={{ display: 'grid', gap: '0.85rem', marginBottom: '1.25rem' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Enthusiastic / 4–5★ Verified</span>
                    <strong style={{ color: 'var(--text-primary)' }}>{analytics.analytics.crowdReactions?.enthusiastic ?? 0}%</strong>
                  </div>
                  <ScoreBar score={analytics.analytics.crowdReactions?.enthusiastic ?? 0} color="var(--color-success)" />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Positive / 3★ Verified</span>
                    <strong style={{ color: 'var(--text-primary)' }}>{analytics.analytics.crowdReactions?.joyful ?? 0}%</strong>
                  </div>
                  <ScoreBar score={analytics.analytics.crowdReactions?.joyful ?? 0} color="var(--accent)" />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Neutral / Constructive</span>
                    <strong style={{ color: 'var(--text-primary)' }}>{analytics.analytics.crowdReactions?.neutral ?? 0}%</strong>
                  </div>
                  <ScoreBar score={analytics.analytics.crowdReactions?.neutral ?? 0} color="var(--text-muted)" />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '0.75rem', borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
                <div style={{ background: 'var(--color-surface)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>SHOW COMPLETION</div>
                  <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                    {analytics.analytics.crowdReactions?.encoreFrequency ?? '0 completed shows'}
                  </div>
                </div>
                <div style={{ background: 'var(--color-surface)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>5-STAR ACCLAIM</div>
                  <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                    {analytics.analytics.crowdReactions?.standingOvations ?? 'No reviews yet'}
                  </div>
                </div>
              </div>
            </div>

            {/* Popular Songs / Artist Highlights */}
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <Music size={18} color="var(--accent)" />
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>Popular Songs & Show Highlights</h3>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                Audience favorites reported by {analytics.artistName} and verified GoArts completed shows.
              </p>

              <div style={{ display: 'grid', gap: '0.65rem' }}>
                {(analytics.analytics.popularSongs || []).length === 0 ? (
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', padding: '1rem', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                    No songs or completed shows added by this artist yet.
                  </div>
                ) : (analytics.analytics.popularSongs || []).map((song, idx) => {
                  const title = typeof song === 'string' ? song : song.title;
                  const requests = typeof song === 'object' ? song.requests : 'Audience Favorite';
                  const reaction = typeof song === 'object' ? song.reaction : 'Reported by Artist';
                  return (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.65rem 0.85rem' }}>
                      <div style={{ minWidth: 0, flex: 1, paddingRight: '0.5rem' }}>
                        <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {title}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-success)', marginTop: '0.15rem' }}>
                          {reaction}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent)' }}>
                          {requests}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Monthly Trend & Geographic Distribution */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '1.25rem' }}>
            {/* Monthly Trend */}
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  Booking & Attendance Trend (Past 6 Months)
                </h3>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.75rem', height: '110px', paddingTop: '1rem' }}>
                {(analytics.analytics.monthlyTrend || []).map((m) => {
                  const maxCount = Math.max(...analytics.analytics.monthlyTrend.map((x) => x.bookings), 1);
                  const barHeight = Math.max(12, Math.round((m.bookings / maxCount) * 85));
                  return (
                    <div key={m.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent)' }}>{m.bookings}</span>
                      <div style={{ width: '100%', background: 'var(--accent-fill)', borderRadius: '6px 6px 0 0', height: `${barHeight}px`, transition: 'height 0.5s' }} />
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{m.month}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Event Types & Cities */}
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 1rem 0' }}>
                Top Event Formats & Core Cities
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '1rem' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.5rem' }}>EVENT TYPES</div>
                  {(analytics.analytics.topEventTypes || []).map((et) => (
                    <div key={et.type} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.35rem 0', borderBottom: '1px solid var(--color-border)', fontSize: '0.825rem' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{et.type}</span>
                      <strong style={{ color: 'var(--text-primary)' }}>{et.count}</strong>
                    </div>
                  ))}
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.5rem' }}>TOP CITIES</div>
                  {(analytics.analytics.topCities || []).map((c) => (
                    <div key={c.city} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.35rem 0', borderBottom: '1px solid var(--color-border)', fontSize: '0.825rem' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{c.city}</span>
                      <strong style={{ color: 'var(--text-primary)' }}>{c.count}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* AI Insights Takeaways */}
          {analytics.insights?.length > 0 && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                Actionable Intelligence for Event Curators & Artists
              </h3>
              <div style={{ display: 'grid', gap: '0.65rem' }}>
                {analytics.insights.map((insight, i) => (
                  <div key={i} style={{ display: 'flex', gap: '0.6rem', padding: '0.5rem 0', fontSize: '0.875rem', color: 'var(--text-secondary)', borderBottom: i < analytics.insights.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                    <CheckCircle2 size={16} color="var(--color-success)" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <span>{insight}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// TAB 5: AI EVENT PREDICTION ENGINE (Role-Tailored)
// ─────────────────────────────────────────────────────────────
function PredictionTab({ isArtist = false }) {
  const [form, setForm] = useState({ city: '', eventType: '', date: '', budget: '', audienceSize: '' });
  const [isCustomEvent, setIsCustomEvent] = useState(false);
  const [customEvent, setCustomEvent] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const { user } = useAuth();
  const [plan, setPlan] = useState(null);

  useEffect(() => {
    if (user) aiAPI.myMembership().then(({ data }) => setPlan(data)).catch(() => {});
  }, [user]);
  const locked = !user || (plan && !plan.isPro);

  const handlePredict = async (e) => {
    e.preventDefault();
    const resolvedEventType = isCustomEvent ? customEvent.trim() : form.eventType;
    if (!form.city && !resolvedEventType) { toast.error('Please provide at least a city or event type.'); return; }
    setLoading(true);
    try {
      const { data } = await aiAPI.predictEvent({
        ...form,
        eventType: resolvedEventType,
        roleMode: isArtist ? 'artist' : 'customer',
      });
      setResult(data.prediction);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Prediction failed.');
    } finally { setLoading(false); }
  };

  const demandColor = { 'Peak Season': 'var(--accent)', 'Good Season': 'var(--color-success)', 'Average': 'var(--accent)', 'Off-Peak': 'var(--text-muted)' };

  return (
    <div>
      <div style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
          {isArtist ? 'Artist Demand & Earning Predictor' : 'AI Event Prediction Engine'}
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {isArtist
            ? 'Forecast peak booking demand dates, city-wise quotation strength, and earning windows for your live performances.'
            : 'Predict seasonal demand, recommended artist booking lead-times, and budget benchmarks for your upcoming event.'}
        </p>
      </div>

      {locked && (
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '1rem 1.25rem', marginBottom: '1rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          Demand prediction is part of the Pro and Elite plans.
          <Link to={user ? '/premium' : '/login'} className="btn btn-primary btn-sm">{user ? 'See plans' : 'Sign in'}</Link>
        </div>
      )}
      <form onSubmit={handlePredict} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <CityPicker
              label="City *"
              value={form.city}
              onChange={(cityVal) => setForm(p => ({ ...p, city: cityVal }))}
              emptyLabel="Select city"
              showIcon={false}
            />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
              <label className="form-label" style={{ margin: 0 }}>Event Type *</label>
              <button
                type="button"
                onClick={() => {
                  setIsCustomEvent(!isCustomEvent);
                  if (!isCustomEvent) setCustomEvent(form.eventType || '');
                }}
                style={{ background: 'transparent', border: 'none', color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                {isCustomEvent ? '← List' : 'Customized'}
              </button>
            </div>
            {isCustomEvent ? (
              <input
                className="form-input"
                placeholder="e.g. Sangeet, Dandiya, Expo"
                value={customEvent}
                onChange={e => setCustomEvent(e.target.value)}
                autoFocus
              />
            ) : (
              <select
                className="form-input"
                value={form.eventType}
                onChange={e => {
                  if (e.target.value === '__custom__') {
                    setIsCustomEvent(true);
                  } else {
                    setForm(p => ({ ...p, eventType: e.target.value }));
                  }
                }}
              >
                <option value="">Select type</option>
                {EVENT_TYPES.map(et => <option key={et} value={et}>{et}</option>)}
                <option value="__custom__">Customized / Other Event...</option>
              </select>
            )}
          </div>
          <div><label className="form-label">Target Date</label><input className="form-input" type="date" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} min={new Date().toISOString().split('T')[0]} /></div>
          <div><label className="form-label">Budget ₹</label><input className="form-input" type="number" placeholder="Your budget" value={form.budget} onChange={e => setForm(p => ({ ...p, budget: e.target.value }))} /></div>
        </div>
        <button type="submit" className="btn btn-primary" disabled={loading || locked} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {loading ? <><Loader2 size={16} className="spin" /> Predicting...</> : <><TrendingUp size={16} /> Predict Demand</>}
        </button>
      </form>

      {result && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div style={{ background: 'var(--color-card)', border: `2px solid ${demandColor[result.demandLabel] || 'var(--accent)'}`, borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Demand Forecast for {result.city} · {result.eventType}</div>
                <div style={{ fontSize: '2rem', fontWeight: 700, color: demandColor[result.demandLabel] || 'var(--accent)' }}>{result.demandLabel}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Demand Score</div>
                <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--text-primary)' }}>{result.demandScore}<span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>/100</span></div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
              <div><div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Est. Revenue Range</div><div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{result.revenueRange?.min} – {result.revenueRange?.max}</div></div>
              <div><div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Seasonal Demand</div><div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{result.seasonalDemand}</div></div>
            </div>
          </div>

          {result.bestDates?.length > 0 && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
              <h3 style={{ fontWeight: 700, marginBottom: '0.75rem', color: 'var(--text-primary)', fontSize: '1rem' }}>Recommended Booking Dates</h3>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                {result.bestDates.map(d => (
                  <div key={d.date} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem', textAlign: 'center' }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.9rem' }}>{d.date}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{d.day}</div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: d.demandLevel === 'High' ? 'var(--color-success)' : 'var(--accent)', marginTop: '0.25rem' }}>{d.demandLevel} Demand</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.recommendations?.length > 0 && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
              <h3 style={{ fontWeight: 700, marginBottom: '0.75rem', color: 'var(--text-primary)', fontSize: '1rem' }}>AI Market Recommendations</h3>
              {result.recommendations.map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: '0.5rem', padding: '0.4rem 0', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                  <span style={{ color: 'var(--color-success)' }}>✓</span>{r}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// TAB 6: AI GIG MANAGER & LIVE SHOW PREPARATION (FOR ARTISTS)
// ─────────────────────────────────────────────────────────────
function GigPrepTab() {
  const { user } = useAuth();
  const [form, setForm] = useState({
    eventType: 'Wedding Sangeet',
    durationMinutes: 90,
    audienceVibe: 'High Energy & Dance',
    genre: 'Tollywood & Bollywood Live Hits',
    venueType: 'Outdoor Banquet Lawn',
    specialRequests: ''
  });
  const [isCustomEvent, setIsCustomEvent] = useState(false);
  const [customEvent, setCustomEvent] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const resolvedEventType = isCustomEvent ? customEvent.trim() : form.eventType;
      const { data } = await aiAPI.gigPrep({ ...form, eventType: resolvedEventType || 'Live Event' });
      setResult(data.plan);
      toast.success('Gig Blueprint & Technical Rider synthesized!');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to generate gig preparation plan.');
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    if (!result) return;
    const summary = `GoArts AI Live Gig Blueprint: ${result.eventType} (${result.durationMinutes} mins)
Genre: ${result.genre} | Vibe: ${result.audienceVibe} | Venue: ${result.venueType}

SETLIST:
${result.curatedSetlist?.map(s => `${s.order}. ${s.title} (${s.duration}) - Tempo: ${s.tempo} | Cue: ${s.cue}`).join('\n')}

AUDIO STAGE RIDER:
${result.stageRider?.audioChannels?.join('\n')}
Monitoring: ${result.stageRider?.monitoring}
Hospitality: ${result.stageRider?.greenRoomHospitality}

RUN OF SHOW:
${result.runOfShowTimeline?.map(t => `${t.time}: ${t.task}`).join('\n')}

CROWD TACTICS:
${result.crowdEngagementTips?.map(c => `• ${c}`).join('\n')}`;

    navigator.clipboard.writeText(summary);
    setCopied(true);
    toast.success('✓ Complete Gig Blueprint copied to clipboard!');
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div>
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Sparkles size={24} color="var(--accent)" /> AI Gig Manager & Live Show Prep
            </h2>
            <span style={{ fontSize: '0.75rem', background: 'rgba(var(--accent-rgb), 0.07)', color: 'var(--accent)', fontWeight: 700, padding: '0.2rem 0.6rem', borderRadius: '99px' }}>
              Artist Show Command Center
            </span>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.35rem' }}>
            Built specifically for performing artists: Generate tailored setlists with BPM & energy curves, stage audio channel patch lists, soundcheck runsheets, and audience engagement tactics.
          </p>
        </div>
        {result && (
          <button
            type="button"
            onClick={copyToClipboard}
            className="btn btn-outline btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
          >
            {copied ? '✓ Copied' : 'Copy Gig Blueprint'}
          </button>
        )}
      </div>

      {/* Gig Parameters Form */}
      <form onSubmit={handleGenerate} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', marginBottom: '1.75rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
              <label className="form-label" style={{ fontWeight: 700, margin: 0 }}>Event / Gig Type</label>
              <button
                type="button"
                onClick={() => {
                  setIsCustomEvent(!isCustomEvent);
                  if (!isCustomEvent) setCustomEvent(form.eventType || '');
                }}
                style={{ background: 'transparent', border: 'none', color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                {isCustomEvent ? '← List' : 'Customized'}
              </button>
            </div>
            {isCustomEvent ? (
              <input
                className="form-input"
                placeholder="e.g. Sangeet, College Fest Headline"
                value={customEvent}
                onChange={e => setCustomEvent(e.target.value)}
                autoFocus
              />
            ) : (
              <select
                className="form-input"
                value={form.eventType}
                onChange={e => {
                  if (e.target.value === '__custom__') {
                    setIsCustomEvent(true);
                  } else {
                    setForm(p => ({ ...p, eventType: e.target.value }));
                  }
                }}
              >
                <option value="Wedding Sangeet">Wedding Sangeet</option>
                <option value="College Festival Headline">College Festival Headline</option>
                <option value="Corporate Annual Gala">Corporate Annual Gala</option>
                <option value="Club / Lounge Night">Club / Lounge Night</option>
                <option value="Concert & Arena Tour">Concert & Arena Tour</option>
                <option value="Private VIP Anniversary">Private VIP Anniversary</option>
                <option value="__custom__">Customized / Other Gig Type...</option>
              </select>
            )}
          </div>

          <div>
            <label className="form-label" style={{ fontWeight: 700 }}>Show Duration</label>
            <select className="form-input" value={form.durationMinutes} onChange={e => setForm(p => ({ ...p, durationMinutes: Number(e.target.value) }))}>
              <option value={45}>45 Minutes (Short Showcase)</option>
              <option value={60}>60 Minutes (Standard Club Set)</option>
              <option value={90}>90 Minutes (Full Headliner Set)</option>
              <option value={120}>120 Minutes (Extended Concert)</option>
              <option value={180}>180 Minutes (Marathon Gig / Sangeet)</option>
            </select>
          </div>

          <div>
            <label className="form-label" style={{ fontWeight: 700 }}>Crowd Vibe & Energy Target</label>
            <select className="form-input" value={form.audienceVibe} onChange={e => setForm(p => ({ ...p, audienceVibe: e.target.value }))}>
              <option value="High Energy & Dance">High Energy & Dance (Peak Tempo)</option>
              <option value="Romantic, Soulful & Acoustic">Romantic, Soulful & Acoustic</option>
              <option value="Euphoric EDM & Drop Festival">Euphoric EDM & Drop Festival</option>
              <option value="Sufi, Retro & Ghazal Fusion">Sufi, Retro & Ghazal Fusion</option>
              <option value="Corporate Sophisticated & Upbeat">Corporate Sophisticated & Upbeat</option>
            </select>
          </div>

          <div>
            <label className="form-label" style={{ fontWeight: 700 }}>Performance Musical Style</label>
            <input
              className="form-input"
              type="text"
              value={form.genre}
              onChange={e => setForm(p => ({ ...p, genre: e.target.value }))}
              placeholder="e.g. Tollywood & Bollywood Hits, Rock, Sufi"
            />
          </div>

          <div>
            <label className="form-label" style={{ fontWeight: 700 }}>Venue Environment</label>
            <select className="form-input" value={form.venueType} onChange={e => setForm(p => ({ ...p, venueType: e.target.value }))}>
              <option value="Outdoor Banquet Lawn">Outdoor Banquet Lawn</option>
              <option value="Indoor Auditorium / Hall">Indoor Auditorium / Hall</option>
              <option value="Stadium / Open-Air Arena">Stadium / Open-Air Arena</option>
              <option value="Rooftop Lounge / Club">Rooftop Lounge / Club</option>
              <option value="Intimate Acoustic Stage">Intimate Acoustic Stage</option>
            </select>
          </div>
        </div>

        <div style={{ marginBottom: '1.25rem' }}>
          <label className="form-label" style={{ fontWeight: 700 }}>Special Client Requests or Custom Notes (Optional)</label>
          <input
            className="form-input"
            type="text"
            value={form.specialRequests}
            onChange={e => setForm(p => ({ ...p, specialRequests: e.target.value }))}
            placeholder="e.g. Include bride couple entry track; shout out company chairman; no heavy bass during dinner"
          />
        </div>

        <button type="submit" className="btn btn-primary" disabled={loading} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
          {loading ? <><Loader2 size={16} className="spin" /> Synthesizing Stage Blueprint...</> : <><Sparkles size={16} /> Synthesize Gig Blueprint & Stage Rider</>}
        </button>
      </form>

      {/* Results Display */}
      {result && (
        <div style={{ display: 'grid', gap: '1.5rem', animation: 'fadeIn 0.3s ease' }}>
          
          {/* 1. Curated Dynamic Setlist */}
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Music size={20} color="var(--accent)" /> AI Curated Dynamic Setlist
                </h3>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Sequence optimized for crowd psychology, tempo progression, and peak engagement
                </p>
              </div>
              <span className="badge" style={{ background: 'rgba(var(--accent-rgb), 0.07)', color: 'var(--accent)', fontWeight: 700 }}>
                {result.curatedSetlist?.length || 0} Songs ({result.durationMinutes} Mins)
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {result.curatedSetlist?.map((song) => (
                <div key={song.order} style={{ display: 'flex', alignItems: 'center', gap: '1rem', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.85rem 1rem', flexWrap: 'wrap' }}>
                  <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--accent-fill)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.85rem', flexShrink: 0 }}>
                    {song.order}
                  </div>
                  <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.92rem' }}>{song.title}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Cue / Stage Direction: <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>"{song.cue}"</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexShrink: 0 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent)' }}>{song.duration}</span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{song.tempo}</span>
                    <span style={{ fontSize: '0.78rem', background: 'rgba(var(--success-rgb), 0.12)', color: 'var(--color-success)', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                      {song.energy} Energy
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Audio Stage Rider & Technical Patch List */}
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <Volume2 size={20} color="var(--color-success)" />
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                Professional Audio Stage Rider & Technical Specifications
              </h3>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1.25rem' }}>
              <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '1rem' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                  FOH Sound Board Channel Patch
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {result.stageRider?.audioChannels?.map((ch, idx) => (
                    <div key={idx} style={{ padding: '0.35rem 0.5rem', background: 'var(--color-card)', borderRadius: '6px', border: '1px solid var(--color-border)' }}>
                      • {ch}
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '1rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
                    Monitor Mixes & Stage wedges
                  </div>
                  <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {result.stageRider?.monitoring}
                  </div>
                </div>

                <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '1rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
                    Power & Stage Riser Spec
                  </div>
                  <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {result.stageRider?.powerAndStaging}
                  </div>
                </div>

                <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '1rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
                    Green Room Hospitality
                  </div>
                  <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {result.stageRider?.greenRoomHospitality}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Run of Show Stage Timeline & Crowd Tactics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1.5rem' }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <Calendar size={20} color="var(--accent)" />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                  Run of Show Timeline
                </h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {result.runOfShowTimeline?.map((t, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: '0.85rem', alignItems: 'flex-start', fontSize: '0.85rem', borderBottom: '1px solid var(--color-border)', paddingBottom: '0.5rem' }}>
                    <span style={{ fontWeight: 700, color: 'var(--accent)', minWidth: '95px' }}>{t.time}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{t.task}</span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <Flame size={20} color="var(--accent)" />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                  Crowd Engagement Tactics
                </h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {result.crowdEngagementTips?.map((tip, idx) => (
                  <div key={idx} style={{ padding: '0.75rem 0.9rem', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', fontSize: '0.83rem', color: 'var(--text-secondary)', display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                    <span style={{ color: 'var(--color-success)', fontWeight: 700 }}>✓</span>
                    <span>{tip}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// ARTIST-ONLY: MY TALENT SCORE COACH
// ─────────────────────────────────────────────────────────────
function MyArtistRatingCoachTab() {
  const [myArtist, setMyArtist] = useState(null);
  const [ratingData, setRatingData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadMyScore = () => {
    setLoading(true);
    setErrorMsg('');
    artistsAPI
      .getMyProfile()
      .then(async ({ data }) => {
        const artist = data.artist;
        setMyArtist(artist);
        if (artist?.id) {
          const scoreRes = await aiAPI.talentScore(artist.id);
          setRatingData(scoreRes.data);
        }
      })
      .catch((err) => {
        setErrorMsg(err?.response?.data?.error || 'Could not load your Artist Talent Score.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMyScore();
  }, []);

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>
        <Loader2 size={32} className="spin" style={{ color: 'var(--accent)', marginBottom: '0.75rem' }} />
        <p>Evaluating your Artist Talent Score...</p>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>My AI Talent Score Coach</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
            Personal score diagnostics calculated from your verified profile, Aadhaar KYC status, real completed gigs, and customer reviews.
          </p>
        </div>
        <Link to="/artist/dashboard?tab=profile" className="btn btn-primary btn-sm">Improve My Profile Score</Link>
      </div>

      {errorMsg && (
        <div style={{ background: 'rgba(var(--error-rgb), 0.1)', border: '1px solid rgba(var(--error-rgb), 0.35)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--color-error)', fontSize: '0.9rem', fontWeight: 600 }}>{errorMsg}</span>
          <button type="button" onClick={loadMyScore} className="btn btn-outline btn-sm">Retry</button>
        </div>
      )}

      {myArtist && ratingData && (
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <img
                src={getArtistImage(myArtist)}
                alt={getArtistName(myArtist)}
                style={{ width: '68px', height: '68px', borderRadius: 'var(--radius-lg)', objectFit: 'cover', border: '2px solid var(--accent)' }}
              />
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>{getArtistName(myArtist)}</h3>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                  {myArtist.serviceType || myArtist.category} · {myArtist.city || 'City not set'} · <strong style={{ color: 'var(--accent)' }}>{ratingData.label}</strong>
                </div>
              </div>
            </div>
            <div style={{ width: '84px', height: '84px', borderRadius: '50%', background: 'var(--accent-fill)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
              <span style={{ fontSize: '1.6rem', fontWeight: 700, lineHeight: 1 }}>{ratingData.talentScore}</span>
              <span style={{ fontSize: '0.75rem', fontWeight: 700 }}>/ 100</span>
            </div>
          </div>

          <div style={{ display: 'grid', gap: '1rem' }}>
            {(ratingData.factors || []).map((f) => (
              <div key={f.name} style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', padding: '1rem', border: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{f.name}</span>
                  <strong style={{ color: f.score === null ? 'var(--text-muted)' : 'var(--accent)' }}>
                    {f.score === null ? 'Awaiting data' : `${f.score} / ${f.max}`}
                  </strong>
                </div>
                {f.score !== null && <ScoreBar score={f.score} max={f.max} color="var(--accent)" />}
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>{f.note}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// ARTIST-ONLY: MY AUDIENCE ANALYTICS (SELF-MANAGED STUDIO)
// ─────────────────────────────────────────────────────────────
function MyArtistAudienceAnalyticsTab() {
  const [myArtist, setMyArtist] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadMyAnalytics = () => {
    setLoading(true);
    setErrorMsg('');
    artistsAPI
      .getMyProfile()
      .then(async ({ data }) => {
        const artist = data.artist;
        setMyArtist(artist);
        if (artist?.id) {
          const res = await aiAPI.audienceAnalytics(artist.id);
          setAnalytics(res.data);
        }
      })
      .catch((err) => {
        setErrorMsg(err?.response?.data?.error || 'Could not load your Audience Analytics.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMyAnalytics();
  }, []);

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>
        <Loader2 size={32} className="spin" style={{ color: 'var(--accent)', marginBottom: '0.75rem' }} />
        <p>Loading your Audience Analytics...</p>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>My Audience Analytics (Published to Customers)</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
            Customers analyze these exact live booking stats and your self-updated Popular Songs & Attendance before booking you. Keep your data authentic and up to date.
          </p>
        </div>
        <Link to="/artist/dashboard?tab=analytics" className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <BarChart2 size={15} /> Update My Audience Analytics
        </Link>
      </div>

      {errorMsg && (
        <div style={{ background: 'rgba(var(--error-rgb), 0.1)', border: '1px solid rgba(var(--error-rgb), 0.35)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <span style={{ color: 'var(--color-error)', fontSize: '0.9rem', fontWeight: 600 }}>{errorMsg}</span>
          <button type="button" onClick={loadMyAnalytics} className="btn btn-outline btn-sm">Retry</button>
        </div>
      )}

      {myArtist && analytics && (
        <div style={{ display: 'grid', gap: '1.25rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
            {[
              { label: 'Event Attendance (Avg)', value: analytics.analytics.estimatedAvgAudienceSize || 0, sub: `Peak: ${analytics.analytics.peakAudienceRecorded || 0}` },
              { label: 'Crowd Engagement', value: `${analytics.analytics.engagementRate || 0}%`, sub: analytics.updatedByArtist ? 'Updated by You' : 'From verified reviews' },
              { label: 'Completed Shows', value: analytics.analytics.completedShows || 0, sub: `${analytics.analytics.totalBookings || 0} total bookings` },
              { label: 'Repeat Client Rate', value: `${analytics.analytics.repeatClientRate || 0}%`, sub: 'Verified bookings' },
            ].map((stat) => (
              <div key={stat.label} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>{stat.label}</div>
                <div style={{ fontSize: '1.65rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0.35rem 0' }}>{stat.value}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{stat.sub}</div>
              </div>
            ))}
          </div>

          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 0.75rem 0' }}>
              Your Popular Songs & Live Highlights
            </h3>
            {analytics.analytics.popularSongs?.length > 0 ? (
              <div style={{ display: 'grid', gap: '0.65rem' }}>
                {analytics.analytics.popularSongs.map((song, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem 0.9rem', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.875rem' }}>{song.title}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{song.reaction}</div>
                    </div>
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent)' }}>{song.requests}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                No manual songs or highlights added yet. Click <strong>Update My Audience Analytics</strong> above to add real setlist hits and attendance from your shows.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// ADMIN-ONLY: PLATFORM AI GOVERNANCE & ROLE EXECUTION MONITOR
// ─────────────────────────────────────────────────────────────
function AdminAIGovernanceTab() {
  const [feed, setFeed] = useState({ executions: [], total: 0, byRole: {}, byModule: {} });
  const [roleFilter, setRoleFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadFeed = (filter = roleFilter) => {
    setLoading(true);
    adminAPI
      .aiActivity(filter !== 'all' ? { role: filter } : {})
      .then(({ data }) => setFeed(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadFeed('all'); }, []);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
            Admin AI Governance & Activity Monitor
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
            Live audit trail of every Customer & Artist AI workflow, promotional asset generation, and audience analytics update across GoArts AI.
          </p>
        </div>
        <button type="button" onClick={() => loadFeed(roleFilter)} className="btn btn-outline btn-sm">
          Refresh AI Feed
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        {[
          { label: 'Total AI Operations', value: feed.total || 0, color: 'var(--accent)' },
          { label: 'Customer AI Runs', value: feed.byRole?.customer || 0, color: 'var(--color-success)' },
          { label: 'Artist AI Runs', value: feed.byRole?.artist || 0, color: 'var(--accent)' },
          { label: 'Admin Audits', value: feed.byRole?.admin || 0, color: 'var(--accent)' },
        ].map((card) => (
          <div key={card.label} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.1rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{card.label}</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 700, color: card.color, marginTop: '0.25rem' }}>{card.value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {[
          { id: 'all', label: 'All Roles' },
          { id: 'customer', label: 'Customer AI' },
          { id: 'artist', label: 'Artist AI' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => { setRoleFilter(f.id); loadFeed(f.id); }}
            style={{
              padding: '0.4rem 0.9rem',
              borderRadius: '99px',
              border: '1px solid var(--color-border)',
              background: roleFilter === f.id ? 'var(--accent-fill)' : 'var(--color-card)',
              color: roleFilter === f.id ? '#fff' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
            <Loader2 size={24} className="spin" />
          </div>
        ) : (feed.executions || []).length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            No AI executions recorded in this session yet. Customer matches, event plans, gig preps, posters, and analytics updates will stream here automatically.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '0.65rem' }}>
            {feed.executions.map((ex) => (
              <div key={ex.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', padding: '0.75rem 1rem', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--text-primary)' }}>{ex.action}</strong>
                    <span style={{ fontSize: '0.75rem', padding: '0.12rem 0.5rem', borderRadius: '99px', fontWeight: 700, textTransform: 'uppercase', background: ex.roleScope === 'artist' ? 'rgba(var(--accent-rgb), 0.07)' : 'rgba(var(--accent-rgb), 0.07)', color: ex.roleScope === 'artist' ? 'var(--accent)' : 'var(--accent)' }}>
                      {ex.userRole} · {ex.planUsed}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                    {ex.userName} {ex.targetSummary ? `· ${ex.targetSummary}` : ''}
                  </div>
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {new Date(ex.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// MAIN PAGE COMPONENT (STRICT ROLE-SEPARATED WORKSPACE)
// ─────────────────────────────────────────────────────────────
export default function AIEcosystemPage() {
  const { user } = useAuth();
  const isArtist = user?.role === 'artist';
  const isAdmin = user?.role === 'admin';

  const dynamicTabs = isAdmin
    ? [
        { id: 'governance', label: 'AI Governance Feed', icon: Award },
        { id: 'matching', label: 'Customer: Artist Matching', icon: Zap },
        { id: 'planner', label: 'Customer: Event Planner', icon: Calendar },
        { id: 'gig-prep', label: 'Artist: Gig Planner', icon: Sparkles },
        { id: 'analytics', label: 'Audience Analytics', icon: BarChart2 },
        { id: 'rating', label: 'AI Talent Rating', icon: Star },
        { id: 'prediction', label: 'Demand Prediction', icon: TrendingUp },
      ]
    : isArtist
    ? [
        { id: 'gig-prep', label: 'AI Gig & Show Planner', icon: Sparkles },
        { id: 'my-rating', label: 'My Talent Score Coach', icon: Star },
        { id: 'my-analytics', label: 'My Audience Analytics', icon: BarChart2 },
        { id: 'prediction', label: 'Demand & Earning Predictor', icon: TrendingUp },
      ]
    : [
        { id: 'matching', label: 'AI Artist Matching', icon: Zap },
        { id: 'planner', label: 'AI Event Planner', icon: Calendar },
        { id: 'rating', label: 'AI Talent Rating', icon: Star },
        { id: 'analytics', label: 'Audience Analytics', icon: BarChart2 },
        { id: 'prediction', label: 'Event Prediction', icon: TrendingUp },
      ];

  const defaultTab = isAdmin ? 'governance' : isArtist ? 'gig-prep' : 'matching';
  const [activeTab, setActiveTab] = useState(defaultTab);

  useEffect(() => {
    if (!dynamicTabs.some((t) => t.id === activeTab)) {
      setActiveTab(defaultTab);
    }
  }, [user?.role]);

  const summaryItems = isAdmin
    ? [
        ['AI Governance', 'Customer & Artist audit trail'],
        ['Role Separation', 'Strict persona workflows'],
        ['Subscription Engine', 'Tier & feature enforcement'],
        ['Telemetry', 'Zero synthetic metrics'],
      ]
    : isArtist
    ? [
        ['AI Gig Planner', 'Setlists & stage riders'],
        ['Talent Score Coach', 'Your /100 score & tips'],
        ['My Analytics', 'Self-managed show stats'],
        ['Demand Predictor', 'City & season pricing'],
      ]
    : [
        ['AI Matching', 'Find verified artists'],
        ['Event Planner', 'Lineups & budget plans'],
        ['Talent Rating', 'Compare scores /100'],
        ['Audience Analytics', 'Verify artist crowd data'],
        ['Prediction', 'Demand forecasting'],
      ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-background)' }}>
      <Navbar />
      <div style={{ paddingTop: '80px' }}>
        {/* Hero */}
        <div style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)', padding: '3rem 0 2rem' }}>
          <div className="container">
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
              <div style={{ background: 'var(--accent-fill)', borderRadius: 'var(--radius-lg)', padding: '0.75rem', display: 'flex' }}>
                <Brain size={28} color="white" />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <h1 style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                    {isAdmin ? 'Admin AI Governance Studio' : isArtist ? 'Artist AI Performance Studio' : 'Customer & Organizer AI Studio'}
                  </h1>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', padding: '0.2rem 0.65rem', borderRadius: '99px', background: isArtist ? 'rgba(var(--accent-rgb), 0.07)' : isAdmin ? 'rgba(var(--accent-rgb), 0.07)' : 'rgba(var(--accent-rgb), 0.07)', color: isArtist ? 'var(--accent)' : isAdmin ? 'var(--accent)' : 'var(--accent)' }}>
                    {isAdmin ? 'Super Admin View' : isArtist ? 'Artist Workspace' : 'Customer / Organizer Workspace'}
                  </span>
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: '0.25rem' }}>
                  {isArtist
                    ? 'Tailored for performers: build show setlists & riders, coach your Talent Score, publish your Audience Analytics, and forecast demand.'
                    : isAdmin
                    ? 'Monitor Customer AI discovery runs, Artist AI workflows, and real-time subscription enforcement across GoArts AI.'
                    : 'Tailored for event organizers: match verified artists, generate event blueprints, inspect crowd telemetry, and forecast dates.'}
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', marginTop: '1.5rem' }}>
              {summaryItems.map(([label, desc]) => (
                <div key={label} style={{ fontSize: '0.8rem' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>{label}</strong>
                  <div style={{ color: 'var(--text-muted)' }}>{desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="container" style={{ paddingTop: '2rem', paddingBottom: '2rem' }}>
          {/* Tabs */}
          <div style={{ display: 'flex', gap: '0.25rem', overflowX: 'auto', paddingBottom: '0.5rem', marginBottom: '2rem', borderBottom: '1px solid var(--color-border)' }}>
            {dynamicTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.65rem 1.1rem',
                    border: 'none',
                    cursor: 'pointer',
                    background: activeTab === tab.id ? 'rgba(var(--accent-rgb), 0.07)' : 'transparent',
                    color: activeTab === tab.id ? 'var(--accent)' : 'var(--text-secondary)',
                    fontWeight: activeTab === tab.id ? 700 : 500,
                    fontSize: '0.875rem',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.15s',
                    borderBottom: activeTab === tab.id ? '2px solid var(--accent)' : '2px solid transparent',
                    borderRadius: 0,
                  }}
                >
                  <Icon size={16} />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          {activeTab === 'governance' && isAdmin && <AdminAIGovernanceTab />}
          {activeTab === 'gig-prep' && <GigPrepTab />}
          {activeTab === 'my-rating' && <MyArtistRatingCoachTab />}
          {activeTab === 'my-analytics' && <MyArtistAudienceAnalyticsTab />}
          {activeTab === 'matching' && <MatchingTab />}
          {activeTab === 'planner' && <PlannerTab />}
          {activeTab === 'rating' && <RatingTab />}
          {activeTab === 'analytics' && <AnalyticsTab />}
          {activeTab === 'prediction' && <PredictionTab isArtist={isArtist} />}

          {/* AI Features for Growth - Role-Tailored Elite Suite Banner */}
          <div style={{
            marginTop: '3.5rem',
            paddingTop: '2.5rem',
            borderTop: '1px solid var(--color-border)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent)', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase' }}>
                  <Crown size={15} /> {isArtist ? 'Elite Artist Promo Suite' : 'Elite Event Promotion Suite'}
                </div>
                <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                  {isArtist ? 'Promote Your Live Brand & Attract Bookings' : 'Promote Your Event & Invite Guests with AI'}
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                  {isArtist
                    ? 'Generate Artist Spotlight Posters, 9:16 Performance Showreels, and Booking Social Campaigns under Elite Artist.'
                    : 'Generate Event Invitation Posters, Event Teaser Reels, and Guest RSVP Social Campaigns under Elite Concierge.'}
                </p>
              </div>
              <Link to="/premium" className="btn btn-outline btn-sm" style={{ fontWeight: 700, borderColor: 'var(--accent)', color: 'var(--accent)' }}>
                {isArtist ? 'View Artist Membership Plans' : 'View Organizer Membership Plans'}
              </Link>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1.25rem' }}>
              {/* Card 1: Video Reel */}
              <Link
                to="/ai-reel"
                style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1.5rem',
                  textDecoration: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  transition: 'transform 0.2s ease, border-color 0.2s ease',
                }}
              >
                <div>
                  <div style={{ width: '44px', height: '44px', borderRadius: 'var(--radius-md)', background: 'var(--accent-fill)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', marginBottom: '1rem' }}>
                    <Video size={22} />
                  </div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                    {isArtist ? 'Artist Promo Reel Generator' : 'Event Teaser Reel Generator'}
                  </h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {isArtist
                      ? 'Builds 9:16 stage highlight reels, beat-drop cues, and instant booking CTAs to promote your act.'
                      : 'Creates 9:16 event countdown teaser reels announcing your venue, date, and headline artist lineup.'}
                  </p>
                </div>
                <div style={{ marginTop: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent)', fontWeight: 700, fontSize: '0.85rem' }}>
                  {isArtist ? 'Create Artist Reel' : 'Create Event Teaser Reel'} <ChevronRight size={16} />
                </div>
              </Link>

              {/* Card 2: Poster Creator */}
              <Link
                to="/ai-poster"
                style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1.5rem',
                  textDecoration: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  transition: 'transform 0.2s ease, border-color 0.2s ease',
                }}
              >
                <div>
                  <div style={{ width: '44px', height: '44px', borderRadius: 'var(--radius-md)', background: 'var(--accent-fill)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', marginBottom: '1rem' }}>
                    <Image size={22} />
                  </div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                    {isArtist ? 'Artist Showcase Poster Creator' : 'Event Invite & Lineup Poster Creator'}
                  </h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {isArtist
                      ? 'Designs high-contrast performer spotlight & concert booking posters ready to share or download.'
                      : 'Designs concert, wedding invite, and college fest lineup posters for your guests.'}
                  </p>
                </div>
                <div style={{ marginTop: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent)', fontWeight: 700, fontSize: '0.85rem' }}>
                  {isArtist ? 'Design Artist Poster' : 'Design Event Invite Poster'} <ChevronRight size={16} />
                </div>
              </Link>

              {/* Card 3: Social Media Manager */}
              <Link
                to="/ai-social"
                style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1.5rem',
                  textDecoration: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  transition: 'transform 0.2s ease, border-color 0.2s ease',
                }}
              >
                <div>
                  <div style={{ width: '44px', height: '44px', borderRadius: 'var(--radius-md)', background: 'var(--accent-fill)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', marginBottom: '1rem' }}>
                    <Share2 size={22} />
                  </div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                    {isArtist ? 'Artist Booking Social Manager' : 'Event Guest & RSVP Social Manager'}
                  </h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {isArtist
                      ? 'Creates open-dates booking posts, showreel captions, and inquiry-driving hashtags across platforms.'
                      : 'Generates save-the-date, artist lineup reveals, and ticket/RSVP countdown social posts.'}
                  </p>
                </div>
                <div style={{ marginTop: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent)', fontWeight: 700, fontSize: '0.85rem' }}>
                  {isArtist ? 'Launch Artist Socials' : 'Launch Event Socials'} <ChevronRight size={16} />
                </div>
              </Link>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
