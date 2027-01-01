// One gig on the board, in "My gigs" or in "My pitches"
import { Calendar, MapPin, ShieldCheck, User, Users } from 'lucide-react';
import { formatDate, formatINR } from '../../lib/utils';
import { PITCH_STATES, gigState } from './gigUtils';

export default function GigCard({ gig, user, isFocused, onPitches, onPitch, onWithdraw, onStatus, onDelete, onSignIn, onBooking }) {
  const isAdmin = ['admin', 'super_admin'].includes(user?.role);
  const isOwner = user?.id === gig.customerId;
  const isArtist = user?.role === 'artist';
  const mayManage = isAdmin || isOwner;
  const isHeld = gig.adminHold && !isAdmin;
  const isOpen = gig.status === 'open' && !gig.isPast;
  const [stateLabel, stateTone] = gigState(gig);
  const pitch = gig.myProposal;
  const [pitchLabel, pitchTone] = pitch ? PITCH_STATES[pitch.status] : [];

  return (
    <article id={`gig-${gig.id}`} className={`gig-card${isFocused ? ' gig-card--focus' : ''}`}>
      <div className="gig-row">
        <div className="gig-actions">
          <span className="badge badge-muted">{gig.category}</span>
          {(mayManage || !isOpen) && <span className={`badge ${stateTone}`}>{stateLabel}</span>}
        </div>
        <span className="gig-price">{formatINR(gig.budget)}</span>
      </div>
      <h3>{gig.title}</h3>
      <div className="gig-facts">
        <span><Calendar size={15} /> {formatDate(gig.eventDate)}, {gig.duration} hours</span>
        <span><MapPin size={15} /> {gig.city}, {gig.venue}</span>
        <span><Users size={15} /> About {gig.audienceSize} guests</span>
      </div>
      {gig.description && <p className="gig-desc">{gig.description}</p>}
      {!isOwner && (
        <div className="gig-by">
          <User size={14} /> Posted by {gig.customer?.name || 'a customer'}
          {gig.customer?.aadhaarVerified && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}><ShieldCheck size={14} /> ID verified</span>}
        </div>
      )}

      <div className="gig-row gig-foot">
        {pitch
          ? <span>Your quote: <strong>{formatINR(pitch.quoteAmount)}</strong></span>
          : <span>{gig.proposalCount} {gig.proposalCount === 1 ? 'pitch' : 'pitches'}</span>}
        <div className="gig-actions" style={{ alignItems: 'center' }}>
          {mayManage && (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onPitches(gig)}>View pitches</button>
              {!isHeld && !gig.isPast && (gig.status !== 'booked' || gig.canReopen) && (
                gig.status === 'open'
                  ? <button type="button" className="btn btn-secondary btn-sm" onClick={() => onStatus(gig, 'paused')}>Pause</button>
                  : <button type="button" className="btn btn-secondary btn-sm" onClick={() => onStatus(gig, 'open')}>Open again</button>
              )}
              <button type="button" className="btn btn-secondary btn-sm gig-danger" onClick={() => onDelete(gig)}>Delete</button>
            </>
          )}
          {isArtist && pitch && (
            <>
              <span className={`badge ${pitchTone}`}>{pitchLabel}</span>
              {pitch.status === 'pending' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => onWithdraw(gig)}>Withdraw</button>}
              {pitch.status === 'accepted' && <button type="button" className="btn btn-primary btn-sm" onClick={() => onBooking(gig)}>Open booking</button>}
            </>
          )}
          {isArtist && !pitch && isOpen && <button type="button" className="btn btn-primary btn-sm" onClick={() => onPitch(gig)}>Send a pitch</button>}
          {!user && <button type="button" className="btn btn-primary btn-sm" onClick={() => onSignIn(gig)}>Sign in to pitch</button>}
        </div>
      </div>
    </article>
  );
}
