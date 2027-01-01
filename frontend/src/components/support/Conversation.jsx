// GoArts AI - Messages of one support request, and the box to write the next one
import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { supportAPI } from '../../lib/api';
import { formatDateTime } from '../../lib/utils';

export const MAX_TEXT = 2000;

export default function Conversation({ ticket, mine, placeholder, onChange }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ticket.id, ticket.messages.length]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      const { data } = await supportAPI.reply(ticket.id, text);
      setText('');
      onChange(data.ticket);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Your message was not sent. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="sup-msgs" ref={listRef} aria-live="polite" tabIndex={0} aria-label="Messages">
        {ticket.messages.map((m) => (
          <div key={m.id} className={`sup-msg${m.from === mine ? ' sup-msg--me' : ''}`}>
            <div className="sup-msg__text">{m.text}</div>
            <small>{m.from === mine ? 'You' : m.senderName}, {formatDateTime(m.createdAt)}</small>
          </div>
        ))}
      </div>
      <form className="sup-reply" onSubmit={send}>
        <textarea className="form-textarea" rows={2} maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
        <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}><Send size={16} /> {busy ? 'Sending...' : 'Send'}</button>
      </form>
    </>
  );
}
