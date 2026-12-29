// GoArts AI - Enterprise Share & Collaboration Center (Shared With Me / Shared By Me / Comments)
import { useEffect, useState, useCallback } from 'react';
import { Share2, ShieldOff, MessageSquare, Send } from 'lucide-react';
import EnterpriseShell from '../../design-system/EnterpriseShell';
import StatusBadge from '../../design-system/StatusBadge';
import SlideOverDrawer from '../../design-system/SlideOverDrawer';
import { enterpriseAPI } from '../../lib/api';
import toast from 'react-hot-toast';

export default function SharesCenterPage() {
  const [tab, setTab] = useState('with-me');
  const [withMe, setWithMe] = useState([]);
  const [byMe, setByMe] = useState([]);
  const [loading, setLoading] = useState(true);

  const [commentTarget, setCommentTarget] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');

  const loadShares = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, bRes] = await Promise.all([enterpriseAPI.sharedWithMe(), enterpriseAPI.sharedByMe()]);
      setWithMe(wRes.data.data?.shares || []);
      setByMe(bRes.data.data?.shares || []);
    } catch {
      toast.error('Failed to load shares.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShares();
  }, [loadShares]);

  const handleRevoke = async (id) => {
    try {
      await enterpriseAPI.revokeShare(id);
      toast.success('Share access revoked.');
      loadShares();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Revocation failed.');
    }
  };

  const openComments = async (share) => {
    setCommentTarget(share);
    try {
      const { data } = await enterpriseAPI.getComments(share.resourceType, share.resourceId);
      setComments(data.data?.comments || []);
    } catch {}
  };

  const submitComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !commentTarget) return;
    try {
      await enterpriseAPI.addComment(commentTarget.resourceType, commentTarget.resourceId, { body: commentText });
      setCommentText('');
      openComments(commentTarget);
    } catch {
      toast.error('Failed to post comment.');
    }
  };

  const rows = tab === 'with-me' ? withMe : byMe;

  return (
    <EnterpriseShell
      title="Share & Collaboration Center"
      subtitle="Manage Viewer/Editor/Admin ACLs, link expiration, revocation & threaded collaboration comments"
    >
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
        {[
          { id: 'with-me', label: `Shared With Me (${withMe.length})` },
          { id: 'by-me', label: `Shared By Me (${byMe.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`btn btn-sm ${tab === t.id ? 'btn-primary' : 'btn-secondary'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading collaboration records...</div>
      ) : rows.length === 0 ? (
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Share2 size={32} style={{ opacity: 0.4, marginBottom: '0.5rem' }} />
          <div>No items in "{tab === 'with-me' ? 'Shared With Me' : 'Shared By Me'}". Share any document, workflow, or AI blueprint!</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '0.85rem' }}>
          {rows.map((s) => (
            <div
              key={s.id}
              style={{
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                borderRadius: '14px',
                padding: '1rem 1.25rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.85rem',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 800, fontSize: '0.95rem' }}>{s.resourceTitle}</span>
                  <span className="tag" style={{ textTransform: 'uppercase' }}>{s.resourceType}</span>
                  <StatusBadge status={s.revokedAt ? 'revoked' : s.permission} />
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {tab === 'with-me' ? `Shared by ${s.sharedByName}` : `Recipient: ${s.granteeEmail || (s.isLink ? 'Secure Link' : 'Team')}`}
                  {s.expiresAt ? ` • Expires ${new Date(s.expiresAt).toLocaleDateString()}` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openComments(s)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <MessageSquare size={14} /> Comments
                </button>
                {tab === 'by-me' && !s.revokedAt && (
                  <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => handleRevoke(s.id)}>
                    <ShieldOff size={14} /> Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <SlideOverDrawer
        open={Boolean(commentTarget)}
        title={`Collaboration Thread: ${commentTarget?.resourceTitle || ''}`}
        subtitle={`Resource Type: ${commentTarget?.resourceType || ''}`}
        onClose={() => setCommentTarget(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', height: '100%' }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.6rem', overflowY: 'auto' }}>
            {comments.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem', textAlign: 'center', padding: '2rem 0' }}>No comments yet. Start the discussion!</div>
            ) : (
              comments.map((c) => (
                <div key={c.id} style={{ padding: '0.7rem 0.9rem', borderRadius: '12px', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', marginBottom: '0.25rem' }}>
                    <strong style={{ color: '#4285F4' }}>{c.authorName} ({c.authorRole})</strong>
                    <span style={{ color: 'var(--text-muted)' }}>{new Date(c.createdAt).toLocaleString()}</span>
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>{c.body}</div>
                </div>
              ))
            )}
          </div>
          <form onSubmit={submitComment} style={{ display: 'flex', gap: '0.5rem', borderTop: '1px solid var(--color-border)', paddingTop: '0.75rem' }}>
            <input className="form-input" placeholder="Write a comment..." value={commentText} onChange={(e) => setCommentText(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm">
              <Send size={14} />
            </button>
          </form>
        </div>
      </SlideOverDrawer>
    </EnterpriseShell>
  );
}
