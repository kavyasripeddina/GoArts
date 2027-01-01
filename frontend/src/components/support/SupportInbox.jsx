// GoArts AI - Admin inbox: answer questions, hear both sides of a complaint, and settle held bookings
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { supportAPI } from '../../lib/api';
import { formatDate, formatINR } from '../../lib/utils';
import { useAuth } from '../../context/useAuth';
import { ChatModal } from '../ChatModal';
import { Spinner } from '../shared';
import Conversation from './Conversation';
import { Pill } from './SupportPanel';
import { useTickets } from './useTickets';
import './support.css';

const FILTERS = [
  { id: 'waiting', label: 'To do', match: (t) => t.needsAdmin, empty: 'Nothing is waiting for you.' },
  { id: 'complaints', label: 'Complaints', match: (t) => t.kind === 'complaint', empty: 'No complaints yet.' },
  { id: 'questions', label: 'Questions', match: (t) => t.kind === 'question', empty: 'No questions yet.' },
  { id: 'closed', label: 'Closed', match: (t) => t.status === 'closed', empty: 'Nothing has been closed yet.' },
];

const CHOICES = [
  { id: 'performed', label: 'The show took place', text: 'The booking is completed and the customer owes any remaining balance.' },
  { id: 'not_performed', label: 'The show did not take place', text: 'The booking is cancelled. Any real payment goes to your refund list, where you choose the amount.' },
  { id: 'continue', label: 'Carry on with the booking', text: 'The hold is lifted and nothing else changes.' },
];

const statusOf = (t) =>
  t.status === 'closed' ? ['Closed', ''] : t.isOnHold ? ['Needs a decision', 'bad'] : t.status === 'open' ? ['Needs a reply', 'wait'] : ['You replied', 'ok'];

function Contact({ title, person }) {
  return (
    <div>
      <dt>{title}</dt>
      <dd>
        {person.name}
        {person.email && <a href={`mailto:${person.email}`}>{person.email}</a>}
        {person.phone && <a href={`tel:${person.phone}`}>{person.phone}</a>}
      </dd>
    </div>
  );
}

function Decision({ ticket, onDone }) {
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await supportAPI.decide(ticket.id, { outcome, note });
      toast.success('Decision saved. Both sides have been told.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'The decision was not saved. Please try again.');
    } finally {
      setBusy(false);
      onDone();
    }
  };
  return (
    <form className="sup-decide" onSubmit={save}>
      <h3>Your decision</h3>
      <div className="sup-choices" role="radiogroup" aria-label="Your decision">
        {CHOICES.map((c) => (
          <label key={c.id} className={outcome === c.id ? 'is-on' : ''}>
            <input type="radio" name="outcome" required checked={outcome === c.id} onChange={() => setOutcome(c.id)} />
            <span><strong>{c.label}</strong><small>{c.text}</small></span>
          </label>
        ))}
      </div>
      <label className="form-group">
        <span className="form-label">Reason, sent to both the customer and the artist</span>
        <textarea className="form-textarea" rows={2} required minLength={10} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-hot" disabled={busy || !outcome}>{busy ? 'Saving...' : 'Save decision'}</button>
    </form>
  );
}

