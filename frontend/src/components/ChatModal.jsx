// GoArts AI - Booking chat between a customer and an artist. Admins can read it.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Lock, Send, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Spinner } from './shared';
import { bookingsAPI } from '../lib/api';
import { formatDate } from '../lib/utils';
import './gigs/gigs-chat.css';

const POLL_MS = 3000;
const MAX_LENGTH = 2000;
const newClientId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Opens the chat named in ?chat=<booking id>, which is where notifications point. */
export function useChatLink(bookings, isLoading, open) {
  const [params, setParams] = useSearchParams();
  const chatId = params.get('chat');
  useEffect(() => {
    if (!chatId || isLoading) return;
    setParams((p) => { p.delete('chat'); return p; }, { replace: true });
    const known = bookings.find((b) => b.id === chatId);
    if (known) open(known);
    else bookingsAPI.getById(chatId).then(({ data }) => open(data.booking)).catch(() => toast.error('That chat could not be opened.'));
  }, [chatId, isLoading]);
}

export function ChatModal({ booking, onClose, currentUser, onChatUpdated }) {
  const side = booking.customerId === currentUser?.id ? 'customer'
    : ['admin', 'super_admin'].includes(currentUser?.role) ? null : 'artist';
  const customerName = booking.customer?.name || booking.customerName || 'Customer';
  const artistName = booking.artist?.displayName || booking.artistName || 'Artist';
  const title = side === 'customer' ? artistName : side === 'artist' ? customerName : `${customerName} and ${artistName}`;

  const [chat, setChat] = useState({ enabled: Boolean(booking.chatEnabled), requestedBy: booking.chatRequestedBy || null });
  const [messages, setMessages] = useState([]);
  const [outbox, setOutbox] = useState([]); // sent from here but not yet confirmed: { clientId, text, failed }
  const [input, setInput] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(false);
  const [asking, setAsking] = useState(false);
  const listRef = useRef(null);
  const atBottom = useRef(true);
  const alive = useRef(true);
  const canRead = chat.enabled || side === null;

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const refresh = useCallback(async () => {
    if (canRead) {
      const { data } = await bookingsAPI.getMessages(booking.id);
      if (!alive.current) return;
      const list = data.messages || [];
      // A reply that left before our last message was saved must not hide that message.
      setMessages((prev) => {
        const ids = new Set(list.map((m) => m.id));
        const lastSeen = list.at(-1)?.createdAt || '';
        return [...list, ...prev.filter((m) => !ids.has(m.id) && m.createdAt > lastSeen)];
      });
      setLoaded(true);
      if (side && list.some((m) => m.senderRole !== side && !m.readAt)) await bookingsAPI.markMessagesRead(booking.id);
    } else {
      const { data } = await bookingsAPI.getById(booking.id);
      if (!alive.current) return;
      const b = data.booking;
      setLoaded(true);
      setChat({ enabled: b.chatEnabled, requestedBy: b.chatRequestedBy });
      if (b.chatEnabled) onChatUpdated?.(b);
    }
  }, [booking.id, canRead, side]);

  useEffect(() => {
    let stopped = false;
    let timer;
    const tick = async () => {
      if (!document.hidden) {
        try {
          await refresh();
          if (!stopped) setOffline(false);
        } catch {
          if (!stopped) setOffline(true);
        }
      }
      // An admin reads the chat once: every opening is written to the audit log.
      if (!stopped && side) timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => { stopped = true; clearTimeout(timer); };
  }, [refresh, side]);

  // The page behind must not scroll while the chat is open.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  // Follow new messages only if the reader is already at the end, so reading older ones is not interrupted.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, outbox.length, loaded, canRead]);

  const onScroll = () => {
    const el = listRef.current;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  };

  const askOrAccept = async () => {
    if (asking) return;
    setAsking(true);
    try {
      const { data } = await bookingsAPI.requestChat(booking.id);
      setChat({ enabled: data.chatEnabled, requestedBy: data.booking.chatRequestedBy });
      onChatUpdated?.(data.booking);
      toast.success(data.chatEnabled ? 'Chat is open.' : 'Chat request sent.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'The chat request could not be sent. Please try again.');
    } finally {
      setAsking(false);
    }
  };

  const deliver = async ({ clientId, text }) => {
    try {
      const { data } = await bookingsAPI.sendMessage(booking.id, { text, clientId });
      setMessages((prev) => (prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]));
      setOutbox((prev) => prev.filter((m) => m.clientId !== clientId));
    } catch (err) {
      setOutbox((prev) => prev.map((m) => (m.clientId === clientId ? { ...m, failed: true } : m)));
      toast.error(err.response?.data?.error || 'Your message was not sent. Tap it to try again.');
    }
  };

  const send = (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text) return;
    const item = { clientId: newClientId(), text };
    atBottom.current = true;
    setInput('');
    setOutbox((prev) => [...prev, item]);
    deliver(item);
  };

  const retry = (item) => {
    setOutbox((prev) => prev.map((m) => (m.clientId === item.clientId ? { ...m, failed: false } : m)));
    deliver(item);
  };

  const onKeyDown = (e) => {
    // On a phone the Enter key starts a new line, as in other chat apps.
    const hasKeyboard = window.matchMedia('(pointer: fine)').matches;
    if (e.key === 'Enter' && !e.shiftKey && hasKeyboard && !e.nativeEvent.isComposing) send(e);
  };

  const confirmed = new Set(messages.map((m) => m.clientId).filter(Boolean));
  const waiting = outbox.filter((m) => !confirmed.has(m.clientId));
  const isEnded = ['cancelled', 'declined'].includes(booking.status);

  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal chat" role="dialog" aria-modal="true" aria-label={`Chat with ${title}`}>
        <div className="chat__head">
          <div className="chat__avatar" aria-hidden="true">{title[0]?.toUpperCase()}</div>
          <div className="chat__title">
            <div className="chat__name">{title}</div>
            <div className="chat__sub">{booking.eventType}, {formatDate(booking.eventDate)}</div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close chat"><X size={20} /></button>
        </div>

        {!canRead ? (
          <div className="chat__center">
            <Lock size={28} />
            {isEnded ? (
              <p>This booking was {booking.status}, so a new chat cannot be started.</p>
            ) : chat.requestedBy === side ? (
              <p>Your chat request was sent. The chat opens here as soon as {title} accepts.</p>
            ) : chat.requestedBy ? (
              <>
                <p>{title} would like to chat with you about this booking.</p>
                <button type="button" className="btn btn-primary" onClick={askOrAccept} disabled={asking}>{asking ? 'Opening...' : 'Accept and chat'}</button>
              </>
            ) : (
              <>
                <p>Chat opens once you and {title} both agree. Send a request to start.</p>
                <button type="button" className="btn btn-primary" onClick={askOrAccept} disabled={asking}>{asking ? 'Sending...' : 'Request chat'}</button>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="chat__list" ref={listRef} onScroll={onScroll} aria-live="polite">
              <div className="chat__info">
                {side ? 'The GoArts team can read this chat if there is a dispute.' : 'You are viewing this chat as an admin. This view is recorded in the audit log.'}
              </div>
              {!loaded ? (
                offline ? <div className="chat__info">The messages could not be loaded. {side ? 'Trying again...' : 'Please close and open the chat again.'}</div> : <Spinner center size={32} />
              ) : messages.length + waiting.length === 0 && (
                <div className="chat__info">{side ? `No messages yet. Say hello to ${title}.` : 'No messages in this chat.'}</div>
              )}
              {messages.map((m, i) => {
                const isMe = m.senderId === currentUser?.id;
                const day = formatDate(m.createdAt);
                return (
                  <div key={m.id} style={{ display: 'contents' }}>
                    {(i === 0 || formatDate(messages[i - 1].createdAt) !== day) && <div className="chat__day">{day}</div>}
                    <div className={`chat__msg${isMe ? ' chat__msg--me' : ''}`}>
                      <div className="chat__bubble">{m.text}</div>
                      <span className="chat__meta">{!side && `${m.senderName}, `}{timeOf(m.createdAt)}{isMe && m.readAt && ', seen'}</span>
                    </div>
                  </div>
                );
              })}
              {waiting.map((m) => (
                <div key={m.clientId} className="chat__msg chat__msg--me">
                  <div className="chat__bubble" style={{ opacity: 0.7 }}>{m.text}</div>
                  <span className="chat__meta">
                    {m.failed ? <button type="button" className="chat__retry" onClick={() => retry(m)}>Not sent. Try again</button> : 'Sending...'}
                  </span>
                </div>
              ))}
            </div>
            {offline && loaded && <div className="chat__info">Connection lost. Trying again...</div>}
            {side && (
              <form className="chat__form" onSubmit={send}>
                <textarea
                  className="form-textarea"
                  rows={1}
                  maxLength={MAX_LENGTH}
                  aria-label="Message"
                  placeholder="Write a message"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={onKeyDown}
                />
                <button type="submit" className="btn btn-primary" disabled={!input.trim()} aria-label="Send"><Send size={18} /></button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
