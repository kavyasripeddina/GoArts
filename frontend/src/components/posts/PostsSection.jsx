// GoArts AI - Published posts on a public page. Shows nothing at all when there are none.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { postsAPI } from '../../lib/api';
import PostCard from './PostCard';

export default function PostsSection({ id, title, text, from, artist, limit = 6, showBy = true, band = false }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let current = true;
    postsAPI.list({ from, artist, limit }).then((r) => { if (current) setData(r.data); }).catch(() => {});
    return () => { current = false; };
  }, [from, artist, limit]);
  if (!data?.posts.length) return null;
  const inside = (
    <>
      <div className={band ? 'band__head' : 'pro-main__head'}>
        <div><h2 id={id}>{title}</h2>{text && <p>{text}</p>}</div>
        {(band || data.total > limit) && <Link className="band__link" to={`/highlights${artist ? `?artist=${artist}` : ''}`}>See all <ArrowRight size={18} /></Link>}
      </div>
      <ul className="posts" style={band ? undefined : { marginTop: '1rem' }}>{data.posts.map((post) => <PostCard key={post.id} post={post} showBy={showBy} />)}</ul>
    </>
  );
  return <section className={band ? 'band' : undefined} aria-labelledby={id}>{band ? <div className="container">{inside}</div> : inside}</section>;
}
