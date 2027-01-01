// GoArts AI - Social posts: a caption for each app that can be edited, copied or shared
import { useState } from 'react';
import { Copy, Share2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHead, ToolEmpty, ToolLoading } from '../components/Tool';
import { Navbar, Footer } from '../components/shared';
import { Brief, StudioGate, emptyBrief, errorText } from '../components/studio/Fields';
import { useStudio } from '../components/studio/useStudio';
import { aiAPI } from '../lib/api';
import { copyText } from '../lib/utils';
import '../components/studio/studio.css';

const APPS = [
  { id: 'instagram', label: 'Instagram' }, { id: 'whatsapp', label: 'WhatsApp' }, { id: 'facebook', label: 'Facebook' },
  { id: 'x', label: 'X' }, { id: 'youtube', label: 'YouTube' }, { id: 'linkedin', label: 'LinkedIn' },
];
const appName = (id) => APPS.find((a) => a.id === id)?.label || id;
const HEAD = {
  customer: 'Invite and update your guests, with words that fit each app.',
  artist: 'Bring people to your shows and get more bookings, with words that fit each app.',
  admin: 'Posts for the GoArts pages, for artists and for customers.',
};
const ITEMS = ['A different caption for Instagram, WhatsApp, Facebook, X, YouTube and LinkedIn', 'In 11 languages, and you can edit every word', 'Hashtags, photo ideas and a plan for what to post when'];

function PostWriter({ studio }) {
  const [brief, setBrief] = useState(() => emptyBrief(studio));
  const [result, setResult] = useState(null);
  const [app, setApp] = useState('instagram');
  const [writing, setWriting] = useState(false);

  const write = async () => {
    setWriting(true);
    try {
      const { data } = await aiAPI.socialContent(brief);
      setResult(data);
    } catch (err) {
      toast.error(errorText(err, 'The posts could not be written. Please try again.'));
    } finally {
      setWriting(false);
    }
  };
  const post = result?.posts[app];
  const edit = (patch) => setResult((r) => ({ ...r, posts: { ...r.posts, [app]: { ...r.posts[app], ...patch } } }));
  const whole = post && [post.caption, post.hashtags.join(' ')].filter(Boolean).join('\n\n');

  return (
    <div className="tool">
      <div className="tool__form"><Brief studio={studio} brief={brief} setBrief={setBrief} onWrite={write} writing={writing} button="Write my posts" /></div>
      <div aria-live="polite">
        {writing ? <ToolLoading jump text="Writing your posts" /> : !result ? <ToolEmpty items={ITEMS} /> : (
          <>
            <h2>Your posts</h2>
            {result.notice && <p className="studio__notice">{result.notice}</p>}
            <div className="home-tabs" role="group" aria-label="App" style={{ margin: '1rem 0', flexWrap: 'wrap' }}>
              {APPS.map((a) => <button key={a.id} type="button" aria-pressed={app === a.id} onClick={() => setApp(a.id)}>{a.label}</button>)}
            </div>
            <textarea className="form-input" aria-label={`${appName(app)} caption`} rows={10} value={post.caption} onChange={(e) => edit({ caption: e.target.value })} />
            {app !== 'whatsapp' && <input className="form-input" style={{ marginTop: '0.75rem' }} aria-label="Hashtags" value={post.hashtags.join(' ')} onChange={(e) => edit({ hashtags: e.target.value.split(' ') })} />}
            <p className="studio__hint">{[...whole].length} characters{app === 'x' && [...whole].length > 280 && '. X allows 280, so please make it shorter.'}</p>
            <div className="studio__save" style={{ justifyContent: 'flex-start', marginTop: '1rem' }}>
              <button type="button" className="btn btn-hot" onClick={() => copyText(whole)}><Copy size={18} /> Copy</button>
              {app === 'whatsapp' && <a className="btn btn-outline" href={`https://wa.me/?text=${encodeURIComponent(whole)}`} target="_blank" rel="noreferrer">Open in WhatsApp</a>}
              {app !== 'whatsapp' && navigator.share && <button type="button" className="btn btn-outline" onClick={() => navigator.share({ text: whole }).catch(() => {})}><Share2 size={18} /> Share</button>}
            </div>
            {post.tip && <section className="tool__part"><h3>Photo and time</h3><p className="tool__text">{post.tip}</p></section>}
            {result.plan.length > 0 && (
              <section className="tool__part">
                <h3>What to post when</h3>
                <ul className="rows rows--time">{result.plan.map((p) => <li key={p.when + p.post}><strong>{p.when}</strong><span>{p.post}<small>{appName(p.app)}</small></span></li>)}</ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function AISocialManagerPage() {
  const studio = useStudio();
  return (
    <>
      <Navbar />
      <main style={{ minHeight: '100vh' }}>
        <PageHead title="Social posts" text={HEAD[studio.role || 'customer']} />
        <div className="container"><StudioGate studio={studio} tool="The social post writer" items={ITEMS}><PostWriter studio={studio} /></StudioGate></div>
      </main>
      <Footer />
    </>
  );
}
