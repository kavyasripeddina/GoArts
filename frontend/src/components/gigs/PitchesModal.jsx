// The gig's owner (or an admin) compares pitches and picks one
import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { MapPin, ShieldCheck } from 'lucide-react';
import { eventsAPI } from '../../lib/api';
import { avatarUrl, formatINR } from '../../lib/utils';
import { GigModal } from './GigModal';
import { PITCH_STATES } from './gigUtils';

export default function PitchesModal({ event, isAdmin, onClose, onChanged, onAccepted }) {
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const canDecide = ['open', 'paused'].includes(event.status) && !event.isPast && (isAdmin || !event.adminHold);

  const accept = async (pitch) => {
    setBusy(true);
    try {
      const { data } = await eventsAPI.acceptProposal(event.id, pitch.id);
      toast.success('Pitch accepted. The booking is ready and chat is open.');
      onAccepted(data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'The pitch could not be accepted. Please try again.');
      setBusy(false);
      onChanged();
    }
  };

  const decline = async (pitch) => {
    setBusy(true);
    try {
      await eventsAPI.declineProposal(event.id, pitch.id);
      toast.success('Pitch declined.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'The pitch could not be declined. Please try again.');
    }
    setBusy(false);
    onChanged();
  };

  return (
    <GigModal title={`Pitches (${event.proposals.length})`} subtitle={`${event.title}, budget ${formatINR(event.budget)}`} onClose={onClose} maxWidth="620px">
      <div className="gig-form">
        {event.proposals.length === 0 && (
          <p style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)' }}>No pitches yet. You will be notified when an artist sends one.</p>
        )}
        {event.proposals.map((p) => {
          const [label, tone] = PITCH_STATES[p.status] || PITCH_STATES.pending;
          const name = p.artist?.displayName || 'Artist no longer on GoArts';
          return (
            <div key={p.id} className="pitch">
              <div className="gig-row">
                <div className="pitch__who">
                  <img src={p.artist?.image || avatarUrl(name)} alt="" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = avatarUrl(name); }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      {p.artist ? <Link to={`/artists/${p.artist.id}`} target="_blank" style={{ color: 'var(--text-primary)' }}>{name}</Link> : name}
                      {p.artist?.aadhaarVerified && <ShieldCheck size={15} color="var(--color-success)" aria-label="ID verified" />}
                    </div>
                    <div className="gig-hint">
                      {p.artist?.category}{p.artist && (p.artist.reviewCount > 0 ? `, rated ${Number(p.artist.rating).toFixed(1)} from ${p.artist.reviewCount} reviews` : ', no reviews yet')}
                    </div>
                  </div>
                </div>
                <span className="gig-price">{formatINR(p.quoteAmount)}</span>
              </div>
              <div className="gig-note">{p.pitchMessage}</div>
              {p.artistLocation && <div className="gig-by" style={{ margin: 0 }}><MapPin size={14} /> {p.artistLocation}</div>}
              {confirming === p.id ? (
                <div className="gig-row">
                  <span className="gig-hint" style={{ flex: '1 1 200px' }}>
                    This books {name} for {formatINR(p.quoteAmount)} and closes the gig to others. The 50% advance confirms the date.
                  </span>
                  <div className="gig-actions">
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirming(null)}>Back</button>
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => accept(p)}>{busy ? 'Booking...' : 'Yes, book'}</button>
                  </div>
                </div>
              ) : (
                <div className="gig-row">
                  <span className={`badge ${tone}`}>{label}</span>
                  {canDecide && p.artist && p.status === 'pending' && (
                    <div className="gig-actions">
                      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => decline(p)}>Decline</button>
                      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => setConfirming(p.id)}>Accept</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </GigModal>
  );
}
