// GoArts AI - What the customer's plan gives them this month
import { Crown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { downloadCsv } from '../../lib/csv';
import { formatDate } from '../../lib/utils';

const usage = (used, limit) => (limit ? `${used || 0} of ${limit} used this month` : 'Unlimited');

export default function CustomerPlanPanel({ plan, bookings }) {
  const navigate = useNavigate();
  if (!plan || plan.isAdmin) return null;

  const exportBookings = () => downloadCsv('goarts-bookings-budget.csv', [
    ['Booking ID', 'Event', 'Date', 'City', 'Artist', 'Status', 'Budget (INR)', 'Quoted (INR)', 'Paid (INR)', 'Balance (INR)'],
    ...bookings.map((b) => [
      b.id, b.eventType, b.eventDate, b.eventLocation?.city || '', b.artist?.displayName || '', b.status,
      b.budget || 0, b.quotedPrice || 0, b.paidAmount || 0, b.balanceAmount || 0,
    ]),
  ]);

  const rows = [
    ['Booking requests', usage(plan.monthlyBookingsUsed, plan.monthlyBookingLimit)],
    ['Open gig posts', usage(plan.monthlyGigsUsed, plan.monthlyGigLimit)],
    ['Priority with artists', plan.isPro ? 'On' : 'Pro and Elite'],
    ['Poster, reel & social tools', plan.isElite ? 'On' : 'Elite'],
  ];

  return (
    <section aria-label="Your plan" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem', marginBottom: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        <div>
          <div style={{ fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Crown size={18} /> {plan.planName} plan
          </div>
          {plan.expiresAt && <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Active until {formatDate(plan.expiresAt)}</div>}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {plan.isElite && <button type="button" className="btn btn-secondary btn-sm" onClick={exportBookings}>Export bookings CSV</button>}
          <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/premium')}>{plan.isElite ? 'Manage plan' : 'See plans'}</button>
        </div>
      </div>
      <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem', margin: 0 }}>
        {rows.map(([label, value]) => (
          <div key={label} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '10px', padding: '0.65rem 0.85rem' }}>
            <dt style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>{label}</dt>
            <dd style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0.15rem 0 0' }}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
