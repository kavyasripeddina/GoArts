// GoArts AI Social Media Manager
import { useState, useEffect } from 'react';
import { PageHead, ToolEmpty, ToolLoading, EliteNote } from '../components/Tool';
import { Link } from 'react-router-dom';
import { Navbar, Footer } from '../components/shared';
import { aiAPI } from '../lib/api';
import { useAuth } from '../context/useAuth';
import { Copy } from 'lucide-react';
import toast from 'react-hot-toast';

const PLATFORMS = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'twitter', label: 'X' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'youtube', label: 'YouTube' },
];
const platformName = (id) => PLATFORMS.find((p) => p.id === id)?.label || id;

const copy = (text) => navigator.clipboard.writeText(text).then(() => toast.success('Copied'), () => toast.error('Could not copy.'));

export default function AISocialManagerPage() {
  const { user } = useAuth();
  const isCustomerMode = user?.role === 'customer';
  const [form, setForm] = useState({
    artistName: user?.role === 'artist' ? (user.name || '') : 'Headliner Band',
    eventName: isCustomerMode ? 'Sangeet night' : '',
    eventDate: '',
    venue: '',
    platform: 'instagram',
    tone: 'exciting',
    genre: '',
  });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeP, setActiveP] = useState('instagram');
  const [membershipStatus, setMembershipStatus] = useState(null);
  const [loadingMembership, setLoadingMembership] = useState(true);

  useEffect(() => {
    const fetchMembership = async () => {
      try {
        const { data } = await aiAPI.myMembership();
        setMembershipStatus(data);
      } catch (e) {
        console.error('Membership fetch error:', e);
      } finally {
        setLoadingMembership(false);
      }
    };
    if (user) fetchMembership();
    else setLoadingMembership(false);
  }, [user]);

  const isElite = membershipStatus?.isElite || user?.role === 'admin';

  const locked = !isElite && !loadingMembership;

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (locked) return;
    if (!form.artistName && !form.eventName) { toast.error('Enter an artist or an event.'); return; }
    setLoading(true);
    try {
      const { data } = await aiAPI.socialContent({
        ...form,
        platform: activeP,
        roleMode: isCustomerMode ? 'customer' : 'artist',
      });
      setResult(data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not write the posts. Please try again.');
    } finally { setLoading(false); }
  };

  const allPlatforms = result?.allPlatforms || {};
  const activePlatformData = allPlatforms[activeP] || {};

  return (
    <>
      <Navbar />
      <main style={{ minHeight: '100vh' }}>
        <PageHead title="Social posts" text={isCustomerMode ? 'Captions and hashtags to tell guests about your event.' : 'Captions and hashtags to bring in more bookings.'} />
        <div className="container">
          {locked && <EliteNote tool="This tool" />}
          <div className="tool">
            <form className="tool__form" onSubmit={handleGenerate}>
              {[
                ['artistName', 'Artist', 'Name of the artist or band'],
                ['eventName', 'Event', 'Sangeet night, college fest'],
                ['venue', 'Venue', 'Hall or ground, and city'],
              ].map(([key, label, placeholder]) => (
                <div key={key}>
                  <label className="form-label" htmlFor={`social-${key}`}>{label}</label>
                  <input id={`social-${key}`} className="form-input" placeholder={placeholder} value={form[key]} onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))} />
                </div>
              ))}
              <div className="tool__pair">
                <div>
                  <label className="form-label" htmlFor="social-date">Date</label>
                  <input id="social-date" className="form-input" type="date" value={form.eventDate} onChange={(e) => setForm((p) => ({ ...p, eventDate: e.target.value }))} />
                </div>
                <div>
                  <label className="form-label" htmlFor="social-tone">Style</label>
                  <select id="social-tone" className="form-input" value={form.tone} onChange={(e) => setForm((p) => ({ ...p, tone: e.target.value }))}>
                    <option value="exciting">Exciting</option>
                    <option value="professional">Professional</option>
                    <option value="casual">Friendly</option>
                    <option value="luxury">Luxury</option>
                    <option value="cultural">Traditional</option>
                  </select>
                </div>
              </div>
            {locked ? <Link to="/premium" className="btn btn-outline btn-full">See plans to use this</Link> : (
              <button type="submit" className="btn btn-hot btn-full" disabled={loading}>{loading ? 'Writing your posts' : 'Write my posts'}</button>
            )}
          </form>

            <div aria-live="polite">
              {loading ? <ToolLoading jump text="Writing your posts" /> : !result ? (
                <ToolEmpty items={['A caption for Instagram, X, LinkedIn and YouTube', 'Hashtags you can copy in one tap', 'The best time to post, and a plan for the weeks ahead']} />
              ) : (
                <>
                  <h2>Your posts</h2>
                  <div className="home-tabs" role="group" aria-label="App" style={{ margin: '1rem 0 0', flexWrap: 'wrap' }}>
                    {PLATFORMS.map((p) => <button key={p.id} type="button" aria-pressed={activeP === p.id} onClick={() => setActiveP(p.id)}>{p.label}</button>)}
                  </div>
                  {activePlatformData.caption && (
                    <section className="tool__part">
                      <div className="tool__head"><h3>Caption</h3><button type="button" className="btn btn-outline btn-sm" onClick={() => copy(activePlatformData.caption)}><Copy size={16} /> Copy</button></div>
                      <p className="tool__text">{activePlatformData.caption}</p>
                    </section>
                  )}
                  {activePlatformData.hashtags?.length > 0 && (
                    <section className="tool__part">
                      <div className="tool__head"><h3>Hashtags</h3><button type="button" className="btn btn-outline btn-sm" onClick={() => copy(activePlatformData.hashtags.join(' '))}><Copy size={16} /> Copy all</button></div>
                      <p className="tool__tags">{activePlatformData.hashtags.map((tag) => <button key={tag} type="button" onClick={() => copy(tag)}>{tag}</button>)}</p>
                    </section>
                  )}
                  {(activePlatformData.postingTime || activePlatformData.storyIdea || activePlatformData.threadIdea || activePlatformData.thumbnailTip) && (
                    <section className="tool__part">
                      <h3>Tips for {platformName(activeP)}</h3>
                      <ul className="rows rows--time">
                        {[['When to post', activePlatformData.postingTime], ['Story idea', activePlatformData.storyIdea], ['Thread idea', activePlatformData.threadIdea], ['Thumbnail', activePlatformData.thumbnailTip]].filter(([, text]) => text).map(([label, text]) => <li key={label}><strong>{label}</strong><span>{text}</span></li>)}
                      </ul>
                    </section>
                  )}
                  {result.contentCalendar?.length > 0 && (
                    <section className="tool__part">
                      <h3>Plan for the weeks ahead</h3>
                      <ul className="rows rows--time">
                        {result.contentCalendar.map((item) => <li key={item.week}><strong>{item.week}</strong><span>{item.action}{item.platforms?.length > 0 && <small>{item.platforms.map(platformName).join(', ')}</small>}</span></li>)}
                      </ul>
                    </section>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
