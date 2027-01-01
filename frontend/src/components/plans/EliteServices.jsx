// GoArts AI - Elite members ask the GoArts team for concierge, partnership or support help
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { planServicesAPI } from '../../lib/api';
import { formatDate } from '../../lib/utils';

export default function EliteServices({ isElite }) {
  const [options, setOptions] = useState([]);
  const [requests, setRequests] = useState([]);
  const [type, setType] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    planServicesAPI.mine()
      .then(({ data }) => {
        setOptions(data.options);
        setRequests(data.requests);
        setType((t) => t || data.options[0]?.id || '');
      })
      .catch(() => {});
  }, []);

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const { data } = await planServicesAPI.send({ type, message });
      setRequests((r) => [data.request, ...r]);
      setMessage('');
      toast.success('Sent. The GoArts team will reply here.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not send your request.');
    } finally {
      setSending(false);
    }
  };

  if (!isElite && !requests.length) return null;
  return (
    <section aria-label="Elite services" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem', marginBottom: '2rem' }}>
      <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: '0 0 0.75rem', color: 'var(--text-primary)' }}>Ask the GoArts team</h3>
      {isElite && (
        <form onSubmit={send} style={{ display: 'grid', gap: '0.75rem' }}>
          <select className="form-input" aria-label="What do you need help with?" value={type} onChange={(e) => setType(e.target.value)}>
            {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          <textarea className="form-input" aria-label="Your request" rows={3} minLength={10} maxLength={1000} required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Tell us what you need, with dates and city if it is for an event." />
          <button type="submit" className="btn btn-primary btn-sm" disabled={sending} style={{ justifySelf: 'start' }}>{sending ? 'Sending...' : 'Send request'}</button>
        </form>
      )}
      {requests.map((r) => (
        <div key={r.id} style={{ borderTop: '1px solid var(--color-border)', marginTop: '0.9rem', paddingTop: '0.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>
          <strong style={{ color: 'var(--text-primary)' }}>{r.label}</strong> · {formatDate(r.createdAt)} · {r.status === 'answered' ? 'Answered' : 'Waiting for a reply'}
          <div>{r.message}</div>
          {r.reply && <div style={{ marginTop: '0.35rem', color: 'var(--text-primary)' }}><strong>GoArts:</strong> {r.reply}</div>}
        </div>
      ))}
    </section>
  );
}
