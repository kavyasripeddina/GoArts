// GoArts AI - Both sides agree that the show happened: the artist says so, then the customer confirms
import { useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle } from 'lucide-react';
import { bookingsAPI } from '../lib/api';
import { formatDate } from '../lib/utils';

export default function BookingCompletion({ booking, forArtist, onChange }) {
  const [busy, setBusy] = useState(false);
  const isMarked = Boolean(booking.completion?.performedAt);
  const canAct = forArtist ? booking.canMarkPerformed : booking.canConfirmShow;
  const isWaitingForDate = forArtist && booking.status === 'confirmed' && booking.paymentStatus !== 'unpaid'
    && !isMarked && !canAct && booking.dispute?.status !== 'open';
  if (!canAct && !isWaitingForDate) return null;

  const act = async () => {
    setBusy(true);
    try {
      const { data } = await bookingsAPI.completion(booking.id, forArtist ? 'performed' : 'confirm');
      onChange(data.booking);
      toast.success(forArtist ? 'Sent. The customer will now confirm the show.' : 'Thank you. The show is confirmed.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'That did not work. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (isWaitingForDate) {
    return <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>You can mark the show done from {formatDate(booking.eventDate)}.</span>;
  }
  return (
    <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={act}>
      <CheckCircle size={14} /> {busy ? 'Saving...' : forArtist ? 'The show is done' : 'Yes, the show happened'}
    </button>
  );
}
