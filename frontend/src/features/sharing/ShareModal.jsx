// GoArts AI - Reusable Enterprise Share & Collaboration Modal
import { useState } from 'react';
import { X, Share2, Link2, Mail, Copy, Check } from 'lucide-react';
import { enterpriseAPI } from '../../lib/api';
import toast from 'react-hot-toast';

export default function ShareModal({ open, resourceType, resourceId, resourceTitle, onClose, onShared }) {
  const [granteeEmail, setGranteeEmail] = useState('');
  const [permission, setPermission] = useState('viewer');
  const [createPublicLink, setCreatePublicLink] = useState(true);
  const [expiresInHours, setExpiresInHours] = useState(168);
  const [submitting, setSubmitting] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!granteeEmail.trim() && !createPublicLink) {
      toast.error('Enter a colleague email or enable Secure Shareable Link.');
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await enterpriseAPI.createShare({
        resourceType,
        resourceId,
        resourceTitle,
        granteeEmail: granteeEmail.trim() || null,
        permission,
        createPublicLink,
        expiresInHours: Number(expiresInHours) || 168,
      });
      const share = data.data?.share;
      if (share?.shareUrl) {
        const fullUrl = `${window.location.origin}${share.shareUrl}`;
        setGeneratedUrl(fullUrl);
      }
      toast.success('Resource shared securely!');
      onShared?.(share);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to share resource.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyUrl = () => {
    navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    toast.success('Link copied to clipboard!');
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 12, 18, 0.6)',
        backdropFilter: 'blur(4px)',
        zIndex: 1300,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '480px',
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: '20px',
          padding: '1.5rem',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Share2 size={18} color="#4285F4" />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Share "{resourceTitle}"
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Mail size={14} /> Invite Specific User (Email, optional)
            </label>
            <input
              className="form-input"
              type="email"
              placeholder="colleague@company.com"
              value={granteeEmail}
              onChange={(e) => setGranteeEmail(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label className="form-label">Access Permission</label>
              <select className="form-select" value={permission} onChange={(e) => setPermission(e.target.value)}>
                <option value="viewer">Viewer (Read & Comment)</option>
                <option value="editor">Editor (Collaborate)</option>
                <option value="admin">Admin (Manage Access)</option>
              </select>
            </div>
            <div>
              <label className="form-label">Link Expiration</label>
              <select className="form-select" value={expiresInHours} onChange={(e) => setExpiresInHours(Number(e.target.value))}>
                <option value={24}>24 Hours</option>
                <option value={168}>7 Days</option>
                <option value={720}>30 Days</option>
              </select>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
            <input
              type="checkbox"
              checked={createPublicLink}
              onChange={(e) => setCreatePublicLink(e.target.checked)}
            />
            <Link2 size={15} color="#4285F4" /> Generate tokenized revocable share link
          </label>

          {generatedUrl && (
            <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '0.75rem' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#10b981', marginBottom: '0.35rem' }}>
                ✓ Secure Share Link Active
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input className="form-input" readOnly value={generatedUrl} style={{ fontSize: '0.78rem', padding: '0.4rem 0.6rem' }} />
                <button type="button" onClick={copyUrl} className="btn btn-primary btn-sm" style={{ flexShrink: 0 }}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.25rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Sharing...' : 'Create Share'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
