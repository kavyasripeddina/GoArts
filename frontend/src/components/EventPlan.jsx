// GoArts AI - Finding artists and reading an event plan, shared by the AI Planner and the AI Studio
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import ArtistPhoto from './ArtistPhoto';
import { formatINR } from './shared';
import { AINotice, PickOrType, ToolEmpty, ToolLoading } from './Tool';
import { DEFAULT_CITIES } from './CityPicker';
import { ownPhoto } from '../lib/artistPhoto';
import { aiAPI } from '../lib/api';
import { useAccess } from '../context/accessContextCore';
import toast from 'react-hot-toast';

export const EVENT_TYPES = ['Wedding', 'College Festival', 'Corporate Event', 'Birthday Party', 'Concert', 'Cultural Event', 'Brand Launch', 'Anniversary'];
export const LANGUAGES = ['Telugu', 'Hindi', 'Tamil', 'Kannada', 'English', 'Gujarati', 'Marathi', 'Punjabi'];
const CATEGORIES = ['Singer', 'Band', 'DJ', 'Dancer', 'Comedian', 'Instrumentalist', 'Magician', 'Cultural Troupe'];

export const artistName = (artist) => (artist?.displayName || artist?.name || artist?.stageName || artist?.userName || '').trim()
  || (artist?.category ? `${artist.category} performer` : 'GoArts artist');
export const artistImage = (artist) => [artist?.image, artist?.profileImage, artist?.avatar, artist?.images?.[0], artist?.userAvatar].map(ownPhoto).find(Boolean) || '';

const today = () => new Date().toISOString().split('T')[0];
const named = (value) => value && value !== 'Not specified';
// The planner service writes "T-8 weeks"
const plainTime = (time = '') => time.replace(/^T-(.+)$/, '$1 before');

/** One artist per row. `items` is a list of { artist, score, reasons }. */
function ArtistRows({ items }) {
  return (
    <ul className="ranks ranks--plain">
      {items.map(({ artist, score, reasons }) => {
        const [name, ...rest] = artistName(artist).split(' - ');
        return (
          <li key={artist.id}>
            <Link to={`/artists/${artist.id}`} className="ranks__photo" tabIndex={-1} aria-hidden="true">
              <ArtistPhoto src={artistImage(artist)} name={artistName(artist)} />
            </Link>
            <div className="ranks__who">
              <Link to={`/artists/${artist.id}`}>{name}</Link>
              <p>{[rest.join(' - ') || artist.category, artist.city].filter(Boolean).join(', ')}</p>
              <p className="ranks__star">
                {artist.reviewCount > 0 ? <><Star size={15} fill="currentColor" aria-hidden="true" /> {Number(artist.rating).toFixed(1)} ({artist.reviewCount})</> : 'No reviews yet'}
              </p>
            </div>
            <div className="ranks__fact">
              <strong>From {formatINR(artist.startingPrice)}</strong>
              {score !== undefined && <small>{score} out of 100 match</small>}
            </div>
            <div className="ranks__actions">
              <Link to={`/artists/${artist.id}`} className="btn btn-outline btn-sm">View and book</Link>
            </div>
            {reasons?.length > 0 && <p className="ranks__why">{reasons.slice(0, 4).join(' · ')}</p>}
          </li>
        );
      })}
    </ul>
  );
}

