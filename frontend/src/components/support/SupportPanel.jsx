// GoArts AI - Help and complaints for customers and artists
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { supportAPI } from '../../lib/api';
import { formatDate } from '../../lib/utils';
import { Spinner } from '../shared';
import Conversation, { MAX_TEXT } from './Conversation';
import { useTickets } from './useTickets';
import './support.css';

const STATUS = {
  open: ['Waiting for GoArts', 'wait'],
  answered: ['GoArts replied', 'ok'],
  closed: ['Closed', ''],
};
const DECISIONS = {
  performed: 'GoArts decided that the performance took place.',
  not_performed: 'GoArts decided that the performance did not take place.',
};

export function Pill({ kind, children }) {
  return <span className={`sup-pill${kind ? ` sup-pill--${kind}` : ''}`}>{children}</span>;
}

function NewRequest({ data, bookingId, onSent, onBack }) {
  const [about, setAbout] = useState(bookingId || '');
  const [topic, setTopic] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const booking = data.bookings.find((b) => b.id === about);
  const topics = data.topics[booking ? booking.side : 'general'];

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data: res } = await supportAPI.send({ bookingId: booking?.id, topic, message });
      toast.success(res.isNew === false ? 'You already reported this booking. Please add to that complaint.' : 'Sent to GoArts. The reply will appear here.');
      onSent(res.ticket);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Your request was not sent. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="sup-form" onSubmit={send}>
      <div className="sup-head">
        <button type="button" className="sup-back" onClick={onBack} aria-label="Back to your requests"><ArrowLeft size={20} /></button>
        <h2>{booking?.isOnHold ? 'Tell us your side' : 'Write to GoArts'}</h2>
      </div>
      <label className="form-group">
        <span className="form-label">Is this about a booking?</span>
        <select className="form-select" value={about} onChange={(e) => { setAbout(e.target.value); setTopic(''); }}>
          <option value="">No, something else</option>
          {data.bookings.map((b) => <option key={b.id} value={b.id}>{b.otherName}, {b.eventType}, {formatDate(b.eventDate)}</option>)}
        </select>
      </label>
      <label className="form-group">
        <span className="form-label">What is it about?</span>
        <select className="form-select" required value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="" disabled>Choose one</option>
          {Object.entries(topics).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="form-group">
        <span className="form-label">What happened?</span>
        <textarea className="form-textarea" rows={5} required minLength={10} maxLength={MAX_TEXT} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Tell us what happened, when, and what you would like us to do." />
      </label>
      {booking && (
        <p className="sup-note">
          {booking.isOnHold
            ? `This booking is on hold. Only GoArts sees what you write, not ${booking.otherName}.`
            : booking.willHold
              ? `The booking goes on hold while we look into it: it cannot be completed, cancelled or paid. We tell ${booking.otherName} that a problem was reported, but only GoArts sees what you write.`
              : `Only GoArts sees what you write, not ${booking.otherName}.`}
        </p>
      )}
      <button type="submit" className="btn btn-hot" disabled={busy}>{busy ? 'Sending...' : 'Send to GoArts'}</button>
    </form>
  );
}

