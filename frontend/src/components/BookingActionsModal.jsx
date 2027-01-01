// GoArts AI - Interactive Booking Actions: Cancellation, Split Payment, Mutual Chat & Aadhaar KYC
import { useState, useEffect, useRef } from 'react';
import { 
  X, ShieldCheck, CheckCircle2, MessageSquare, CreditCard, AlertTriangle, 
  Send, Clock, Lock, Sparkles, DollarSign, UserCheck, Check
} from 'lucide-react';
import { formatINR, formatDate, Spinner } from './shared';
import { bookingsAPI, authAPI } from '../lib/api';
import { payOnline } from '../lib/checkout';
import { CheckoutNotice, canPayOnline, usePaymentConfig } from './CheckoutNotice';
import toast from 'react-hot-toast';

// ── 1. CANCEL BOOKING MODAL ──────────────────────────────────
export function CancelModal({ booking, onClose, onSuccess, userRole = 'customer' }) {
  const [reason, setReason] = useState('Event Date Changed');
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

  const handleCancel = async () => {
    setLoading(true);
    const finalReason = reason === 'Other Reason' ? (customNote || 'No specific reason provided.') : reason;
    try {
      const { data } = await bookingsAPI.updateStatus(booking.id, {
        status: 'cancelled',
        cancelReason: finalReason,
      });
      toast.success('Booking cancelled successfully.');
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
      if (result.status === 'paid') toast.success(result.message);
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

// ── 4. GOVERNMENT ID / AADHAAR KYC VERIFICATION MODAL ─────────
export function AadhaarVerificationModal({ user, onClose, onSuccess }) {
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [legalName, setLegalName] = useState(user?.name || '');
  const [idType, setIdType] = useState('Aadhaar (UIDAI)');
  const [loading, setLoading] = useState(false);

  const handleVerify = async (e) => {
    e?.preventDefault();
    if (!aadhaarNumber.trim() || !legalName.trim()) {
      return toast.error('Please enter your full legal name and ID number.');
    }

    setLoading(true);
    try {
      const { data } = await authAPI.verifyAadhaar({
        aadhaarNumber: aadhaarNumber.trim(),
        legalName: legalName.trim(),
        idType,
        submitForAdminReview: true,
      });
      toast.success(
        data.message || 'Government ID submitted for Admin approval! Once verified by GoArts Admin, your verified shield badge will be activated.'
      );
      onSuccess(data.user);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: '480px', animation: 'scaleUp 0.2s ease' }}>
        <div className="modal__header" style={{ borderBottom: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShieldCheck size={22} color="#10b981" />
            </div>
            <div>
              <h3 style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--text-primary)' }}>Government ID Verification</h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>UIDAI Aadhaar / National ID Authentication</p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20} /></button>
        </div>

        <form onSubmit={handleVerify}>
          <div className="modal__body">
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: 1.5 }}>
              Verify your legal identity so both customers and artists can confirm you are a verified, authentic person. A green verified shield badge will appear on your profile.
            </p>

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">ID Document Type</label>
              <select className="form-select" value={idType} onChange={e => setIdType(e.target.value)}>
                <option value="Aadhaar (UIDAI)">Aadhaar Card (12 Digits - UIDAI)</option>
                <option value="Passport">Indian Passport</option>
                <option value="Voter ID">Election Commission Voter ID</option>
                <option value="PAN Card">Income Tax PAN Card</option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">Full Legal Name (as per Govt ID)</label>
              <input 
                className="form-input" 
                placeholder="e.g. Kavya Krishnan" 
                value={legalName} 
                onChange={e => setLegalName(e.target.value)} 
                required 
              />
            </div>

            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label">
                {idType === 'Aadhaar (UIDAI)' ? '12-Digit Aadhaar Number' : 'National ID Number'}
              </label>
              <input 
                className="form-input" 
                placeholder={idType === 'Aadhaar (UIDAI)' ? '1234 5678 9012' : 'ID Document Number'} 
                value={aadhaarNumber} 
                onChange={e => {
                  let val = e.target.value;
                  if (idType === 'Aadhaar (UIDAI)') {
                    val = val.replace(/\D/g, '').slice(0, 12);
                    val = val.replace(/(\d{4})(?=\d)/g, '$1 ');
                  }
                  setAadhaarNumber(val);
                }} 
                required 
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem', display: 'block', lineHeight: 1.4 }}>
                Strict Government UIDAI Rule: Each Aadhaar can be linked to <strong>at most one customer account</strong> and <strong>at most one artist account</strong>. For your privacy, only the last 4 digits are stored and displayed.
              </span>
            </div>

            <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '12px', padding: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <CheckCircle2 size={20} color="#10b981" />
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Government verification builds 100% legal trust for bookings, escrow payments, and contracts on GoArts.
              </span>
            </div>
          </div>

          <div className="modal__footer" style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading} style={{ background: 'linear-gradient(135deg, #10b981, #059669)', borderColor: '#10b981' }}>
              {loading ? 'Authenticating...' : 'Verify Government ID'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
