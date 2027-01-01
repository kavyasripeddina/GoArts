// GoArts AI - One published poster, reel or note
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { postsAPI } from '../../lib/api';
import { formatDate } from '../../lib/utils';
import './posts.css';

const ACTIONS = { join: ['Create an account', '/register'], artists: ['Find an artist', '/artists'], gigs: ['See open gigs', '/events'], plans: ['See plans', '/premium'] };

/** A hidden post is not on a public address, so its maker and the admin get the file with their sign-in. */
export function PostMedia({ post, big = false }) {
  const [own, setOwn] = useState({});
  const closed = post.isPublic === false;
  useEffect(() => {
    if (!closed) return undefined;
    let current = true;
    const urls = [];
    ['picture', post.videoType && 'video'].filter((w) => w && (w === 'video' || post.hasPicture)).forEach((which) => {
      postsAPI.file(post.id, which).then(({ data }) => {
        if (!current) return;
        const url = URL.createObjectURL(data);
        urls.push(url);
        setOwn((old) => ({ ...old, [which]: url }));
      }).catch(() => {});
    });
    return () => { current = false; urls.forEach((u) => URL.revokeObjectURL(u)); setOwn({}); };
  }, [post.id, closed, post.hasPicture, post.videoType]);
  const url = (which) => (closed ? own[which] : postsAPI.fileUrl(post.id, which));
  const shape = { aspectRatio: post.shape, '--shape': post.shape };
  if (post.kind === 'reel') return <video key={`${url('video')}`} className="post__media" style={shape} src={url('video')} poster={url('picture')} controls playsInline preload="none" aria-label={`Reel: ${post.title}`} />;
  if (!post.hasPicture) return null;
  return <img className="post__media" style={shape} src={url('picture')} alt={`${post.kind === 'poster' ? 'Poster: ' : ''}${post.title}`} loading={big ? undefined : 'lazy'} />;
}

export function PostAction({ post, className = 'btn btn-hot' }) {
  const action = ACTIONS[post.action];
  return action ? <Link to={action[1]} className={className}>{action[0]}</Link> : null;
}
export const PostBy = ({ post }) => <small>{post.artistId ? <Link to={`/artists/${post.artistId}`}>{post.by}</Link> : post.by}, {formatDate(post.createdAt)}</small>;

/** `children` are the buttons of whoever may manage it. */
export default function PostCard({ post, showBy = true, children }) {
  const plain = post.kind === 'note' && !post.hasPicture;
  return (
    <li className={`post${plain ? ' post__note' : ''}`}>
      <PostMedia post={post} />
      <div className="post__text">
        <h3>{post.isPublic === false ? post.title : <Link to={`/highlights/${post.id}`}>{post.title}</Link>}</h3>
        {post.text && <p>{post.text}</p>}
        {showBy && <PostBy post={post} />}
        {post.action && <div className="post__actions"><PostAction post={post} className="btn btn-primary btn-sm" /></div>}
        {children && <div className="post__actions">{children}</div>}
      </div>
    </li>
  );
}