function Ticket({ ticket, onBack, onChange }) {
  const [busy, setBusy] = useState(false);
  const close = async () => {
    if (ticket.isHolding && !window.confirm('Withdraw this complaint? The booking will continue as before.')) return;
    setBusy(true);
    try {
      const { data } = await supportAPI.close(ticket.id);
      onChange(data.ticket);
      toast.success(ticket.isHolding ? 'Complaint withdrawn. The booking continues.' : 'Request closed.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'This could not be closed. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const [label, kind] = STATUS[ticket.status];
  return (
    <>
      <div className="sup-head">
        <button type="button" className="sup-back" onClick={onBack} aria-label="Back to your requests"><ArrowLeft size={20} /></button>
        <div>
          <h2>{ticket.topicLabel}</h2>
          {ticket.booking && <p>{ticket.side === 'customer' ? ticket.booking.artistName : ticket.booking.customerName}, {ticket.booking.eventType}, {formatDate(ticket.booking.eventDate)}</p>}
        </div>
        <Pill kind={kind}>{label}</Pill>
      </div>
      {DECISIONS[ticket.outcome] && <p className="sup-note"><strong>{DECISIONS[ticket.outcome]}</strong></p>}
      {ticket.isOnHold && ticket.status !== 'closed' && (
        <p className="sup-note"><strong>This booking is on hold.</strong> It cannot be completed, cancelled or paid until GoArts decides.</p>
      )}
      <Conversation
        ticket={ticket} mine="user" onChange={onChange}
        placeholder={ticket.status === 'closed' ? 'Write to open this request again' : 'Write a message to GoArts'}
      />
      {ticket.status !== 'closed' && (
        <button type="button" className="btn btn-secondary btn-sm" style={{ justifySelf: 'start' }} disabled={busy} onClick={close}>
          {ticket.isHolding ? 'Withdraw my complaint' : 'This is solved'}
        </button>
      )}
    </>
  );
}

export default function SupportPanel() {
  const { data, failed, load } = useTickets(supportAPI.mine);
  const [params, setParams] = useSearchParams();
  const reportId = params.get('report');
  const go = (extra = {}, options) => setParams({ tab: 'support', ...extra }, options);

  // "Report a problem" on a booking that already has a running complaint leads to that complaint.
  const reported = reportId && data?.bookings.find((b) => b.id === reportId);
  const running = reported && data.tickets.find((t) => t.bookingId === reportId && t.status !== 'closed' && (reported.isOnHold || !reported.willHold));
  useEffect(() => {
    if (running) go({ ticket: running.id }, { replace: true });
  }, [running?.id]);

  const ticket = data?.tickets.find((t) => t.id === params.get('ticket'));
  const unreadId = ticket?.hasUnreadReply ? ticket.id : null;
  useEffect(() => {
    if (unreadId) supportAPI.markRead(unreadId).then(load).catch(() => {});
  }, [unreadId, load]);

  if (!data) {
    return failed
      ? <div className="sup-empty"><p>Your requests could not be loaded.</p><button type="button" className="btn btn-secondary" onClick={load}>Try again</button></div>
      : <Spinner center size={40} />;
  }
  const writing = Boolean(reportId) || params.has('new');
  const showDetail = writing || ticket;
  return (
    <div>
      <div className="sup-top">
        <div>
          <h1>Help and complaints</h1>
          <p>Ask a question, or tell us if something went wrong. The GoArts team answers here.</p>
        </div>
        <button type="button" className="btn btn-hot" onClick={() => go({ new: '1' })}><Plus size={16} /> Write to GoArts</button>
      </div>
      {!data.tickets.length && !writing ? (
        <div className="sup-empty">
          <p>You have not written to us yet.</p>
          <p>For a problem with a booking, you can also use “Report a problem” on the booking itself.</p>
        </div>
      ) : (
        <div className={`sup${showDetail ? ' sup--detail' : ''}${data.tickets.length ? '' : ' sup--single'}`}>
          {data.tickets.length > 0 && (
            <ul className="sup-list">
              {data.tickets.map((t) => (
                <li key={t.id}>
                  <button type="button" aria-current={t.id === ticket?.id && !writing ? 'true' : undefined} onClick={() => go({ ticket: t.id })}>
                    <strong>{t.topicLabel}</strong>
                    <span>{t.booking ? `${t.side === 'customer' ? t.booking.artistName : t.booking.customerName}, ${formatDate(t.booking.eventDate)}` : t.messages[0].text}</span>
                    <span className="sup-list__foot">
                      <Pill kind={STATUS[t.status][1]}>{STATUS[t.status][0]}</Pill>
                      {t.hasUnreadReply && <span className="sup-new">New reply</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <section className="sup-detail" aria-label="Request">
            {writing && !running ? (
              <NewRequest key={reportId || 'new'} data={data} bookingId={reported ? reportId : ''} onBack={() => go()} onSent={async (t) => { await load(); go({ ticket: t.id }, { replace: true }); }} />
            ) : ticket ? (
              <Ticket key={ticket.id} ticket={ticket} onBack={() => go()} onChange={load} />
            ) : <p className="sup-pick">Choose a request to read it.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
