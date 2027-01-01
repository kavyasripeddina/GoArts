// GoArts AI - Tells the admin what was left out of the dashboard totals, and why
import { Info } from 'lucide-react';
import { formatINR } from '../lib/utils';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const PAYMENT_MODES = {
  unavailable: 'Online payments are not connected on this server, so no online money can come in yet.',
  test: 'Razorpay is using test keys on this server, so online payments are not real money.',
  simulated: 'This server is in demo payment mode, so online payments are not real money.',
};

export default function DataQualityNote({ excluded, paymentsMode }) {
  if (!excluded) return null;
  const lines = [
    PAYMENT_MODES[paymentsMode],
    excluded.unpaidBookings > 0 &&
      `${count(excluded.unpaidBookings, 'confirmed or completed booking')} worth ${formatINR(excluded.unpaidBookingValue)} with no verified payment.`,
    excluded.unverifiedPayments > 0 &&
      `${count(excluded.unverifiedPayments, 'payment record')} totalling ${formatINR(excluded.unverifiedPaymentAmount)} that did not go through live Razorpay.`,
    excluded.unverifiedPlans > 0 &&
      `${count(excluded.unverifiedPlans, 'plan')} with no confirmed payment, or held by a demo account.`,
    excluded.demoCustomers + excluded.demoArtists > 0 &&
      `${count(excluded.demoCustomers, 'demo customer')} and ${count(excluded.demoArtists, 'demo artist')}.`,
    excluded.demoBookings > 0 && `${count(excluded.demoBookings, 'booking')} made with demo accounts.`,
  ].filter(Boolean);
  if (!lines.length) return null;

  return (
    <div role="note" style={{ background: 'var(--color-card)', border: '1px solid rgba(var(--warning-rgb), 0.45)', borderRadius: 'var(--radius-lg)', padding: '1rem 1.25rem', marginBottom: '1.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
        <Info size={16} color="var(--color-warning)" /> Not counted in the totals
      </div>
      <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.25rem', listStyle: 'disc', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
        {lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </div>
  );
}
