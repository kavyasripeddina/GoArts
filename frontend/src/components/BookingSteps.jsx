// GoArts AI - Where a booking is, and what happens next, for the customer or the artist
import { formatINR } from '../lib/utils';

const STEPS = ['Request', 'Quote', '50% advance', 'Show', '50% balance'];

function currentStep({ status, paymentStatus }) {
  if (paymentStatus === 'fully_paid') return status === 'completed' ? STEPS.length : 3;
  if (status === 'requested') return 1;
  if (!paymentStatus || paymentStatus === 'unpaid') return 2;
  return status === 'completed' ? 4 : 3;
}

function nextText(booking, step, forArtist) {
  if (booking.dispute?.status === 'open') return 'A problem was reported. Payments and completion are paused while GoArts looks at it.';
  if (step === 3 && booking.completion?.performedAt) {
    if (booking.completion.escalatedAt) return 'The show was not confirmed in time, so GoArts is checking and will decide.';
    return forArtist
      ? 'You said the show is done. Waiting for the customer to confirm it.'
      : 'The artist says the show is done. Confirm it, or report a problem if it did not happen as agreed.';
  }
  const total = booking.quotedPrice || booking.budget || 0;
  const advance = formatINR(booking.advanceAmount || Math.round(total / 2));
  const balance = formatINR(booking.balanceAmount ?? total);
  return (forArtist ? [
    '',
    'Send your quote or decline the request.',
    `The customer pays ${advance} to confirm the date. You will get a notification.`,
    'The advance is paid and the date is confirmed. After the show, tell the customer it is done.',
    `The customer confirmed the show and now pays the remaining ${balance}.`,
    'Everything is paid.',
  ] : [
    '',
    'The artist will send a quote. You pay nothing until then.',
    `Pay ${advance} to confirm the date.`,
    booking.paymentStatus === 'fully_paid'
      ? 'Your date is confirmed and everything is paid.'
      : `Your date is confirmed. After the show you confirm it happened, then pay the remaining ${balance}.`,
    `The show is confirmed. Pay the remaining ${balance}.`,
    'Everything is paid. Thank you.',
  ])[step];
}

export default function BookingSteps({ booking, forArtist = false }) {
  if (['cancelled', 'declined'].includes(booking.status)) return null;
  const step = currentStep(booking);
  return (
    <div style={{ marginTop: '0.75rem' }}>
      <ol aria-label="Booking steps" style={{ listStyle: 'none', display: 'grid', gridTemplateColumns: `repeat(${STEPS.length}, 1fr)`, gap: '0.3rem', margin: 0, padding: 0, maxWidth: '460px' }}>
        {STEPS.map((label, i) => (
          <li
            key={label}
            aria-current={i === step ? 'step' : undefined}
            style={{
              borderTop: `3px solid ${i < step ? 'var(--color-success)' : i === step ? 'var(--accent)' : 'var(--color-border)'}`,
              paddingTop: '0.3rem', fontSize: '0.72rem', lineHeight: 1.25, fontWeight: i === step ? 700 : 500,
              color: i <= step ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            {label}
          </li>
        ))}
      </ol>
      <p style={{ margin: '0.5rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
        {booking.isDemoPaid && <strong style={{ color: 'var(--color-warning)' }}>Demo payment, no real money. </strong>}
        <strong style={{ color: 'var(--text-primary)' }}>{step === STEPS.length ? 'Done:' : 'Next:'}</strong> {nextText(booking, step, forArtist)}
      </p>
    </div>
  );
}
