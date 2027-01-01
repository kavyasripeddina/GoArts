// An artist sends a quote for a gig
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { aiAPI, eventsAPI } from '../../lib/api';
import { formatDate, formatINR } from '../../lib/utils';
import { GigModal } from './GigModal';
import { parseAmount } from './gigUtils';

export default function PitchModal({ event, onClose, onSuccess }) {
  const [quote, setQuote] = useState(String(event.budget || ''));
  const [message, setMessage] = useState('');
  const [travel, setTravel] = useState('');
  const [rate, setRate] = useState(null);
  const [saving, setSaving] = useState(false);
  const amount = parseAmount(quote);

  useEffect(() => {
    aiAPI.myMembership().then(({ data }) => setRate(data.commissionRate ?? null)).catch(() => {});
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!amount) return toast.error('Please enter your quote as a number, such as 45000.');
    setSaving(true);
    try {
      await eventsAPI.submitProposal(event.id, { quoteAmount: amount, pitchMessage: message.trim(), artistLocation: travel.trim() });
      onSuccess();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Your pitch could not be sent. Please try again.');
      setSaving(false);
    }
  };

  return (
    <GigModal
      title="Pitch for this gig"
      subtitle={event.title}
      onClose={onClose}
      onSubmit={submit}
      maxWidth="500px"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Sending...' : 'Send pitch'}</button>
        </>
      }
    >
      <div className="gig-form">
        <div className="gig-note">
          Budget {formatINR(event.budget)} on {formatDate(event.eventDate)}<br />{event.city}, {event.venue}
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="pitch-quote">Your quote (₹) *</label>
          <input id="pitch-quote" className="form-input" inputMode="numeric" value={quote} onChange={(e) => setQuote(e.target.value)} />
          {amount && rate !== null && (
            <span className="gig-hint">
              You receive {formatINR(amount - Math.round(amount * rate))} after the {Math.round(rate * 100)}% GoArts commission on your plan.
            </span>
          )}
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="pitch-message">Message to the customer</label>
          <textarea id="pitch-message" className="form-textarea" rows={3} maxLength={2000} placeholder="Why you are right for this event" value={message} onChange={(e) => setMessage(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="pitch-travel">Travel</label>
          <input id="pitch-travel" className="form-input" maxLength={200} placeholder="e.g. Coming from Pune, travel included" value={travel} onChange={(e) => setTravel(e.target.value)} />
        </div>
      </div>
    </GigModal>
  );
}