function Case({ ticket, onBack, onOpen, onChange }) {
  const { user } = useAuth();
  const [showChat, setShowChat] = useState(false);
  const { booking, person, otherSide } = ticket;
  const [label, kind] = statusOf(ticket);
  const other = ticket.side === 'customer' ? 'Artist' : 'Customer';
  const close = async () => {
    try {
      await supportAPI.close(ticket.id);
    } catch (err) {
      toast.error(err.response?.data?.error || 'This could not be closed. Please try again.');
    }
    onChange();
  };
  return (
    <>
      <div className="sup-head">
        <button type="button" className="sup-back" onClick={onBack} aria-label="Back to all requests"><ArrowLeft size={20} /></button>
        <div>
          <h2>{ticket.topicLabel}</h2>
          <p>From {person.name}{person.role && `, ${person.role}`}{ticket.isPriority && ', Elite member'}</p>
        </div>
        <Pill kind={kind}>{label}</Pill>
      </div>
      <dl className="sup-facts">
        <Contact title={ticket.side ? `${ticket.side === 'customer' ? 'Customer' : 'Artist'} who wrote` : 'Contact'} person={person} />
        {otherSide && <Contact title={other} person={otherSide} />}
        {booking && (
          <>
            <div><dt>Booking</dt><dd>{booking.eventType}, {formatDate(booking.eventDate)}<span>{booking.city && `${booking.city}, `}{booking.status}</span></dd></div>
            <div><dt>{booking.isDemoPaid ? 'Paid (demo, no real money)' : 'Paid'}</dt><dd>{formatINR(booking.paidAmount)} of {formatINR(booking.total)}</dd></div>
          </>
        )}
      </dl>
      {ticket.otherTickets.map((t) => (
        <div key={t.id} className="sup-side">
          <strong>{t.name} ({t.side}) wrote: {t.topicLabel}</strong>
          <p>{t.text}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpen(t.id)}>Open and reply</button>
        </div>
      ))}
      {ticket.isOnHold && ticket.status !== 'closed' && !ticket.otherTickets.length && <p className="sup-note">The {other.toLowerCase()} has been asked for their side and has not written yet.</p>}
      {booking?.chatEnabled && (
        <button type="button" className="btn btn-secondary btn-sm" style={{ justifySelf: 'start' }} onClick={() => setShowChat(true)}>Read their chat ({booking.messageCount})</button>
      )}
      <Conversation ticket={ticket} mine="admin" placeholder={`Reply to ${person.name}`} onChange={onChange} />
      {ticket.isOnHold && ticket.status !== 'closed'
        ? <Decision ticket={ticket} onDone={onChange} />
        : ticket.status !== 'closed' && <button type="button" className="btn btn-secondary btn-sm" style={{ justifySelf: 'start' }} onClick={close}>Close request</button>}
      {showChat && <ChatModal booking={booking} currentUser={user} onClose={() => setShowChat(false)} />}
    </>
  );
}

export default function SupportInbox({ onWaitingChange }) {
  const { data, failed, load } = useTickets(supportAPI.all);
  const [params, setParams] = useSearchParams();
  const [filterId, setFilterId] = useState('waiting');
  const go = (ticket) => setParams(ticket ? { tab: 'support', ticket } : { tab: 'support' });
  useEffect(() => { if (data) onWaitingChange?.(data.waiting); }, [data?.waiting]);

  if (!data) {
    return failed
      ? <div className="sup-empty"><p>The requests could not be loaded.</p><button type="button" className="btn btn-secondary" onClick={load}>Try again</button></div>
      : <Spinner center size={40} />;
  }
  const filter = FILTERS.find((f) => f.id === filterId);
  const shown = data.tickets.filter(filter.match);
  const ticket = data.tickets.find((t) => t.id === params.get('ticket'));
  return (
    <div>
      <div className={`sup-filters${ticket ? ' sup-filters--detail' : ''}`} role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={f.id === filterId} onClick={() => { setFilterId(f.id); go(); }}>
            {f.label} ({data.tickets.filter(f.match).length})
          </button>
        ))}
      </div>
      <div className={`sup${ticket ? ' sup--detail' : ''}`}>
        {shown.length ? (
          <ul className="sup-list">
            {shown.map((t) => {
              const [label, kind] = statusOf(t);
              return (
                <li key={t.id}>
                  <button type="button" aria-current={t.id === ticket?.id ? 'true' : undefined} onClick={() => go(t.id)}>
                    <strong>{t.isResponse && "Other side of a complaint: "}{t.topicLabel}</strong>
                    <span>{t.person.name}{t.person.role && `, ${t.person.role}`}, {formatDate(t.lastMessageAt)}</span>
                    <span className="sup-list__foot"><Pill kind={kind}>{label}</Pill>{t.isPriority && <span className="sup-new">Elite</span>}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <div className="sup-empty sup-list"><p>{filter.empty}</p></div>}
        <section className="sup-detail" aria-label="Request">
          {ticket
            ? <Case key={ticket.id} ticket={ticket} onBack={() => go()} onOpen={go} onChange={load} />
            : <p className="sup-pick">Choose a request to read it.</p>}
        </section>
      </div>
    </div>
  );
}
