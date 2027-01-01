// GoArts AI - Plan an event, find matching artists or ask a question; artists get a show planner here instead
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Send } from 'lucide-react';
import { Navbar, Footer, formatINR } from '../components/shared';
import { PageHead, HeadTabs, PickOrType, ToolEmpty, ToolLoading } from '../components/Tool';
import { ArtistMatcher, EventPlan, EVENT_TYPES, LANGUAGES } from '../components/EventPlan';
import { DEFAULT_CITIES } from '../components/CityPicker';
import GigPlanner from '../components/GigPlanner';
import { aiAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import { useAccess } from '../context/accessContextCore';
import AccessNote from '../components/access/AccessNote';
import toast from 'react-hot-toast';

const TABS = [
  { id: 'planner', label: 'Plan an event' },
  { id: 'matcher', label: 'Find artists' },
  { id: 'chat', label: 'Ask a question' },
];

const WELCOME = {
  sender: 'assistant',
  text: 'Hello! Tell me about your event, or ask about artists, prices and how booking works.',
  suggestions: ['Plan a wedding reception', 'Recommend college fest bands', 'Average artist rates', 'How booking works'],
};

const Shell = ({ children }) => (
  <>
    <Navbar />
    <main style={{ minHeight: '100vh' }}>{children}</main>
    <Footer />
  </>
);

// Replies use **bold**
const withBold = (text = '') => text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

function EventPlanner({ start }) {
  const [form, setForm] = useState({
    eventType: start?.eventType || 'Wedding',
    city: start?.city || 'Hyderabad',
    budget: start?.budget || '150000',
    audienceSize: '300',
    language: '',
    date: start?.date || '',
    description: '',
  });
  const { allowed, requireAccess } = useAccess();
  const started = useRef(false);
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const field = (key) => ({ value: form[key], onChange: (e) => set(key)(e.target.value) });

  const generate = async (e) => {
    e?.preventDefault();
    if (!requireAccess('make a plan')) return;
    const eventType = form.eventType.trim();
    const city = form.city.trim();
    setLoading(true);
    try {
      const { data } = await aiAPI.plan({
        ...form,
        eventType,
        city,
        budget: Number(form.budget),
        audienceSize: Number(form.audienceSize),
      });
      setPlan(data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not make the plan. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // The home page sends people here with the event already filled in
  useEffect(() => {
    if (!allowed || started.current || !(start?.eventType || start?.city)) return;
    started.current = true;
    generate();
  }, [allowed]);

  return (
    <div className="tool tool--nested">
      <form className="tool__form" onSubmit={generate}>
        <PickOrType id="planner-event-type" label="Event" options={EVENT_TYPES} value={form.eventType} onChange={set('eventType')} placeholder="Sangeet, half saree, housewarming" />
        <PickOrType id="planner-city" label="City" options={DEFAULT_CITIES} value={form.city} onChange={set('city')} placeholder="Your city or town" />
        <div>
          <div className="tool__range"><label htmlFor="planner-budget-range" className="form-label">Entertainment budget</label><strong>{formatINR(Number(form.budget))}</strong></div>
          <input id="planner-budget-range" type="range" min="25000" max="1000000" step="5000" {...field('budget')} />
          <div className="tool__range"><span>₹25,000</span><span>₹10,00,000</span></div>
        </div>
        <div className="tool__pair">
          <div>
            <label className="form-label" htmlFor="planner-audience">Guests</label>
            <input id="planner-audience" type="number" min="1" className="form-input" {...field('audienceSize')} />
          </div>
          <div>
            <label className="form-label" htmlFor="planner-language">Language</label>
            <select id="planner-language" className="form-input" {...field('language')}><option value="">Any</option>{LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}</select>
          </div>
        </div>
        <div>
          <label className="form-label" htmlFor="planner-date">Date (optional)</label>
          <input id="planner-date" type="date" className="form-input" {...field('date')} />
        </div>
        <div>
          <label className="form-label" htmlFor="planner-description">What do you have in mind? (optional)</label>
          <textarea id="planner-description" className="form-input" rows="3" placeholder="A lively sangeet with a live band, then a DJ" {...field('description')} />
        </div>
        <button id="btn-generate-plan" type="submit" className="btn btn-hot btn-full" disabled={loading}>{loading ? 'Making your plan' : 'Make my plan'}</button>
      </form>

      <div aria-live="polite">
        {loading ? <ToolLoading jump text="Making your plan" /> : plan ? <EventPlan {...plan} /> : (
          <ToolEmpty items={['Artists who fit your event and budget', 'How to split the budget', 'What to do each week until the event', 'A stage and sound checklist']} />
        )}
      </div>
    </div>
  );
}

export function AskTab({ welcome = WELCOME }) {
  const { requireAccess } = useAccess();
  const [messages, setMessages] = useState([welcome]);
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState('English');
  const [loading, setLoading] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, loading]);

  const send = async (text) => {
    const question = text.trim();
    if (!question || loading || !requireAccess('ask questions')) return;
    setMessages((prev) => [...prev, { sender: 'user', text: question }]);
    setInput('');
    setLoading(true);
    try {
      const { data } = await aiAPI.chat({ message: question, language, history: messages.slice(1) });
      setMessages((prev) => [...prev, { sender: 'assistant', text: data.response, notice: data.notice, suggestions: data.suggestions || [] }]);
    } catch {
      setMessages((prev) => [...prev, { sender: 'assistant', text: 'I could not answer just now. Please ask again in a moment.' }]);
    } finally {
      setLoading(false);
    }
  };

  const last = messages[messages.length - 1];
  return (
    <section className="ask" aria-label="Ask a question">
      <div className="ask__bar">
        <label>
          Answer in
          <select className="form-select" value={language} onChange={(e) => setLanguage(e.target.value)}>
            {['English', 'Hindi', 'Telugu', 'Tamil', 'Kannada', 'Malayalam', 'Marathi', 'Gujarati', 'Bengali', 'Punjabi'].map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        {messages.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMessages([welcome])}>Start again</button>}
      </div>
      <div className="ask__list" ref={listRef} aria-live="polite">
        {messages.map((msg, i) => <p key={i} className={`ask__msg ask__msg--${msg.sender}`}>{withBold(msg.text)}{msg.notice && <small style={{ display: 'block', marginTop: '0.5rem' }}>{msg.notice}</small>}</p>)}
        {loading && <ToolLoading text="Writing an answer" />}
        {!loading && last.suggestions?.length > 0 && (
          <div className="ask__ideas">{last.suggestions.map((idea) => <button key={idea} type="button" onClick={() => send(idea)}>{idea}</button>)}</div>
        )}
      </div>
      <form className="ask__form" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input id="chat-input" className="form-input" aria-label="Your question" placeholder="Ask about prices, artists or booking" value={input} onChange={(e) => setInput(e.target.value)} />
        <button id="btn-chat-send" type="submit" className="btn btn-hot" disabled={!input.trim() || loading}><Send size={18} /> Send</button>
      </form>
    </section>
  );
}

export default function AIPlannerPage() {
  const { user } = useAuth();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'planner';
  const setTab = (next) => setParams({ tab: next }, { replace: true, state });

  if (user?.role === 'artist') {
    return (
      <Shell>
        <PageHead title="Plan your next show" text="Get a song order, a stage list and a running order for a gig." />
        <div className="container tool-page">
          <AccessNote action="plan shows with AI" />
          <GigPlanner />
          <nav className="tool-links" aria-label="Related pages">
            <Link className="band__link" to="/events">Find open gigs</Link>
            <Link className="band__link" to="/artist/dashboard?tab=analytics">Update my audience details</Link>
            <Link className="band__link" to="/ai-ecosystem">Open AI Studio</Link>
          </nav>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHead title="AI Planner" text="Tell us about your event and get artists, a budget and a to-do list.">
        <HeadTabs tabs={TABS} active={tab} onChange={setTab} label="What do you want to do?" />
      </PageHead>
      <div className="container tool-page">
        <AccessNote action="use the AI planner" />
        {/* Kept on the page so a plan is still there after looking at another tab */}
        <div hidden={tab !== 'planner'}><EventPlanner start={state} /></div>
        <div hidden={tab !== 'matcher'}><ArtistMatcher /></div>
        <div hidden={tab !== 'chat'}><AskTab /></div>
      </div>
    </Shell>
  );
}
