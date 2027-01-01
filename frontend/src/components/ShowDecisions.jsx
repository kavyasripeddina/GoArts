// GoArts AI - Shows the customer never confirmed. An admin checks with both sides and decides.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { bookingsAPI } from '../lib/api';
import { formatDate, formatINR } from '../lib/utils';

export const needsDecision = (b) => b.status === 'confirmed' && Boolean(b.completion?.escalatedAt) && b.dispute?.status !== 'open';

export default function ShowDecisions({ bookings, onDecided }) {
  const [busy, setBusy] = useState('');
  const waiting = bookings.filter(needsDecision);
  if (!waiting.length) return null;

  const decide = async (b, happened) => {
    const question = happened
      ? `Confirm that ${b.artistName}'s show for ${b.customerName} happened? The remaining balance falls due.`
      : `Cancel ${b.customerName}'s booking because the show did not happen?${b.isDemoPaid ? '' : ' The advance goes to your refund list.'}`;
    if (!window.confirm(question)) return;
    setBusy(b.id);
    try {
      await bookingsAPI.updateStatus(b.id, happened ? { status: 'completed' } : { status: 'cancelled', cancelReason: 'GoArts found that the show did not take place.' });
      toast.success(happened ? 'Show confirmed.' : 'Booking cancelled.');
      onDecided();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not save your decision.');
    } finally {
      setBusy('');
    }
  };

  return (
    <section aria-label="Shows waiting for your decision" style={{ background: 'var(--color-card)', border: '1px solid var(--color-warning)', borderRadius: 'var(--radius-lg)', padding: '1.1rem 1.25rem', marginBottom: '1.5rem' }}>
      <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Did these shows happen?</h3>
      <p style={{ margin: '0.3rem 0 0.9rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>The artist says yes, but the customer has not answered. Check with both before you decide.</p>
      {waiting.map((b) => (
        <div key={b.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem 1rem', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', padding: '0.75rem 0' }}>
          <div style={{ fontSize: '0.88rem', flex: '1 1 220px' }}>
            <strong>{b.artistName}</strong> for <strong>{b.customerName}</strong><br />
            <span style={{ color: 'var(--text-secondary)' }}>{b.eventType}, {formatDate(b.eventDate)}, {formatINR(b.contractValue)}</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy === b.id} onClick={() => decide(b, true)}>It happened</button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy === b.id} onClick={() => decide(b, false)}>It did not happen</button>
          </div>
        </div>
      ))}
    </section>
  );
}
