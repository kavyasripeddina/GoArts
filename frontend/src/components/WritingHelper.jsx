// GoArts AI - Writing helpers: each account type has its own, and drafts can be edited, copied or used
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import { PickOrType, ToolEmpty, ToolLoading } from './Tool';
import { SelectField, TextField, TONES, WRITING_LANGUAGES, errorText } from './studio/Fields';
import { EVENT_TYPES } from './EventPlan';
import { DEFAULT_CITIES } from './CityPicker';
import { aiAPI, artistsAPI, eventsAPI, supportAPI } from '../lib/api';
import { copyText } from '../lib/utils';
import { useAccess } from '../context/accessContextCore';
import './studio/studio.css';

const KINDS = ['Singer', 'Band', 'DJ', 'Dancer', 'Comedian', 'Instrumentalist', 'Magician', 'Cultural Troupe'];
const niceDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');

// What each helper asks for. `notes` is always there.
export const HELPERS = {
  'gig-post': {
    button: 'Write my gig post', fields: ['event', 'kind', 'city', 'date', 'budget'],
    notes: ['What are you looking for?', 'A Telugu singer for my brother’s sangeet, 2 hours, old and new songs, about 200 guests'],
    gives: ['A title and description for your gig', 'Two versions to choose from', 'The questions artists are likely to ask you'],
    next: ['/events', 'Go to Open Gigs'],
  },
  invite: {
    button: 'Write the message', fields: ['event', 'date', 'venue'],
    notes: ['What should it say?', 'Invite friends to my daughter’s first birthday. Lunch at 1, magic show at 3'],
    gives: ['An invitation, reminder or update for your guests', 'In the language your guests speak', 'Two versions to choose from'],
  },
  'artist-message': {
    button: 'Write the message', fields: ['received', 'event', 'date'], received: 'What did the artist write? (optional)',
    notes: ['What do you want to say or ask?', 'Ask if they can play until 11 and bring their own sound system'],
    gives: ['A polite message you can send in the booking chat', 'Two versions to choose from'],
  },
  pitch: {
    button: 'Write my pitch', fields: ['gig'],
    notes: ['About the gig, or anything to mention', 'I played at a similar college fest last year'],
    gives: ['A pitch that answers what the host asked for', 'Only real facts from your profile', 'What to check before you send it'],
    next: ['/events', 'Send it on Open Gigs'],
  },
  bio: {
    button: 'Write my profile text', fields: [], use: 'Use on my profile',
    notes: ['What should hosts know about you?', '10 years on stage, trained in Carnatic music, I also host shows in Telugu'],
    gives: ['An “About” text in your own voice', 'One tap to put it on your profile', 'What your profile is still missing'],
  },
  reply: {
    button: 'Write my reply', fields: ['received'], received: 'What did the customer write?',
    notes: ['What do you want to say? (optional)', 'I am free that day, but travel is extra'],
    gives: ['A warm, clear reply that moves towards a booking', 'Two versions to choose from'],
  },
  insights: {
    button: 'Get an answer', fields: [], plain: true,
    notes: ['What do you want to know?', 'Which kinds of artists do we need more of?'],
    ideas: ['What needs my attention today?', 'Which kinds of artists and cities are we short of?', 'How can we get more bookings this month?', 'Which artists should improve their profile?'],
    gives: ['An answer from the real GoArts figures', 'What to do next, most useful first', 'No customer names or contact details are sent to the AI'],
  },
  'support-reply': {
    button: 'Write the reply', fields: ['ticket'],
    notes: ['What do you want to tell them? (optional)', 'We are checking with the artist and will write again tomorrow'],
    gives: ['A kind, clear reply to a support request', 'What to check before you decide', 'No promises you did not make'],
    next: ['/admin?tab=support', 'Open support requests'],
  },
  notice: {
    button: 'Write the notice', fields: ['audience'],
    notes: ['What is the notice about?', 'Artists must send their ID by 15 January to stay visible'],
    gives: ['A short version for a phone notification', 'A longer version for email'],
  },
};