export function ArtistMatcher() {
  const [form, setForm] = useState({ eventType: 'Wedding', category: '', city: '', budget: '', language: '', audienceSize: '', date: '', wish: '' });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const field = (key) => ({ value: form[key], onChange: (e) => set(key)(e.target.value) });

  const { requireAccess } = useAccess();
  const find = async (e) => {
    e.preventDefault();
    if (!form.eventType.trim() && !form.category) return toast.error('Choose an event or a kind of artist.');
    if (!requireAccess('find artists with AI')) return;
    setLoading(true);
    try {
      const { data } = await aiAPI.match({ ...form, eventType: form.eventType.trim(), city: form.city.trim() });
      setResult(data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not find artists. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="tool tool--nested">
      <form className="tool__form" onSubmit={find}>
        <div>
          <label className="form-label" htmlFor="match-wish">What kind of performance do you want? (optional)</label>
          <textarea id="match-wish" className="form-input" rows={3} maxLength={500} placeholder="Old Hindi songs, calm during dinner, then something to dance to" {...field('wish')} />
        </div>
        <PickOrType label="Event" options={EVENT_TYPES} value={form.eventType} onChange={set('eventType')} emptyLabel="Any event" placeholder="Sangeet, housewarming, Dandiya" />
        <div>
          <label className="form-label" htmlFor="match-category">Kind of artist</label>
          <select id="match-category" className="form-input" {...field('category')}>
            <option value="">Any kind</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <PickOrType label="City" options={DEFAULT_CITIES} value={form.city} onChange={set('city')} emptyLabel="Any city" placeholder="Your city or town" />
        <div className="tool__pair">
          <div>
            <label className="form-label" htmlFor="match-budget">Budget in ₹</label>
            <input id="match-budget" className="form-input" type="number" min="0" placeholder="50000" {...field('budget')} />
          </div>
          <div>
            <label className="form-label" htmlFor="match-guests">Guests</label>
            <input id="match-guests" className="form-input" type="number" min="1" placeholder="300" {...field('audienceSize')} />
          </div>
          <div>
            <label className="form-label" htmlFor="match-language">Language</label>
            <select id="match-language" className="form-input" {...field('language')}>
              <option value="">Any</option>
              {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label" htmlFor="match-date">Date</label>
            <input id="match-date" className="form-input" type="date" min={today()} {...field('date')} />
          </div>
        </div>
        <button type="submit" className="btn btn-hot btn-full" disabled={loading}>{loading ? 'Finding artists' : 'Find artists'}</button>
      </form>

      <div aria-live="polite">
        {loading ? <ToolLoading jump text="Comparing artists with your event" /> : !result ? (
          <ToolEmpty title="Find artists who fit" items={['Artists ranked by how well they fit your event', 'The reasons behind each match', 'Starting prices, so you can compare quickly']} />
        ) : result.matches?.length > 0 ? (
          <>
            <AINotice text={result.notice} />
            <h2 style={{ marginBottom: '0.75rem' }}>{result.matches.length} {result.matches.length === 1 ? 'artist fits' : 'artists fit'}</h2>
            <ArtistRows items={result.matches} />
          </>
        ) : (
          <>
            <h2>No artist fits all of that</h2>
            <p className="tool__text">Try a higher budget, or leave the kind of artist open.</p>
          </>
        )}
      </div>
    </div>
  );
}

export function EventPlan({ plan, notice }) {
  const needs = plan.interpretedRequirements || {};
  return (
    <>
      <AINotice text={notice} />
      <div className="tool__head">
        <div>
          <h2>Your {String(needs.eventType || 'event').toLowerCase()} plan</h2>
          <p>{[named(needs.city) && needs.city, named(needs.audienceSize) && `${needs.audienceSize} guests`, named(needs.language) && needs.language, named(needs.date) && needs.date, named(needs.budget) && `${needs.budget} budget`].filter(Boolean).join(', ')}</p>
        </div>
      </div>

      {plan.artistRecommendations?.map((group) => (
        <section className="tool__part" key={group.category}>
          <h3 style={{ marginBottom: '0.75rem' }}>{group.category}</h3>
          {group.artists?.length > 0 ? <ArtistRows items={group.artists.map((artist) => ({ artist }))} /> : (
            <p className="tool__text">Nobody fits this part of the budget. <Link to={`/artists?category=${encodeURIComponent(group.category)}`} style={{ color: 'var(--accent)', fontWeight: 600 }}>See all in {group.category}</Link></p>
          )}
        </section>
      ))}

      <div className="tool__cols">
        {plan.budgetAllocation?.length > 0 && (
          <section className="tool__part">
            <h3>Budget split</h3>
            <ul className="rows">
              {plan.budgetAllocation.map((item, i) => <li key={i}><span>{item.category}{item.note && <small>{item.note}</small>}</span><strong>{formatINR(item.allocated)}</strong></li>)}
            </ul>
          </section>
        )}
        {plan.timeline?.length > 0 && (
          <section className="tool__part">
            <h3>What to do when</h3>
            <ul className="rows rows--time">
              {plan.timeline.map((step, i) => <li key={i}><strong>{plainTime(step.time)}</strong><span>{step.task}</span></li>)}
            </ul>
          </section>
        )}
        {plan.technicalRequirements?.length > 0 && (
          <section className="tool__part">
            <h3>Stage and sound checklist</h3>
            <ul className="rows">{plan.technicalRequirements.map((item, i) => <li key={i}>{item}</li>)}</ul>
          </section>
        )}
        {plan.assumptions?.length > 0 && (
          <section className="tool__part">
            <h3>Good to know</h3>
            <ul className="rows">{plan.assumptions.map((item, i) => <li key={i}>{item}</li>)}</ul>
          </section>
        )}
      </div>
    </>
  );
}
