// GoArts AI - The page header and the form-and-result layout shared by the AI tools, plans and leaderboard
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2 } from 'lucide-react';
import './studio/studio.css';

export function PageHead({ title, text, children }) {
  return (
    <header className="page-head">
      <div className="container">
        <h1>{title}</h1>
        {text && <p>{text}</p>}
        {children}
      </div>
    </header>
  );
}

/** The row of choices at the bottom of a page header. `tabs` is a list of { id, label }. */
export function HeadTabs({ tabs, active, onChange, label }) {
  const row = useRef(null);
  // On phones the row scrolls sideways, so bring the chosen tab into it
  useEffect(() => {
    const tab = row.current?.querySelector('[aria-pressed="true"]');
    if (tab) row.current.scrollLeft = tab.offsetLeft - row.current.offsetLeft - 16;
  }, [active]);
  return (
    <div ref={row} className="explore__cats page-head__tabs" role="group" aria-label={label} data-tab-row>
      {tabs.map((tab) => (
        <button key={tab.id} id={`tab-${tab.id}`} type="button" className={active === tab.id ? 'active' : ''} aria-pressed={active === tab.id} onClick={() => onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/** A list to choose from that also lets people type something that is not on it. */
export function PickOrType({ id, label, options, value, onChange, emptyLabel, placeholder }) {
  const autoId = useId();
  const fieldId = id || autoId;
  const [typing, setTyping] = useState(Boolean(value) && !options.includes(value));
  return (
    <div>
      <div className="pick__label">
        <label className="form-label" htmlFor={fieldId}>{label}</label>
        {typing && <button type="button" onClick={() => { setTyping(false); onChange(emptyLabel ? '' : options[0]); }}>Choose from list</button>}
      </div>
      {typing ? (
        <input id={fieldId} className="form-input" autoFocus placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <select
          id={fieldId}
          className="form-input"
          value={value}
          onChange={(e) => {
            if (e.target.value !== '__other__') return onChange(e.target.value);
            setTyping(true);
            return onChange('');
          }}
        >
          {emptyLabel && <option value="">{emptyLabel}</option>}
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
          <option value="__other__">Other (type it)</option>
        </select>
      )}
    </div>
  );
}

/** What the tool makes, in a few plain lines, until there is a result to show. */
export function ToolEmpty({ title = 'What you get', items, children }) {
  return (
    <div className="tool__empty">
      <h2>{title}</h2>
      <ul>{items.map((item) => <li key={item}><Check size={18} aria-hidden="true" />{item}</li>)}</ul>
      {children}
    </div>
  );
}

/** `jump` brings the result into view on phones, where it sits below the form. */
export function ToolLoading({ text, jump = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (jump && window.innerWidth < 1024) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [jump]);
  return <p ref={ref} className="tool__loading" role="status"><Loader2 size={22} className="spin" /> {text}</p>;
}

/** Says so when a result was not written by AI. */
export const AINotice = ({ text }) => (text ? <p className="studio__notice" style={{ margin: '0 0 1.25rem' }}>{text}</p> : null);

export function EliteNote({ tool }) {
  return (
    <p className="tool__note">
      <span>{tool} is part of the Elite plan, ₹9,999 a month.</span>
      <Link to="/premium" className="btn btn-hot btn-sm">See plans</Link>
    </p>
  );
}
