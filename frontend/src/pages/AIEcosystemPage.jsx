// GoArts AI - AI Studio: one page of tools, with a different set for customers, artists and admins
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ArtistPhoto from '../components/ArtistPhoto';
import { Navbar, Footer } from '../components/shared';
import { PageHead, HeadTabs, PickOrType, ToolEmpty, ToolLoading } from '../components/Tool';
import { ArtistMatcher, EventPlan, EVENT_TYPES, artistImage, artistName } from '../components/EventPlan';
import { DEFAULT_CITIES } from '../components/CityPicker';
import GigPlanner from '../components/GigPlanner';
import WritingHelper, { HELPERS } from '../components/WritingHelper';
import { errorText } from '../components/studio/Fields';
import { aiAPI, artistsAPI, adminAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import { useAccess } from '../context/accessContextCore';
import AccessNote from '../components/access/AccessNote';
import toast from 'react-hot-toast';

const TABS = {
  admin: [
    { id: 'insights', label: 'Ask about GoArts' },
    { id: 'support-reply', label: 'Support replies' },
    { id: 'notice', label: 'Notices' },
    { id: 'matching', label: 'Artists for a customer' },
    { id: 'rating', label: 'Talent scores' },
    { id: 'prediction', label: 'Demand' },
    { id: 'activity', label: 'AI activity' },
  ],
  artist: [
    { id: 'gig-prep', label: 'Plan a show' },
    { id: 'pitch', label: 'Write a pitch' },
    { id: 'bio', label: 'Profile text' },
    { id: 'reply', label: 'Reply to customers' },
    { id: 'my-rating', label: 'My talent score' },
    { id: 'my-analytics', label: 'My audience' },
    { id: 'prediction', label: 'Demand' },
  ],
  customer: [
    { id: 'matching', label: 'Find artists' },
    { id: 'planner', label: 'Plan an event' },
    { id: 'gig-post', label: 'Write a gig post' },
    { id: 'invite', label: 'Message guests' },
    { id: 'artist-message', label: 'Message an artist' },
    { id: 'rating', label: 'Talent scores' },
    { id: 'analytics', label: 'Audience' },
    { id: 'prediction', label: 'Demand' },
  ],
};

const HEAD = {
  admin: 'Ask about your business, answer support requests and see how AI is used on GoArts.',
  artist: 'Plan shows, win gigs, write your profile and see when demand is high.',
  customer: 'Find the right artist, plan your event and write to artists and guests.',
};
const PROMOTE = {
  customer: ['Promote your event', ['An invitation or poster with your own photo and words.', 'A video invitation from your photos and clips, with music.', 'Captions for each app, in your language.']],
  artist: ['Promote your act', ['A poster for your next show, with your own photo.', 'A video of what you do, from your clips, with music.', 'Captions that bring people to your shows.']],
  admin: ['Promote GoArts', ['Posters for campaigns, festivals and artists.', 'Videos for the GoArts pages.', 'Posts for artists and for customers.']],
};

const today = () => new Date().toISOString().split('T')[0];
const count = (n) => Number(n || 0).toLocaleString('en-IN');

function PlannerTab() {
  const [form, setForm] = useState({ description: '', eventType: '', city: '', budget: '', audienceSize: '' });
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const { requireAccess } = useAccess();
  const generate = async (e) => {
    e.preventDefault();
    if (!form.description.trim() && !form.eventType.trim()) return toast.error('Describe your event or choose what it is.');
    if (!requireAccess('make a plan')) return;
    setLoading(true);
    try {
      const { data } = await aiAPI.plan({ ...form, eventType: form.eventType.trim(), city: form.city.trim() });
      setPlan(data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not make the plan. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="tool tool--nested">
      <form className="tool__form" onSubmit={generate}>
        <div>
          <label className="form-label" htmlFor="studio-describe">Describe your event</label>
          <textarea id="studio-describe" className="form-input" rows={5} placeholder="A college fest in Hyderabad for 2,000 students with live music, for ₹5 lakh" value={form.description} onChange={(e) => set('description')(e.target.value)} />
        </div>
        <PickOrType label="Event (optional)" options={EVENT_TYPES} value={form.eventType} onChange={set('eventType')} emptyLabel="Take it from my description" placeholder="Sangeet, haldi, alumni night" />
        <PickOrType label="City (optional)" options={DEFAULT_CITIES} value={form.city} onChange={set('city')} emptyLabel="Take it from my description" placeholder="Your city or town" />
        <div className="tool__pair">
          <div>
            <label className="form-label" htmlFor="studio-budget">Budget in ₹</label>
            <input id="studio-budget" className="form-input" type="number" min="0" placeholder="Optional" value={form.budget} onChange={(e) => set('budget')(e.target.value)} />
          </div>
          <div>
            <label className="form-label" htmlFor="studio-guests">Guests</label>
            <input id="studio-guests" className="form-input" type="number" min="1" placeholder="Optional" value={form.audienceSize} onChange={(e) => set('audienceSize')(e.target.value)} />
          </div>
        </div>
        <button type="submit" className="btn btn-hot btn-full" disabled={loading}>{loading ? 'Making your plan' : 'Make my plan'}</button>
      </form>
      <div aria-live="polite">
        {loading ? <ToolLoading jump text="Making your plan" /> : plan ? <EventPlan {...plan} /> : (
          <ToolEmpty items={['Artists who fit your event and budget', 'How to split the budget', 'What to do each week until the event', 'A stage and sound checklist']} />
        )}
      </div>
    </div>
  );
}

/** Pick an artist on the left, see `render(data, artist)` on the right. */
function ArtistTool({ load, render, loadingText }) {
  const [artists, setArtists] = useState(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [data, setData] = useState(null);

  useEffect(() => {
    artistsAPI.list({ limit: 50 })
      .then((res) => {
        const list = res.data.artists || [];
        setArtists(list);
        setSelected(list[0] || null);
      })
      .catch(() => setArtists([]));
  }, []);

  useEffect(() => {
    if (!selected) return undefined;
    let current = true;
    setData(null);
    load(selected.id)
      .then((res) => { if (current) setData(res.data); })
      .catch(() => { if (current) toast.error('Could not load this artist.'); });
    return () => { current = false; };
  }, [selected]);

  if (!artists) return <ToolLoading text="Loading artists" />;
  const q = query.trim().toLowerCase();
  const shown = artists.filter((a) => `${artistName(a)} ${a.category || ''} ${a.city || ''}`.toLowerCase().includes(q));

  return (
    <div className="tool tool--nested">
      <div className="picker">
        <input className="form-input" aria-label="Find an artist" placeholder="Name, type or city" value={query} onChange={(e) => setQuery(e.target.value)} />
        <ul>
          {shown.map((a) => (
            <li key={a.id}>
              <button type="button" aria-pressed={selected?.id === a.id} onClick={() => setSelected(a)}>
                <span className="picker__photo"><ArtistPhoto src={artistImage(a)} name={artistName(a)} /></span>
                <span><b>{artistName(a)}</b><small>{[a.category, a.city].filter(Boolean).join(', ')}</small></span>
              </button>
            </li>
          ))}
          {shown.length === 0 && <li><p className="tool__text">No artist matches that.</p></li>}
        </ul>
      </div>
      <div aria-live="polite">{selected && (data ? render(data, selected) : <ToolLoading text={loadingText} />)}</div>
    </div>
  );
}

function ScoreDetails({ data, artist }) {
  return (
    <>
      <div className="tool__head">
        <div><h2>{artistName(artist)}</h2><p>{[artist.serviceType || artist.category, artist.city].filter(Boolean).join(', ')}</p></div>
        <div><strong style={{ fontFamily: 'var(--font-display)', fontSize: '2.5rem', lineHeight: 1 }}>{data.talentScore ?? 'No score'}</strong>{data.talentScore != null && ' out of 100'}<p>{data.label}</p></div>
      </div>
      <ul className="meters">
        {(data.factors || []).map((f) => (
          <li key={f.name}>
            <p><b>{f.name}</b><span>{f.score === null ? 'No data yet' : `${f.score} of ${f.max}`}</span></p>
            {f.score !== null && <div className="meter"><span style={{ width: `${Math.min(100, (f.score / f.max) * 100)}%` }} /></div>}
            <small>{f.note}</small>
          </li>
        ))}
      </ul>
      <p className="tool__text">The score uses real bookings, reviews, the profile and the ID check.</p>
    </>
  );
}

const List = ({ title, empty, items }) => (
  <section className="tool__part">
    <h3>{title}</h3>
    {items.length > 0 ? <ul className="rows">{items.map(([label, value, note], i) => <li key={i}><span>{label}{note && <small>{note}</small>}</span>{value !== undefined && <strong style={{ flexShrink: 0 }}>{value}</strong>}</li>)}</ul> : <p className="tool__text">{empty}</p>}
  </section>
);

function AudienceDetails({ data, title, action }) {
  const a = data.analytics;
  const mood = a.crowdReactions || {};
  const hasReviews = a.totalReviews > 0;
  const months = a.monthlyTrend || [];
  const busiest = Math.max(...months.map((m) => m.bookings), 1);
  const figures = [
    ['Average crowd', a.estimatedAvgAudienceSize > 0 ? count(a.estimatedAvgAudienceSize) : 'None yet', a.peakAudienceRecorded > 0 && `Largest ${count(a.peakAudienceRecorded)}`],
    ['Crowd response', a.engagementRate > 0 ? `${a.engagementRate}%` : 'None yet', hasReviews ? `${Number(a.averageRating || 0).toFixed(1)} from ${a.totalReviews} ${a.totalReviews === 1 ? 'review' : 'reviews'}` : data.updatedByArtist && 'Entered by the artist'],
    ['Completed shows', a.completedShows || 0, `${a.totalBookings || 0} bookings in all`],
    ['Customers who booked again', `${a.repeatClientRate || 0}%`, a.venueFillRate && `Venue filled: ${a.venueFillRate}`],
  ];
  return (
    <>
      <div className="tool__head">
        <div><h2>{title || data.artistName}</h2><p>{title ? 'Customers see these figures before they book you.' : [data.category, data.city, data.updatedByArtist && 'updated by the artist'].filter(Boolean).join(', ')}</p></div>
        {action}
      </div>
      <dl className="figures">{figures.map(([label, value, note]) => <div key={label}><dd>{value}{note && <small>{note}</small>}</dd><dt>{label}</dt></div>)}</dl>

      <div className="tool__cols">
        <section className="tool__part">
          <h3>How crowds react</h3>
          {mood.sentimentLabel && <p className="tool__text">{mood.sentimentLabel}</p>}
          {(hasReviews || mood.enthusiastic > 0) && (
            <ul className="meters">
              {[['Loved it (4 to 5 stars)', mood.enthusiastic], ['Liked it (3 stars)', mood.joyful], ['Mixed', mood.neutral]].map(([label, value]) => (
                <li key={label}><p><span>{label}</span><b>{value || 0}%</b></p><div className="meter"><span style={{ width: `${value || 0}%` }} /></div></li>
              ))}
            </ul>
          )}
          <ul className="rows">
            <li><span>Shows completed</span><span>{mood.encoreFrequency || 'None yet'}</span></li>
            <li><span>Five-star reviews</span><span>{mood.standingOvations || 'None yet'}</span></li>
          </ul>
        </section>
        <List title="Popular songs and moments" empty="None added yet." items={(a.popularSongs || []).map((s) => (typeof s === 'string' ? [s] : [s.title, s.requests, s.reaction]))} />
        {months.some((m) => m.bookings > 0) && (
          <section className="tool__part">
            <h3>Bookings in the last six months</h3>
            <div className="bars">{months.map((m) => <div key={m.month}><b>{m.bookings}</b><span style={{ height: `${Math.round((m.bookings / busiest) * 100)}%` }} /><small>{m.month}</small></div>)}</div>
          </section>
        )}
        {a.topEventTypes?.length > 0 && <List title="Events" items={a.topEventTypes.map((e) => [e.type, e.count])} />}
        {a.topCities?.length > 0 && <List title="Cities" items={a.topCities.map((c) => [c.city, c.count])} />}
        {data.insights?.length > 0 && <List title="In short" items={data.insights.map((text) => [text])} />}
      </div>
    </>
  );
}

/** Loads the signed-in artist's own figures with `load(artistId)`. */
function MyArtist({ load, render, loadingText }) {
  const [state, setState] = useState({ loading: true });
  const refresh = () => {
    setState({ loading: true });
    artistsAPI.getMyProfile()
      .then(async ({ data: { artist } }) => setState({ artist, data: artist?.id ? (await load(artist.id)).data : null }))
      .catch((err) => setState({ error: err.response?.data?.error || 'Could not load your figures.' }));
  };
  useEffect(refresh, []);
  if (state.loading) return <ToolLoading text={loadingText} />;
  if (state.error || !state.data) {
    return <p className="tool__note" style={{ marginTop: 0 }}><span>{state.error || 'Finish your artist profile first.'}</span><button type="button" className="btn btn-outline btn-sm" onClick={refresh}>Try again</button></p>;
  }
  return render(state.data, state.artist);
}

function PredictionTab({ isArtist }) {
  const { user } = useAuth();
  const [form, setForm] = useState({ city: '', eventType: '', date: '' });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState(null);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    if (user) aiAPI.myMembership().then(({ data }) => setPlan(data)).catch(() => {});
  }, [user]);
  const { requireAccess } = useAccess();
  const locked = user && plan && !plan.isPro;

  const predict = async (e) => {
    e.preventDefault();
    if (!form.city.trim() && !form.eventType.trim()) return toast.error('Choose a city or an event.');
    if (!requireAccess('check demand')) return;
    setLoading(true);
    try {
      const { data } = await aiAPI.predictEvent({ ...form, city: form.city.trim(), eventType: form.eventType.trim() });
      setResult(data.prediction);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not check demand.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="tool tool--nested">
      <form className="tool__form" onSubmit={predict}>
        <PickOrType label="City" options={DEFAULT_CITIES} value={form.city} onChange={set('city')} emptyLabel="Choose a city" placeholder="Your city or town" />
        <PickOrType label="Event" options={EVENT_TYPES} value={form.eventType} onChange={set('eventType')} emptyLabel="Choose an event" placeholder="Sangeet, Dandiya, expo" />
        <div>
          <label className="form-label" htmlFor="demand-date">Date (optional)</label>
          <input id="demand-date" className="form-input" type="date" min={today()} value={form.date} onChange={(e) => set('date')(e.target.value)} />
        </div>
        {locked ? (
          <>
            <p>Demand is part of the Pro and Elite plans.</p>
            <Link to="/premium" className="btn btn-hot btn-full">See plans</Link>
          </>
        ) : <button type="submit" className="btn btn-hot btn-full" disabled={loading}>{loading ? 'Checking demand' : 'Check demand'}</button>}
      </form>
      <div aria-live="polite">
        {loading ? <ToolLoading jump text="Checking demand" /> : !result ? (
          <ToolEmpty items={isArtist ? ['How busy your city is for that event', 'What others like you charge', 'The best dates to keep free'] : ['How many artists are free around your date', 'What artists usually charge', 'Better dates, if you can move']} />
        ) : (
          <>
            <div className="tool__head"><div><h2>{result.demandLabel}</h2><p>{result.eventType}, {result.city}</p></div></div>
            <dl className="figures">
              <div><dd>{result.artistsFree} of {result.artistsTotal}</dd><dt>Artists free</dt></div>
              <div><dd>{result.bookingsNear}</dd><dt>Bookings near this date</dt></div>
              <div><dd>{result.gigsNear}</dd><dt>Open gigs near this date</dt></div>
              <div><dd style={{ fontSize: '1.3rem' }}>{result.priceRange ? [...new Set([result.priceRange.min, result.priceRange.max])].join(' to ') : 'Not enough data'}</dd><dt>Usual price</dt></div>
            </dl>
            <div className="tool__cols">
              {result.bestDates?.length > 0 && <List title="Good dates" items={result.bestDates.map((d) => [new Date(`${d.date}T00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }), undefined, d.note])} />}
              {result.recommendations?.length > 0 && <List title="What to do" items={result.recommendations.map((text) => [text])} />}
            </div>
            <p className="tool__text">{result.basis}</p>
          </>
        )}
      </div>
    </div>
  );
}

/** Asks the real AI service for a tiny answer, so an admin can see if the key works. */
function AICheck() {
  const [state, setState] = useState({});
  const check = async (what) => {
    setState((s) => ({ ...s, [what]: { loading: true } }));
    let result;
    try { result = (await aiAPI.check(what)).data; } catch (err) { result = { ok: false, message: errorText(err, 'The check could not run. Please try again.') }; }
    setState((s) => ({ ...s, [what]: result }));
  };
  return (
    <section className="tool__part" aria-live="polite">
      <h2 className="tool-title">Is AI working?</h2>
      <ul className="rows">
        {[['text', 'Writing and planning', 'Used by every AI tool.'], ['pictures', 'AI pictures', 'Used in posters and reels. Google charges for each picture, about ₹3, this check included.']].map(([what, name, about]) => {
          const r = state[what];
          return (
            <li key={what}>
              <span>
                <b>{name}</b><small>{about}</small>
                {r && !r.loading && <span style={{ display: 'block', marginTop: '0.4rem', fontWeight: 600, color: r.ok ? 'var(--color-success)' : 'var(--color-error)' }}>{r.ok ? `Working, with ${r.model}${r.seconds ? `, ${r.seconds} seconds` : ''}` : r.message}</span>}
                {r?.detail && <small style={{ overflowWrap: 'anywhere' }}>{r.detail}</small>}
                {r?.image && <img src={r.image} alt="Test result" style={{ width: '8rem', marginTop: '0.5rem', borderRadius: 'var(--radius-md)' }} />}
              </span>
              <button type="button" className="btn btn-outline btn-sm" style={{ flexShrink: 0 }} disabled={r?.loading} onClick={() => check(what)}>{r?.loading ? 'Checking' : 'Check'}</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ActivityTab() {
  const [feed, setFeed] = useState(null);
  const [role, setRole] = useState('all');
  const load = () => {
    setFeed(null);
    adminAPI.aiActivity(role !== 'all' ? { role } : {})
      .then(({ data }) => setFeed(data))
      .catch(() => { setFeed({ executions: [] }); toast.error('Could not load AI activity.'); });
  };
  useEffect(load, [role]);

  return (
    <>
      <AICheck />
      <div className="tool__head" style={{ marginTop: '2.5rem' }}>
        <div><h2 className="tool-title">AI activity</h2><p>Every plan, match, poster and score made with AI, newest first.</p></div>
        <button type="button" className="btn btn-outline btn-sm" onClick={load}>Refresh</button>
      </div>
      <dl className="figures">
        {[['All uses', feed?.total], ['By customers', feed?.byRole?.customer], ['By artists', feed?.byRole?.artist], ['By admins', feed?.byRole?.admin]].map(([label, value]) => <div key={label}><dd>{feed ? count(value) : '…'}</dd><dt>{label}</dt></div>)}
      </dl>
      <div className="home-tabs" role="group" aria-label="Show" style={{ marginTop: '1.25rem' }}>
        {[['all', 'Everyone'], ['customer', 'Customers'], ['artist', 'Artists']].map(([id, label]) => <button key={id} type="button" aria-pressed={role === id} onClick={() => setRole(id)}>{label}</button>)}
      </div>
      {!feed ? <ToolLoading text="Loading activity" /> : feed.executions?.length > 0 ? (
        <ul className="rows">
          {feed.executions.map((ex) => (
            <li key={ex.id}>
              <span><b>{ex.action}</b><small>{[ex.userName, `${ex.userRole}, ${ex.planUsed} plan`, ex.targetSummary].filter(Boolean).join(' · ')}</small></span>
              <small style={{ flexShrink: 0 }}>{new Date(ex.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small>
            </li>
          ))}
        </ul>
      ) : <p className="tool__text">Nothing yet. Uses appear here as people make plans, posters and matches.</p>}
    </>
  );
}

const loadScore = (id) => aiAPI.talentScore(id);
const loadAudience = (id) => aiAPI.audienceAnalytics(id);

// These show public scores, or an artist's own figures, so they need no approved ID
const OPEN_TABS = ['rating', 'my-rating', 'my-analytics'];

export default function AIEcosystemPage() {
  const { user } = useAuth();
  const role = ['admin', 'artist'].includes(user?.role) ? user.role : 'customer';
  const tabs = TABS[role];
  const [params, setParams] = useSearchParams();
  const chosen = params.get('tool');
  const tab = tabs.some((t) => t.id === chosen) ? chosen : tabs[0].id;
  const isArtist = role === 'artist';
  const { allowed } = useAccess();
  const [promote, about] = PROMOTE[role];

  return (
    <>
      <Navbar />
      <main style={{ minHeight: '100vh' }}>
        <PageHead title="AI Studio" text={HEAD[role]}>
          <HeadTabs tabs={tabs} active={tab} onChange={(tool) => setParams({ tool }, { replace: true })} label="Tools" />
        </PageHead>
        <div className="container tool-page">
          {!OPEN_TABS.includes(tab) && <AccessNote action="use this tool" lead={tab === 'prediction' && !user ? 'Demand is part of the Pro and Elite plans.' : ''} />}
          {tab === 'activity' && <ActivityTab />}
          {HELPERS[tab] && <WritingHelper key={tab} tool={tab} />}
          {tab === 'gig-prep' && <GigPlanner />}
          {tab === 'matching' && <ArtistMatcher />}
          {tab === 'planner' && <PlannerTab />}
          {tab === 'rating' && <ArtistTool key="rating" load={loadScore} loadingText="Loading the score" render={(data, artist) => <ScoreDetails data={data} artist={artist} />} />}
          {tab === 'analytics' && !allowed && <ToolEmpty items={['How big an artist’s crowds are', 'How crowds react to them', 'The cities and events they play most']} />}
          {tab === 'analytics' && allowed && <ArtistTool key="audience" load={loadAudience} loadingText="Loading the audience" render={(data) => <AudienceDetails data={data} />} />}
          {tab === 'my-rating' && (
            <MyArtist key="my-rating" load={loadScore} loadingText="Loading your score" render={(data, artist) => (
              <><ScoreDetails data={data} artist={artist} /><Link to="/artist/dashboard?tab=profile" className="btn btn-hot" style={{ marginTop: '1.25rem' }}>Improve my profile</Link></>
            )} />
          )}
          {tab === 'my-analytics' && (
            <MyArtist key="my-audience" load={loadAudience} loadingText="Loading your audience" render={(data) => (
              <AudienceDetails data={data} title="My audience" action={<Link to="/artist/dashboard?tab=analytics" className="btn btn-hot btn-sm">Update my audience</Link>} />
            )} />
          )}
          {tab === 'prediction' && <PredictionTab isArtist={isArtist} />}
        </div>

        <section className="band band--tint" aria-labelledby="studio-promote">
          <div className="container">
            <div className="band__head">
              <div><h2 id="studio-promote">{promote}</h2>{role !== 'admin' && <p>These come with the Elite plan.</p>}</div>
              {role !== 'admin' && <Link className="band__link" to="/premium">See plans</Link>}
            </div>
            <ul className="tool-cards">
              <li><Link to="/ai-photos"><strong>Event photos</strong><span>{{ customer: 'A few photos of your event become a finished reel or poster.', artist: 'A few photos of your show become a finished reel or poster.', admin: 'A few photos of an event become a finished reel or poster.' }[role]}</span></Link></li>
              {[['/ai-poster', 'Poster maker'], ['/ai-reel', 'Reel maker'], ['/ai-social', 'Social posts']].map(([to, name], i) => <li key={to}><Link to={to}><strong>{name}</strong><span>{about[i]}</span></Link></li>)}
            </ul>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
