// GoArts AI - Proof of payment. The customer, the artist and admins open the same receipt.
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Printer, Receipt, X } from 'lucide-react';
import { paymentsAPI } from '../lib/api';
import { formatDate, formatDateTime, formatINR } from '../lib/utils';

const KINDS = {
  real: ['Payment received', 'var(--color-success)', 'Confirmed by Razorpay, the payment provider.'],
  demo: ['Demo payment', 'var(--color-warning)', 'This is a practice receipt. No real money was paid.'],
  test: ['Test payment', 'var(--color-warning)', 'Made with Razorpay test keys. No real money was paid.'],
  unverified: ['Not verified', 'var(--color-warning)', 'Recorded before online payments were connected. GoArts cannot confirm that this money arrived.'],
};
const REFUNDS = {
  due: 'Refund being reviewed', processing: 'Refund on its way', refunded: 'Refunded', declined: 'Refund was declined',
};

function ReceiptWindow({ paymentId, onClose }) {
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const box = useRef(null);
  useEffect(() => {
    paymentsAPI.receipt(paymentId)
      .then(({ data }) => setReceipt(data.receipt))
      .catch((err) => setError(err.response?.data?.error || 'The receipt could not be loaded. Please try again.'));
    box.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [paymentId, onClose]);

  const [label, color, note] = KINDS[receipt?.kind] || [];
  const b = receipt?.booking;
  const rows = receipt && [
    ['Receipt number', receipt.number],
    ['Paid on', formatDateTime(receipt.paidAt)],
    ['Paid by', receipt.paidBy],
    ['For', receipt.title],
    ...(b ? [
      ['Artist', b.artist],
      ['Event', [b.eventType, formatDate(b.eventDate), b.city].filter(Boolean).join(', ')],
      ['Booking', `#${b.id.slice(0, 8)}`],
    ] : []),
    ['Method', receipt.method],
    ['Payment reference', receipt.reference],
    ...(receipt.refund ? [['Refund', `${REFUNDS[receipt.refund.status] || receipt.refund.status}${receipt.refund.amount ? `, ${formatINR(receipt.refund.amount)}` : ''}`]] : []),
  ];

  return (
    <div className="receipt" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} className="receipt__sheet" role="dialog" aria-modal="true" aria-label="Payment receipt">
        {!receipt ? <p style={{ margin: 0 }}>{error || 'Loading receipt...'}</p> : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'baseline' }}>
              <strong style={{ fontSize: '1.15rem' }}>GoArts receipt</strong>
              <strong style={{ color, fontSize: '0.85rem' }}>{label}</strong>
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 700, margin: '0.75rem 0 0.25rem' }}>{formatINR(receipt.amount)}</div>
            <p style={{ margin: '0 0 1rem', fontSize: '0.82rem', color }}>{note}</p>
            <dl className="receipt__rows">
              {rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
            </dl>
            {b && (
              <dl className="receipt__rows">
                <div><dt>Agreed price</dt><dd>{formatINR(b.total)}</dd></div>
                <div><dt>Paid up to this receipt</dt><dd>{formatINR(b.paidSoFar)}</dd></div>
                <div><dt>Left to pay after it</dt><dd>{formatINR(b.remaining)}</dd></div>
                {b.artistEarnings != null && <div><dt>Artist earnings after {formatINR(b.commission)} commission</dt><dd>{formatINR(b.artistEarnings)}</dd></div>}
              </dl>
            )}
          </>
        )}
        <div className="receipt__actions">
          {receipt && <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button>}
          <button type="button" className="btn btn-secondary" onClick={onClose}><X size={16} /> Close</button>
        </div>
      </div>
    </div>
  );
}

export function showReceipt(paymentId) {
  const host = document.body.appendChild(document.createElement('div'));
  host.className = 'receipt-host';
  const root = createRoot(host);
  root.render(<ReceiptWindow paymentId={paymentId} onClose={() => { root.unmount(); host.remove(); }} />);
}

const NOTES = { demo: 'demo, no real money', test: 'test, no real money', unverified: 'not verified' };
const TITLES = { advance: '50% advance', balance: 'Remaining 50%' };

/** One line per payment, each with its receipt. */
export function PaymentList({ payments, titleOf = (p) => TITLES[p.milestone] || 'Payment' }) {
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.4rem' }}>
      {payments.map((p) => (
        <li key={p.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.25rem 0.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          <span>
            <strong style={{ color: 'var(--text-primary)' }}>{titleOf(p)}: {formatINR(p.amount)}</strong> paid {formatDate(p.paidAt || p.createdAt)}
            {NOTES[p.kind] ? ` (${NOTES[p.kind]})` : ''}
          </span>
          <button type="button" className="receipt-link" onClick={() => showReceipt(p.id)}><Receipt size={14} /> Receipt</button>
        </li>
      ))}
    </ul>
  );
}

/** What has been paid on a booking, for both sides. */
export function BookingPayments({ booking, forArtist }) {
  const paid = (booking.payments || []).filter((p) => p.status === 'success')
    .sort((a, b) => new Date(a.paidAt || a.createdAt) - new Date(b.paidAt || b.createdAt));
  if (!paid.length) {
    return forArtist && booking.status === 'quoted'
      ? <p style={{ margin: '0.6rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>The customer has not paid anything yet.</p>
      : null;
  }
  return (
    <div style={{ marginTop: '0.75rem' }}>
      <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.3rem' }}>{forArtist ? 'Paid by the customer' : 'Your payments'}</div>
      <PaymentList payments={paid} />
    </div>
  );
}