export default function WritingHelper({ tool }) {
  const helper = HELPERS[tool];
  const [form, setForm] = useState({ notes: '', tone: TONES[0], language: 'English', audience: 'Customers and artists' });
  const [list, setList] = useState(null); // gigs or support requests to choose from
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState('');
  const [using, setUsing] = useState(false);
  const has = (name) => helper.fields.includes(name);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const field = (key) => ({ value: form[key] || '', onChange: set(key) });

  useEffect(() => {
    if (has('gig')) eventsAPI.list().then(({ data }) => setList(data.events || [])).catch(() => setList([]));
    if (has('ticket')) supportAPI.all().then(({ data }) => setList((data.tickets || []).filter((t) => t.status !== 'closed'))).catch(() => setList([]));
  }, [tool]);

  const { requireAccess } = useAccess();
  const write = async (notes = form.notes) => {
    if (!requireAccess('use the writing tools')) return;
    setLoading(true);
    setFailed('');
    try {
      const { data } = await aiAPI.assist(tool, { ...form, notes });
      setResult(data);
    } catch (err) {
      setFailed(errorText(err, 'This could not be written. Please try again.'));
    } finally {
      setLoading(false);
    }
  };
  const edit = (i, text) => setResult((r) => ({ ...r, drafts: r.drafts.map((d, at) => (at === i ? { ...d, text } : d)) }));
  const useAsBio = async (bio) => {
    setUsing(true);
    try {
      await artistsAPI.updateMyProfile({ bio });
      toast.success('Your profile has the new text');
    } catch (err) {
      toast.error(errorText(err, 'Your profile could not be saved.'));
    } finally {
      setUsing(false);
    }
  };

  return (
    <div className="tool tool--nested">
      <form className="tool__form" onSubmit={(e) => { e.preventDefault(); write(); }}>
        {has('gig') && <SelectField label="Gig" value={form.gigId || ''} onChange={set('gigId')} options={[{ id: '', label: list?.length === 0 ? 'No open gigs now, so describe it below' : 'I will describe it below' }, ...(list || []).map((g) => ({ id: g.id, label: [g.title, g.city, niceDate(g.eventDate)].filter(Boolean).join(', ') }))]} />}
        {has('ticket') && (
          <SelectField label="Request" value={form.ticketId || ''} onChange={set('ticketId')} options={[{ id: '', label: 'I will paste the message' }, ...(list || []).map((t) => ({ id: t.id, label: `${t.topicLabel}: ${String(t.messages?.[0]?.text || t.text || '').slice(0, 60)}` }))]} />
        )}
        {(has('received') || (has('ticket') && !form.ticketId)) && <TextField label={helper.received || 'The message you got'} rows={4} maxLength={3000} {...field('received')} />}
        <TextField label={helper.notes[0]} rows={4} maxLength={1500} placeholder={helper.notes[1]} {...field('notes')} />
        {helper.ideas && <div className="tool__tags">{helper.ideas.map((idea) => <button key={idea} type="button" disabled={loading} style={{ textAlign: 'left' }} onClick={() => { set('notes')(idea); write(idea); }}>{idea}</button>)}</div>}
        {has('event') && <PickOrType label="Event" options={EVENT_TYPES} value={form.eventType || ''} onChange={set('eventType')} emptyLabel="Not given" placeholder="Sangeet, housewarming" />}
        {has('kind') && <SelectField label="Kind of artist" value={form.category || ''} onChange={set('category')} options={[{ id: '', label: 'Any kind' }, ...KINDS]} />}
        {has('city') && <PickOrType label="City" options={DEFAULT_CITIES} value={form.city || ''} onChange={set('city')} emptyLabel="Not given" placeholder="Your city or town" />}
        {has('venue') && <TextField label="Place" {...field('venue')} />}
        {(has('date') || has('budget')) && (
          <div className="tool__pair">
            {has('date') && <TextField label="Date" type="date" {...field('date')} />}
            {has('budget') && <TextField label="Budget in ₹" type="number" min="0" {...field('budget')} />}
          </div>
        )}
        {has('audience') && <SelectField label="Who is it for?" {...field('audience')} options={['Customers and artists', 'Customers', 'Artists']} />}
        <div className="tool__pair">
          {!helper.plain && <SelectField label="Style of words" {...field('tone')} options={TONES} />}
          <SelectField label="Language" {...field('language')} options={WRITING_LANGUAGES} />
        </div>
        <button type="submit" className="btn btn-hot btn-full" disabled={loading}>{loading ? 'Writing' : helper.button}</button>
      </form>

      <div aria-live="polite">
        {failed && !loading && <p className="studio__notice" role="alert">{failed}</p>}
        {loading ? <ToolLoading jump text={helper.plain ? 'Reading the figures' : 'Writing'} /> : !result ? <ToolEmpty items={helper.gives} /> : (
          <>
            {result.drafts.map((draft, i) => (
              <section className="tool__part" key={i} style={i === 0 ? { marginTop: 0 } : undefined}>
                <h3>{draft.label}</h3>
                <textarea className="form-input" aria-label={draft.label} rows={Math.min(16, Math.max(5, Math.ceil(draft.text.length / 70) + draft.text.split('\n').length))} value={draft.text} onChange={(e) => edit(i, e.target.value)} />
                <div className="studio__row" style={{ marginTop: '0.6rem' }}>
                  {helper.use && <button type="button" className="btn btn-hot btn-sm" disabled={using} onClick={() => useAsBio(draft.text)}>{helper.use}</button>}
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => copyText(draft.text)}><Copy size={16} /> Copy</button>
                  {tool === 'gig-post' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyText(draft.label)}>Copy the title</button>}
                </div>
              </section>
            ))}
            {result.tips.length > 0 && <section className="tool__part"><h3>{tool === 'gig-post' ? 'Artists may ask' : 'Check first'}</h3><ul className="rows">{result.tips.map((t) => <li key={t}>{t}</li>)}</ul></section>}
            {helper.next && <p style={{ marginTop: '1.25rem' }}><Link className="band__link" to={helper.next[0]}>{helper.next[1]}</Link></p>}
          </>
        )}
      </div>
    </div>
  );
}
