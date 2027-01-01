// GoArts AI - Everything people published on GoArts. Open to visitors.
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Share2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Navbar, Footer } from '../components/shared';
import { HeadTabs, PageHead, ToolLoading } from '../components/Tool';
import PostCard, { PostAction, PostBy, PostMedia } from '../components/posts/PostCard';
import { postsAPI } from '../lib/api';

const TABS = [{ id: 'all', label: 'All' }, { id: 'members', label: 'From members' }, { id: 'goarts', label: 'From GoArts' }];

function OnePost({ id }) {
  const [post, setPost] = useState(undefined);
  useEffect(() => {
    let current = true;
    postsAPI.get(id).then((r) => { if (current) setPost(r.data.post); }).catch(() => { if (current) setPost(null); });
    return () => { current = false; };
  }, [id]);
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: post.title, url });
      else { await navigator.clipboard.writeText(url); toast.success('Link copied.'); }
    } catch (err) { if (err.name !== 'AbortError') toast.error('Could not share this page.'); }
  };
  if (post === undefined) return <ToolLoading text="Opening" />;
  if (!post) return <div className="tool-page"><h1>This post is not here any more</h1><p style={{ margin: '1rem 0' }}>Its maker may have taken it down.</p><Link to="/highlights" className="btn btn-primary">See all highlights</Link></div>;
  return (
    <article className="post-one" style={post.hasPicture ? undefined : { gridTemplateColumns: 'minmax(0, 46rem)' }}>
      {post.hasPicture && <PostMedia post={post} big />}
      <div className="post__text">
        <h1>{post.title}</h1>
        {post.text && <p>{post.text}</p>}
        <PostBy post={post} />
        <div className="post__actions" style={{ marginTop: '1.5rem' }}>
          {post.artistId ? <Link to={`/artists/${post.artistId}`} className="btn btn-hot">See this artist</Link> : post.action ? <PostAction post={post} /> : <Link to="/artists" className="btn btn-hot">Find an artist</Link>}
          <button type="button" className="btn btn-outline" onClick={share}><Share2 size={18} /> Share</button>
        </div>
        <p style={{ fontSize: '1rem' }}><Link to="/highlights" className="band__link"><ArrowLeft size={18} /> All highlights</Link></p>
      </div>
    </article>
  );
}

function AllPosts() {
  const [params, setParams] = useSearchParams();
  const artist = params.get('artist') || undefined;
  const tab = TABS.some((t) => t.id === params.get('from')) ? params.get('from') : 'all';
  const [list, setList] = useState(null);
  const [page, setPage] = useState({ page: 1, pages: 1 });
  const [failed, setFailed] = useState(false);
  const load = (n) => postsAPI.list({ from: tab === 'all' ? undefined : tab, artist, page: n })
    .then(({ data }) => { setList((old) => (n === 1 ? data.posts : [...(old || []), ...data.posts.filter((p) => !old.some((o) => o.id === p.id))])); setPage(data); setFailed(false); })
    .catch(() => setFailed(true));
  useEffect(() => { setList(null); load(1); }, [tab, artist]);
  return (
    <>
      <PageHead title="Highlights" text="Posters and reels from events, artists and the GoArts team.">
        {!artist && <HeadTabs tabs={TABS} active={tab} onChange={(from) => setParams(from === 'all' ? {} : { from }, { replace: true })} label="Show" />}
      </PageHead>
      <div className="container tool-page">
        {failed && <p className="tool__note" style={{ marginTop: 0 }}><span>The highlights could not load.</span><button type="button" className="btn btn-outline btn-sm" onClick={() => load(1)}>Try again</button></p>}
        {!list && !failed && <ToolLoading text="Loading" />}
        {list?.length === 0 && <p>Nothing here yet. <Link to="/artists" style={{ color: 'var(--accent)', fontWeight: 600 }}>Meet the artists</Link> while you wait.</p>}
        <ul className="posts">{list?.map((post) => <PostCard key={post.id} post={post} />)}</ul>
        {page.page < page.pages && <p style={{ marginTop: '2rem', textAlign: 'center' }}><button type="button" className="btn btn-outline" onClick={() => load(page.page + 1)}>Show more</button></p>}
      </div>
    </>
  );
}

export default function HighlightsPage() {
  const { id } = useParams();
  return (
    <>
      <Navbar />
      <main style={{ minHeight: '100vh', ...(id ? { paddingTop: 'var(--nav-height)' } : {}) }}>{id ? <div className="container"><OnePost id={id} /></div> : <AllPosts />}</main>
      <Footer />
    </>
  );
}
