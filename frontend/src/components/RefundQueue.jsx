// GoArts AI - Admin queue of payments waiting for a refund decision
import { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminAPI } from '../lib/api';
import { formatDate, formatINR } from '../lib/utils';

function RefundRow({ payment, onDone }) {
  const [amount, setAmount] = useState(String(payment.amount));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const online = payment.gateway === 'razorpay';

  const decide = async (action) => {
    setBusy(true);
    try {
      const { data } = await adminAPI.refundPayment(payment.id, { action, amount: Number(amount), note });
      toast.success({ refunded: 'Refund issued.', declined: 'Recorded as not refunded.' }[data.payment.refundStatus]
        || 'Refund started. Razorpay is processing it.');
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Refund failed.');
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ borderTop: '1px solid var(--color-border)', padding: '0.85rem 0', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ flex: '1 1 260px', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
        <strong style={{ color: 'var(--text-primary)', fontSize: '0.9rem' }}>{payment.customerName} paid {formatINR(payment.amount)}</strong>
        <div>{payment.refundReason}</div>
        <div>Ref: {payment.transactionRef} · {formatDate(payment.paidAt || payment.createdAt)}</div>
        {!payment.isVerified && <div style={{ color: 'var(--color-error)', fontWeight: 700 }}>No verified payment behind this record. Check that the money reached you before refunding.</div>}
        {!online && <div>Not a Razorpay payment. Send the money back yourself, then enter the transfer reference.</div>}
        {payment.refundStatus === 'processing' && <div style={{ color: 'var(--color-warning)', fontWeight: 700 }}>Refund in progress. Retry only checks or finishes it.</div>}
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="form-input" type="number" min="1" max={payment.amount} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Refund amount in rupees" style={{ width: '120px' }} />
        <input className="form-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={online ? 'Note or reason' : 'Transfer reference'} aria-label="Refund note" style={{ width: '180px' }} />
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => decide('refund')}>
          {busy ? 'Working...' : online ? 'Refund' : 'Mark refunded'}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => decide('decline')}>No refund</button>
      </div>
    </div>
  );
}

export default function RefundQueue({ onChange }) {
  const [payments, setPayments] = useState([]);
  const load = useCallback(() => {
    adminAPI.pendingRefunds()
      .then(({ data }) => setPayments(data.payments || []))
      .catch(() => toast.error('Failed to load refunds.'));
  }, []);
  useEffect(load, [load]);

  if (!payments.length) return null;
  return (
    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-warning)', borderRadius: 'var(--radius-lg)', padding: '1.1rem 1.25rem 0.4rem', marginBottom: '1.5rem' }}>
      <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <RotateCcw size={17} color="var(--color-warning)" /> Refunds to decide ({payments.length})
      </h3>
      {payments.map((p) => <RefundRow key={p.id} payment={p} onDone={() => { load(); onChange?.(); }} />)}
    </div>
  );
}
