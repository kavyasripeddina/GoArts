// GoArts AI - Interactive Booking Actions: Cancellation & Split Payment
import { useState } from 'react';
import { X, CreditCard, AlertTriangle } from 'lucide-react';
import { formatINR, formatDate } from './shared';
import { bookingsAPI } from '../lib/api';
import { payOnline } from '../lib/checkout';
import { CheckoutNotice, canPayOnline, usePaymentConfig } from './CheckoutNotice';
import toast from 'react-hot-toast';

// ── 1. CANCEL BOOKING MODAL ──────────────────────────────────
export function CancelModal({ booking, onClose, onSuccess, userRole = 'customer' }) {
  const [customNote, setCustomNote] = useState('');
  const [loading, setLoading] = useState(false);

  const REASONS = userRole === 'customer' ? [
    'Event Date Changed',
    'Budget Constraints',
    'Venue or Schedule Conflict',
    'Found Alternative Artist',
    'Event Postponed or Cancelled',
    'Other Reason',
  ] : [
    'Schedule Conflict on this Date',
    'Technical / Gear Requirements Cannot Be Met',
    'Travel / Logistics Constraint',
    'Health or Emergency',
    'Other Reason',
  ];
  const [reason, setReason] = useState(REASONS[0]);

  const handleCancel = async () => {
    setLoading(true);
    const finalReason = reason === 'Other Reason' ? (customNote || 'No specific reason provided.') : reason;
    try {
      const { data } = await bookingsAPI.updateStatus(booking.id, {
        status: 'cancelled',
        cancelReason: finalReason,
      });
      toast.success(data.gigReopened ? 'Booking cancelled. The gig is open for pitches again.' : 'Booking cancelled successfully.');
      onSuccess(data.booking || { ...booking, status: 'cancelled', cancelReason: finalReason });
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to cancel booking.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: '460px', animation: 'scaleUp 0.2s ease' }}>
        <div className="modal__header" style={{ borderBottom: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: 'var(--radius-md)', background: 'rgba(var(--error-rgb), 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <AlertTriangle size={20} color="var(--color-error)" />
            </div>
            <div>
              <h3 style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)' }}>Cancel Booking</h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Booking #{booking.id.slice(0, 8)}</p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20} /></button>
        </div>

        <div className="modal__body">
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1rem', lineHeight: 1.5 }}>
            Are you sure you want to cancel the booking for <strong style={{ color: 'var(--text-primary)' }}>{booking.eventType}</strong> on <strong style={{ color: 'var(--text-primary)' }}>{formatDate(booking.eventDate)}</strong>? Both parties will be notified immediately.
            {booking.paidAmount > 0 && (
              <> The {formatINR(booking.paidAmount)} already paid will be reviewed by GoArts for a refund.</>
            )}
            {booking.eventId && userRole === 'artist' && <> The gig will open again so other artists can pitch.</>}
            {booking.eventId && userRole === 'customer' && <> You can open the gig again from My gigs.</>}
          </p>

          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <label className="form-label">Please select a reason</label>
            <select className="form-select" value={reason} onChange={e => setReason(e.target.value)}>
              {REASONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>

          {reason === 'Other Reason' && (
            <div className="form-group">
              <label className="form-label">Additional notes (optional)</label>
              <textarea 
                className="form-textarea" 
                rows={3} 
                placeholder="Tell us what happened..." 
                value={customNote} 
                onChange={e => setCustomNote(e.target.value)} 
              />
            </div>
          )}
        </div>

        <div className="modal__footer" style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={loading}>Keep Booking</button>
          <button className="btn btn-primary" style={{ background: 'var(--error-fill)', borderColor: 'var(--color-error)', color: '#fff' }} onClick={handleCancel} disabled={loading}>
            {loading ? 'Cancelling...' : 'Confirm Cancellation'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 2. SPLIT MILESTONE PAYMENT MODAL (50% before, 50% after) ──
export function MilestonePaymentModal({ booking, milestone = 'advance', onClose, onSuccess }) {
  const config = usePaymentConfig();
  const [loading, setLoading] = useState(false);
  const totalAmount = booking.quotedPrice || booking.budget || 0;
  const advanceAmount = booking.advanceAmount || Math.round(totalAmount * 0.5);
  const balanceAmount = totalAmount - advanceAmount;

  const isAdvance = milestone === 'advance';
  const dueAmount = isAdvance ? advanceAmount : balanceAmount;

  const handlePay = async () => {
    setLoading(true);
    try {
      const result = await payOnline(
        { purpose: 'booking', bookingId: booking.id, milestone },
        `${isAdvance ? '50% advance' : 'Final balance'} for ${booking.eventType || 'booking'}`
      );
      if (result.isShown) { /* the payment window has said so */ }
      else if (result.status === 'paid') toast.success(result.message);
      else if (result.status === 'failed') toast.error(result.message);
      else toast(result.message, { duration: 7000 });
      if (result.booking) onSuccess(result.booking);
      if (!['failed', 'cancelled'].includes(result.status)) onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Payment failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !loading && onClose()}>
      <div className="modal" style={{ maxWidth: '500px', animation: 'scaleUp 0.2s ease' }}>
        <div className="modal__header" style={{ borderBottom: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', background: 'rgba(var(--accent-rgb), 0.07)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CreditCard size={22} color="var(--accent)" />
            </div>
            <div>
              <h3 style={{ fontWeight: 700, fontSize: '1.15rem', color: 'var(--text-primary)' }}>
                {isAdvance ? 'Pay the 50% advance' : 'Pay the remaining 50%'}
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Secure milestone payment</p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20} /></button>
        </div>

        <div className="modal__body">
          {/* Milestone Explanation Card */}
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1rem', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', borderBottom: '1px dashed var(--color-border)', paddingBottom: '0.5rem' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Total Agreed Amount</span>
              <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{formatINR(totalAmount)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
              <span style={{ fontSize: '0.85rem', color: isAdvance ? 'var(--accent)' : 'var(--text-secondary)', fontWeight: isAdvance ? 700 : 500 }}>
                1. Advance, before the show
              </span>
              <span style={{ fontWeight: 700, color: isAdvance ? 'var(--accent)' : 'var(--text-secondary)' }}>
                {formatINR(advanceAmount)} {booking.paymentStatus !== 'unpaid' && <span style={{ color: 'var(--color-success)', fontSize: '0.75rem' }}>✓ Paid</span>}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', color: !isAdvance ? 'var(--accent)' : 'var(--text-secondary)', fontWeight: !isAdvance ? 700 : 500 }}>
                2. Balance, after the show
              </span>
              <span style={{ fontWeight: 700, color: !isAdvance ? 'var(--accent)' : 'var(--text-secondary)' }}>
                {formatINR(balanceAmount)} {booking.paymentStatus === 'fully_paid' && <span style={{ color: 'var(--color-success)', fontSize: '0.75rem' }}>✓ Settled</span>}
              </span>
            </div>
          </div>

          {/* Amount Due Big Banner */}
          <div style={{ textAlign: 'center', padding: '1.25rem', background: 'rgba(var(--accent-rgb), 0.07)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--color-border)', marginBottom: '1.25rem' }}>
            <span style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--text-secondary)', fontWeight: 700 }}>
              {isAdvance ? 'Advance Due Now' : 'Final Settlement Due'}
            </span>
            <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--accent)', marginTop: '0.25rem' }}>
              {formatINR(dueAmount)}
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
              {isAdvance ? `Your date is confirmed once this is paid. The other ${formatINR(balanceAmount)} is due after the show.` : 'This is the last payment for this booking.'}
            </p>
          </div>

          <CheckoutNotice config={config} />
        </div>

        <div className="modal__footer" style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={loading}>Cancel</button>
          <button className="btn btn-primary" onClick={handlePay} disabled={loading || !canPayOnline(config)} style={{ minWidth: '150px' }}>
            {loading ? 'Processing...' : `Pay ${formatINR(dueAmount)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
