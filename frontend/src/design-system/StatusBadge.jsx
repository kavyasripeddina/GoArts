// GoArts AI - Design System Status Badge
export default function StatusBadge({ status }) {
  const s = String(status || 'unknown').toLowerCase();
  const styles = {
    completed: { bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
    approved: { bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
    active: { bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
    connected: { bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
    healthy: { bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
    delivered: { bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
    in_progress: { bg: 'rgba(66, 133, 244, 0.14)', color: '#4285F4', border: 'rgba(66, 133, 244, 0.3)' },
    quoted: { bg: 'rgba(66, 133, 244, 0.14)', color: '#4285F4', border: 'rgba(66, 133, 244, 0.3)' },
    confirmed: { bg: 'rgba(66, 133, 244, 0.14)', color: '#4285F4', border: 'rgba(66, 133, 244, 0.3)' },
    pending: { bg: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' },
    awaiting_approval: { bg: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' },
    under_review: { bg: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' },
    standby: { bg: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' },
    rejected: { bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' },
    exception: { bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' },
    revoked: { bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' },
    failed: { bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' },
  };
  const st = styles[s] || { bg: 'var(--color-surface)', color: 'var(--text-secondary)', border: 'var(--color-border)' };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0.2rem 0.65rem',
        borderRadius: '999px',
        fontSize: '0.72rem',
        fontWeight: 700,
        letterSpacing: '0.3px',
        textTransform: 'capitalize',
        background: st.bg,
        color: st.color,
        border: `1px solid ${st.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      {s.replace(/_/g, ' ')}
    </span>
  );
}
