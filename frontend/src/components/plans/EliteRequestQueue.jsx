// GoArts AI - Admin replies to Elite members' service requests
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { planServicesAPI } from '../../lib/api';
import { formatDate } from '../../lib/utils';

function RequestRow({ request, onDone }) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const answer = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await planServicesAPI.answer(request.id, { reply });
      toast.success('Reply sent.');
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not send the reply.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={answer} style={{ borderTop: '1px solid var(--color-border)', padding: '0.85rem 0', fontSize: '0.85rem', color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>
      <strong style={{ color: 'var(--text-primary)' }}>{request.label}: {request.userName}</strong> ({request.userRole}) · {formatDate(request.createdAt)}
      <div>{[request.userEmail, request.userPhone].filter(Boolean).join(' · ')}</div>
      <div style={{ margin: '0.35rem 0 0.6rem', color: 'var(--text-primary)' }}>{request.message}</div>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <input className="form-input" required maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply to the member" aria-label={`Reply to ${request.userName}`} style={{ flex: '1 1 220px', width: 'auto' }} />
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Sending...' : 'Send reply'}</button>
      </div>
    </form>
  );
}

export default function EliteRequestQueue() {
  const [requests, setRequests] = useState([]);
  const load = useCallback(() => {
    planServicesAPI.all()
      .then(({ data }) => setRequests(data.requests.filter((r) => r.status === 'open')))
      .catch(() => toast.error('Failed to load Elite requests.'));
  }, []);
  useEffect(load, [load]);

  if (!requests.length) return null;
  return (
    <section aria-label="Elite requests" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.1rem 1.25rem 0.4rem', marginBottom: '1.5rem' }}>
      <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>Elite requests to answer ({requests.length})</h3>
      {requests.map((r) => <RequestRow key={r.id} request={r} onDone={load} />)}
    </section>
  );
}
