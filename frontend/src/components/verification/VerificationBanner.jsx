// Tells a customer or artist, on every dashboard tab, what stands between them and a booking
import StatusPill from './StatusPill';
import './verification.css';

const TEXT = {
  customer: {
    unverified: ['Verify your ID to start booking', 'Send a photo of your ID. Once an admin approves it, you can book artists, post gigs and use the AI tools.', 'Verify ID'],
    under_review: ['Your ID is being reviewed', 'You can book artists, post gigs and use the AI tools as soon as an admin approves it.', null],
  },
  artist: {
    unverified: ['Verify your ID to get booked', 'Once an admin has checked your ID, customers can book you, and you can pitch for gigs and use the AI tools.', 'Verify ID'],
    under_review: ['Your ID is being reviewed', 'Customers can book you as soon as an admin approves it.', null],
  },
};

export default function VerificationBanner({ role, status, notes, onAction }) {
  if (['verified', 'celebrity_verified'].includes(status)) return null;
  const fix = ['needs_info', 'rejected'].includes(status);
  const [title, body, action] = fix
    ? [status === 'rejected' ? 'Your ID was not approved' : 'An admin needs something more', notes || 'Please check your details and send your ID again.', 'Fix and send again']
    : TEXT[role][status] || TEXT[role].unverified;
  return (
    <section className={`vf-banner ${fix ? 'vf-banner--bad' : ''}`} role="status">
      <div>
        <div className="vf-banner__title">{title} <StatusPill status={status} /></div>
        <p>{body}</p>
      </div>
      {action && <button type="button" className="btn btn-primary btn-sm" onClick={onAction}>{action}</button>}
    </section>
  );
}
