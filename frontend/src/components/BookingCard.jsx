// GoArts AI - One booking in a list: who, when, what happens next, the main action, and the rest under More
import { useState } from 'react';
import { ChevronDown, MessageSquare, ShieldCheck } from 'lucide-react';
import ArtistPhoto from './ArtistPhoto';
import BookingSteps from './BookingSteps';
import { BookingPayments } from './PaymentReceipt';
import ReportProblem from './support/ReportProblem';
import { StatusBadge } from './shared';
import { formatDate } from '../lib/utils';

/** `side` is who is looking ('customer' or 'artist'); `other` is the person on the other side. */
export function ChatButton({ booking, side, onChat, onAcceptChat }) {
  const isOver = ['cancelled', 'declined'].includes(booking.status);
  if (!booking.chatEnabled && isOver) return null;
  const asked = !booking.chatEnabled && booking.chatRequestedBy;
  const unread = booking.unreadMessages?.[side] || 0;
  const label = booking.chatEnabled ? 'Open chat' : !asked ? 'Ask to chat' : asked === side ? 'Chat requested' : 'Accept chat';
  const accept = asked && asked !== side && onAcceptChat;
  return (
    <button type="button" className="btn btn-outline" onClick={() => (accept ? onAcceptChat(booking) : onChat())}>
      <MessageSquare size={16} /> {label}{unread > 0 && <span className="chat__count">{unread}</span>}
    </button>
  );
}

export default function BookingCard({ booking, side, person, tag, facts, notes = [], main, actions, cancelLabel, onCancel, children }) {
  const [more, setMore] = useState(false);
  const isOver = ['cancelled', 'declined'].includes(booking.status);
  const isOnHold = booking.dispute?.status === 'open';
  const wantsChat = !booking.chatEnabled && !isOver && booking.chatRequestedBy && booking.chatRequestedBy !== side;
  const [name, ...rest] = person.name.split(' - ');
  const place = [formatDate(booking.eventDate), booking.eventType, booking.eventLocation?.city].filter(Boolean).join(', ');

  return (
    <article className="bk">
      <header className="bk__head">
        <span className="bk__photo"><ArtistPhoto src={person.image} name={person.name} /></span>
        <div>
          <h3>{name}{person.verified && <ShieldCheck size={17} aria-label="ID verified" />}</h3>
          <p>{[rest.join(' - '), tag].filter(Boolean).join(', ') || place}</p>
          {(rest.length > 0 || tag) && <p>{place}</p>}
        </div>
        <StatusBadge status={booking.status} />
      </header>

      <p className="bk__facts">{facts.filter(Boolean).map((fact) => <span key={fact}>{fact}</span>)}</p>
      {notes.filter(([, text]) => text).map(([label, text]) => <p key={label} className="bk__note"><b>{label}:</b> {text}</p>)}
      <BookingSteps booking={booking} forArtist={side === 'artist'} />
      <BookingPayments booking={booking} forArtist={side === 'artist'} />
      {wantsChat && <p className="bk__note"><b>{name}</b> wants to chat with you.</p>}

      <div className="bk__actions">
        {main}
        {actions}
        {isOnHold ? <ReportProblem booking={booking} /> : (
          <button type="button" className="btn btn-ghost" aria-expanded={more} onClick={() => setMore(!more)}>More <ChevronDown size={16} /></button>
        )}
      </div>
      {more && !isOnHold && (
        <div className="bk__more">
          <ReportProblem booking={booking} />
          {onCancel && <button type="button" className="btn btn-sm btn-secondary bk__cancel" onClick={onCancel}>{cancelLabel}</button>}
        </div>
      )}
      {children}
    </article>
  );
}
