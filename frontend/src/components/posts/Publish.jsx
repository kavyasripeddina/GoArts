// GoArts AI - Puts a finished poster or reel on GoArts, after the person clearly says so
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/useAuth';
import { postsAPI } from '../../lib/api';
import { Check, SelectField, TextField, errorText } from '../studio/Fields';
import './posts.css';

const WHERE = {
  customer: 'It appears on the Highlights page, with your name.',
  artist: 'It appears on your public artist profile and on the Highlights page.',
  admin: 'It appears on the How it works page and on the Highlights page, for people who have not signed in too.',
};
export const ACTION_CHOICES = [{ id: '', label: 'No button' }, { id: 'join', label: 'Create an account' }, { id: 'artists', label: 'Find an artist' }, { id: 'gigs', label: 'See open gigs' }, { id: 'plans', label: 'See plans' }];

/** `make()` gives { kind, picture, video, shape } when the person presses Publish. */
export default function Publish({ title: first = '', make, hidden }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [action, setAction] = useState('join');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const role = ['admin', 'super_admin'].includes(user?.role) ? 'admin' : user?.role === 'artist' ? 'artist' : 'customer';
  const needsId = role !== 'admin' && !user?.aadhaarVerified;

  const publish = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { playsEverywhere, ...made } = await make();
      const { data } = await postsAPI.publish({ ...made, title, text, action: role === 'admin' ? action : '', agreed });
      setDone(data.post);
      setOpen(false);
      setAgreed(false);
      toast.success('Published on GoArts');
      if (playsEverywhere === false) toast('Some phones may not play this video. Publishing from Chrome on Windows, Mac or Android, or from Safari, makes one that plays everywhere.', { duration: 12000 });
    } catch (err) {
      if (err.name !== 'AbortError') toast.error(errorText(err, err.message || 'It could not be published. Please try again.'), { duration: 8000 });
    } finally {
      setBusy(false);
    }
  };

  if (hidden) return null;
  if (done && !open) {
    return (
      <div className="publish" role="status">
        <p>Published. Anyone can see it now.</p>
        <div className="publish__row">
          <Link to={`/highlights/${done.id}`} className="btn btn-primary btn-sm">See it</Link>
          <Link to={`${{ admin: '/admin', artist: '/artist/dashboard', customer: '/dashboard' }[role]}?tab=posts`} className="btn btn-outline btn-sm">My posts</Link>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDone(null)}>Close</button>
        </div>
      </div>
    );
  }
  if (!open) return <button type="button" className="btn btn-primary" onClick={() => { setTitle(first.replace(/\s+/g, ' ').trim().slice(0, 90)); setOpen(true); }}><Globe size={18} /> Publish on GoArts</button>;
  if (needsId) {
    return (
      <div className="publish">
        <p>Your ID needs to be approved before you can publish, so that a real person stands behind every post.</p>
        <div className="publish__row">
          <Link to={role === 'artist' ? '/artist/dashboard?tab=settings' : '/dashboard?tab=profile'} className="btn btn-primary btn-sm">Verify ID</Link>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Not now</button>
        </div>
      </div>
    );
  }
  return (
    <form className="publish" onSubmit={publish}>
      <div><h3>Publish on GoArts</h3><p className="studio__hint">{WHERE[role]} You can take it down at any time.</p></div>
      <TextField label="Title" value={title} onChange={setTitle} maxLength={90} required />
      <TextField label="A few words (optional)" rows={2} value={text} onChange={setText} maxLength={1200} />
      {role === 'admin' && <SelectField label="Button under it" value={action} onChange={setAction} options={ACTION_CHOICES} />}
      <Check label="Anyone can see this, without signing in. The people in the photos are fine with that." checked={agreed} onChange={setAgreed} />
      <div className="publish__row">
        <button type="submit" className="btn btn-primary" disabled={busy || !agreed || !title.trim()}>{busy ? <><Loader2 size={18} className="spin" /> Publishing</> : 'Publish'}</button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
