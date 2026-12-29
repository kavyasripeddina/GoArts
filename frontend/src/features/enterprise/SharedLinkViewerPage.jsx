// GoArts AI - Public / Tokenized Shared Resource Viewer
import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ShieldAlert, Share2, MessageSquare, ArrowLeft } from 'lucide-react';
import { enterpriseAPI } from '../../lib/api';
import { Logo } from '../../components/shared';
import StatusBadge from '../../design-system/StatusBadge';

export default function SharedLinkViewerPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    enterpriseAPI
      .resolveShareLink(token)
      .then(({ data: res }) => setData(res.data))
      .catch((err) => setError(err.response?.data?.error || 'This share link is invalid, expired, or revoked.'))
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-midnight)', color: 'var(--text-primary)', padding: '2rem 1rem' }}>
      <div style={{ maxWidth: '820px', margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <Logo size="md" />
          <Link to="/" className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <ArrowLeft size={14} /> GoArts Home
          </Link>
        </div>

        {loading ? (
          <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-muted)' }}>Validating secure share token...</div>
        ) : error ? (
          <div style={{ background: 'var(--color-card)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '18px', padding: '3rem', textAlign: 'center' }}>
            <ShieldAlert size={42} color="#ef4444" style={{ marginBottom: '0.75rem' }} />
            <h2 style={{ margin: '0 0 0.5rem', fontWeight: 800 }}>Access Unavailable</h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>{error}</p>
          </div>
        ) : (
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '18px', padding: '1.75rem', boxShadow: 'var(--shadow-md)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Share2 size={20} color="#4285F4" />
                <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>{data.share.resourceTitle}</h1>
              </div>
              <StatusBadge status={data.share.permission} />
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
              Shared by <strong>{data.share.sharedByName}</strong> • Type: <span style={{ textTransform: 'uppercase' }}>{data.share.resourceType}</span>
              {data.share.expiresAt ? ` • Expires ${new Date(data.share.expiresAt).toLocaleString()}` : ''}
            </p>

            <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '1.15rem', marginBottom: '1.5rem' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Shared Snapshot Payload</div>
              <pre style={{ margin: 0, fontSize: '0.8rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'var(--text-primary)' }}>
                {JSON.stringify(data.resource || { note: 'Resource metadata active' }, null, 2)}
              </pre>
            </div>

            {data.comments?.length > 0 && (
              <div>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.75rem' }}>
                  <MessageSquare size={16} color="#4285F4" /> Collaboration Comments ({data.comments.length})
                </h3>
                <div style={{ display: 'grid', gap: '0.55rem' }}>
                  {data.comments.map((c) => (
                    <div key={c.id} style={{ padding: '0.65rem 0.9rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#4285F4' }}>{c.authorName}</div>
                      <div style={{ fontSize: '0.84rem', marginTop: '0.15rem' }}>{c.body}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
