// GoArts AI - A person's own posts, or all posts for an admin, who can also write a note and hide any post
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { postsAPI } from '../../lib/api';
import { readImage } from '../../lib/studio/media';
import { toDataUrl } from '../../lib/studio/own';
import { Check, FilePick, RemoveButton, SelectField, TextField, errorText } from '../studio/Fields';
import PostCard from './PostCard';
import { ACTION_CHOICES } from './Publish';

const TEXT = {
  customer: 'Posters and reels you published. They are on the Highlights page for everyone to see.',
  artist: 'Posters and reels you published. They are on your public profile and the Highlights page.',
  admin: 'Your posts appear on the How it works page, where people see them before they sign in. You can hide or delete any post.',
};

function NewNote({ onDone }) {
  const [form, setForm] = useState({ title: '', text: '', action: 'join', agreed: false });
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const publish = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const picture = photo && { picture: toDataUrl(photo.el, { side: 1200, maxBytes: 7e5 }), shape: photo.el.naturalWidth / photo.el.naturalHeight };
      const { data } = await postsAPI.publish({ kind: 'note', ...form, ...picture });
      toast.success('Published on the How it works page');
      onDone(data.post);
    } catch (err) { toast.error(errorText(err, err.message || 'It could not be published.')); }
    setBusy(false);
  };
  return (
    <form className="posts-new" onSubmit={publish}>
      <TextField label="Title" value={form.title} onChange={set('title')} maxLength={90} placeholder="Festival season is open for booking" required />
      <TextField label="What do you want to say?" rows={4} value={form.text} onChange={set('text')} maxLength={1200} required />
      {photo && <img className="post__media" src={photo.el.src} alt="The picture you chose" style={{ maxHeight: '16rem' }} />}
      <div className="publish__row">
        <FilePick label={photo ? 'Change the picture' : 'Add a picture (optional)'} accept="image/*" className="btn btn-outline" onFiles={async ([f]) => { try { setPhoto(await readImage(f)); } catch (err) { toast.error(err.message); } }} />
        {photo && <RemoveButton label="Remove" onClick={() => setPhoto(null)} />}
      </div>
      <SelectField label="Button under it" value={form.action} onChange={set('action')} options={ACTION_CHOICES} />
      <Check label="Anyone can see this, without signing in." checked={form.agreed} onChange={set('agreed')} />
      <div className="publish__row">
        <button type="submit" className="btn btn-hot" disabled={busy || !form.agreed || !form.title.trim() || !form.text.trim()}>{busy ? <><Loader2 size={18} className="spin" /> Publishing</> : 'Publish'}</button>
        <button type="button" className="btn btn-ghost" onClick={() => onDone(null)}>Cancel</button>
      </div>
    </form>
  );
}

export default function ManagePosts({ role }) {
  const admin = role === 'admin';
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState('all');
  const [writing, setWriting] = useState(false);
  const [sure, setSure] = useState('');
  const load = () => (admin ? postsAPI.all() : postsAPI.mine()).then((r) => { setData(r.data); setFailed(false); }).catch(() => setFailed(true));
  useEffect(() => { load(); }, [admin]);

  const swap = (post) => setData((d) => ({ ...d, posts: d.posts.map((p) => (p.id === post.id ? post : p)) }));
  const hide = async (post) => {
    try { swap((await postsAPI.setHidden(post.id, !post.hidden)).data.post); toast.success(post.hidden ? 'People can see it again' : 'Hidden. Only its maker and admins can see it.'); } catch (err) { toast.error(errorText(err, 'This did not work. Please try again.')); }
  };
  const remove = async (post) => {
    if (sure !== post.id) { setSure(post.id); return; }
    try { await postsAPI.remove(post.id); setData((d) => ({ ...d, posts: d.posts.filter((p) => p.id !== post.id) })); toast.success('Deleted'); } catch (err) { toast.error(errorText(err, 'This did not work. Please try again.')); }
    setSure('');
  };
  const posts = (data?.posts || []).filter((p) => filter === 'all' || (filter === 'hidden' ? p.hidden : (p.role === 'admin') === (filter === 'goarts')));

  return (
    <div>
      <div className="band__head" style={{ marginBottom: '1.25rem' }}>
        <div>
          {!admin && <h2>My posts</h2>}
          <p>{TEXT[role]}</p>
        </div>
      </div>
      <div className="publish__row" style={{ marginBottom: '1.5rem' }}>
        {admin && !writing && <button type="button" className="btn btn-hot" onClick={() => setWriting(true)}><Plus size={18} /> Write a post</button>}
        <Link to="/ai-photos" className={`btn ${admin ? 'btn-outline' : 'btn-hot'}`}>Make one from event photos</Link>
        <Link to="/ai-poster" className="btn btn-outline">Poster maker</Link>
        <Link to="/ai-reel" className="btn btn-outline">Reel maker</Link>
      </div>
      {writing && <NewNote onDone={(post) => { setWriting(false); if (post) setData((d) => ({ ...d, posts: [post, ...(d?.posts || [])] })); }} />}
      {failed && <p className="tool__note"><span>Your posts could not load.</span><button type="button" className="btn btn-outline btn-sm" onClick={load}>Try again</button></p>}
      {admin && data?.posts.length > 0 && (
        <div style={{ marginBottom: '1.25rem' }}>
          <div className="studio__choice" role="group" aria-label="Show">{[['all', 'All'], ['goarts', 'From GoArts'], ['members', 'From members'], ['hidden', 'Hidden']].map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}</div>
          <p className="studio__hint">All posts together use {data.usedMb} of {data.maxMb} MB.</p>
        </div>
      )}
      {data?.limits && data.posts.length > 0 && <p className="studio__hint" style={{ marginBottom: '1rem' }}>{data.posts.length} of {data.limits.posts} posts used. {data.limits.reels} of them can be reels.</p>}
      {data && !posts.length && <p>{data.posts.length ? 'No posts here.' : 'Nothing published yet. Make a poster or a reel, then press "Publish on GoArts" under it.'}</p>}
      <ul className="posts">
        {posts.map((post) => (
          <PostCard key={`${post.id}-${post.isPublic}`} post={post} showBy={admin}>
            {post.hidden && <p style={{ flexBasis: '100%' }}>{admin ? 'Hidden from everyone else.' : 'Hidden by GoArts. Only you and GoArts can see it.'}</p>}
            {!post.hidden && !post.isPublic && <p style={{ flexBasis: '100%' }}>Not shown now, because the account or profile is not live.</p>}
            {admin && <button type="button" className="btn btn-outline btn-sm" onClick={() => hide(post)}>{post.hidden ? <><Eye size={16} /> Show again</> : <><EyeOff size={16} /> Hide</>}</button>}
            <button type="button" className="btn btn-ghost btn-sm" onBlur={() => setSure('')} onClick={() => remove(post)}><Trash2 size={16} /> {sure === post.id ? 'Delete for good?' : 'Delete'}</button>
          </PostCard>
        ))}
      </ul>
    </div>
  );
}
