// GoArts AI - The kitty that keeps people company while they sign in or create an account.
// It follows what they type, covers its eyes for passwords, and purrs when tapped.
import { useEffect, useId, useRef, useState } from 'react';
import './kitty.css';

const INK = '#2F1F86';
const SAYS = {
  idle: 'Hi there!',
  reading: 'Ooh, nice!',
  hiding: 'Not looking!',
  peeking: 'Just a peek...',
  sad: 'Oh no! Try again?',
  happy: 'Yay! Purrr...',
};

// Ties the kitty to a form: spread formProps on the element around the fields and
// put data-kitty="password" on password fields.
export function useKitty({ showPassword = false, failed = false, busy = false }) {
  const [field, setField] = useState(null);
  const [typed, setTyped] = useState(0);
  const isText = (el) => el.tagName === 'INPUT' && !['file', 'checkbox', 'radio'].includes(el.type);
  // Not the capture handlers: a re-render before the field's own onChange would undo the typing
  const formProps = {
    onFocus: (e) => {
      if (!isText(e.target)) return;
      setField(e.target.dataset.kitty === 'password' ? 'password' : 'text');
      setTyped(e.target.value.length);
    },
    onBlur: () => setField(null),
    onInput: (e) => isText(e.target) && setTyped(e.target.value.length),
  };
  const mood = busy ? 'happy'
    : field === 'password' ? (showPassword ? 'peeking' : 'hiding')
      : failed ? 'sad'
        : field === 'text' ? 'reading' : 'idle';
  return { formProps, kitty: { mood, look: field === 'text' ? Math.min(typed / 24, 1) * 2 - 1 : null } };
}

const Eye = ({ x }) => (
  <g className="kitty__blink" style={{ transformOrigin: `${x}px 100px` }}>
    <ellipse cx={x} cy="100" rx="13.5" ry="15.5" fill="#1C1440" />
    <ellipse cx={x} cy="107" rx="8.5" ry="6" fill="#6A55D8" />
    <circle cx={x + 4.5} cy="93.5" r="5.2" fill="#fff" />
    <circle cx={x - 5} cy="103.5" r="2.5" fill="#fff" />
  </g>
);

const Arm = ({ x, tilt }) => (
  <g transform={`rotate(${tilt} ${x} 100)`}>
    <rect x={x - 13} y="100" width="26" height="120" fill="#fff" stroke={INK} strokeWidth="4" />
    <ellipse cx={x} cy="101" rx="22" ry="20" fill="#fff" stroke={INK} strokeWidth="4" />
    <rect x={x - 11} y="104" width="22" height="22" fill="#fff" />
    <path d={`M${x - 7} 83v9M${x + 7} 83v9`} stroke={INK} strokeWidth="3" strokeLinecap="round" />
  </g>
);

export default function Kitty({ mood = 'idle', look = null, headphones = false, className = '' }) {
  const id = useId();
  const box = useRef(null);
  const [petted, setPetted] = useState(false);
  const now = petted ? 'happy' : mood;

  // With nothing to read, the eyes follow the mouse
  useEffect(() => {
    const el = box.current;
    const gaze = (x, y) => { el.style.setProperty('--gx', `${x}px`); el.style.setProperty('--gy', `${y}px`); };
    if (look !== null) { gaze(look * 6, 4.5); return undefined; }
    gaze(0, 0);
    const follow = (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      const clamp = (n) => Math.max(-1, Math.min(1, n));
      gaze(clamp((e.clientX - r.left - r.width / 2) / 300) * 6, clamp((e.clientY - r.top - r.height / 2) / 300) * 4.5);
    };
    window.addEventListener('pointermove', follow);
    return () => window.removeEventListener('pointermove', follow);
  }, [look]);

  useEffect(() => {
    if (!petted) return undefined;
    const timer = setTimeout(() => setPetted(false), 1800);
    return () => clearTimeout(timer);
  }, [petted]);

  return (
    <div ref={box} className={`kitty kitty--${now} ${className}`} aria-hidden="true" onClick={() => setPetted(true)}>
      <span key={now} className="kitty__says">{SAYS[now]}</span>
      <svg viewBox="0 0 240 200" fill="none">
        <defs>
          <clipPath id={`${id}c`}><rect x="0" y="-40" width="240" height="226" /></clipPath>
          <clipPath id={`${id}h`}><path d="M120 38c44 0 74 24 74 62 0 33-28 52-74 52s-74-19-74-52c0-38 30-62 74-62Z" /></clipPath>
        </defs>

        <g clipPath={`url(#${id}c)`}>
          <g className="kitty__tail">
            <path d="M158 178c34 4 52-14 46-38-3-12-16-12-17-2" stroke={INK} strokeWidth="21" strokeLinecap="round" />
            <path d="M158 178c34 4 52-14 46-38-3-12-16-12-17-2" stroke="#fff" strokeWidth="13" strokeLinecap="round" />
            <path d="M203.500 138c-3-11-15.500-11-16.500 0" stroke="#FFB3A1" strokeWidth="13" strokeLinecap="round" />
          </g>
          <path d="M76 200c-4-36 14-58 44-58s48 22 44 58Z" fill="#fff" stroke={INK} strokeWidth="4" />

          <g className="kitty__head">
            <g className="kitty__ear kitty__ear--left">
              <path d="M52 82C46 52 46 28 54 22c8-5 32 10 46 26Z" fill="#CFC4FA" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
              <path d="M60 62c-3-14-3-23 0-26 5-1 15 6 23 14Z" fill="#FFB3A1" />
            </g>
            <g className="kitty__ear kitty__ear--right">
              <path d="M188 82c6-30 6-54-2-60-8-5-32 10-46 26Z" fill="#fff" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
              <path d="M180 62c3-14 3-23 0-26-5-1-15 6-23 14Z" fill="#FFB3A1" />
            </g>
            <path d="M120 38c44 0 74 24 74 62 0 33-28 52-74 52s-74-19-74-52c0-38 30-62 74-62Z" fill="#fff" />
            <g clipPath={`url(#${id}h)`}>
              <path d="M36 30h74c2 26-10 44-34 46-16 2-30 8-38 20Z" fill="#CFC4FA" />
              <path d="M150 30c0 16 12 28 30 30l24 2V30Z" fill="#FFD3C8" />
            </g>
            <path d="M120 38c44 0 74 24 74 62 0 33-28 52-74 52s-74-19-74-52c0-38 30-62 74-62Z" stroke={INK} strokeWidth="4" />

            <ellipse className="kitty__cheek" cx="68" cy="122" rx="12" ry="7.500" fill="#FF9E8C" />
            <ellipse className="kitty__cheek" cx="172" cy="122" rx="12" ry="7.500" fill="#FF9E8C" />
            <path d="M34 108l16 4M33 124l16-1M206 108l-16 4M207 124l-16-1" stroke={INK} strokeWidth="3" strokeLinecap="round" />

            {now === 'happy'
              ? <path d="M76 104c4-12 22-12 26 0M138 104c4-12 22-12 26 0" stroke="#1C1440" strokeWidth="5" strokeLinecap="round" />
              : <g className="kitty__eyes"><Eye x={89} /><Eye x={151} /></g>}
            {now === 'sad' && (
              <>
                <path d="M72 80l18-7M168 80l-18-7" stroke="#1C1440" strokeWidth="4" strokeLinecap="round" />
                <path className="kitty__tear" d="M163 114c5 7 7 10 7 14a7 7 0 0 1-14 0c0-4 2-7 7-14Z" fill="#8FC7FF" stroke={INK} strokeWidth="2" />
              </>
            )}

            <path d="M114 116c0-3 12-3 12 0s-4 6-6 6-6-3-6-6Z" fill="#E8634C" />
            {now === 'sad'
              ? <path d="M110 133c5-6 15-6 20 0" stroke="#1C1440" strokeWidth="3.500" strokeLinecap="round" />
              : now === 'happy' || now === 'reading'
                ? <path d="M109 125c2 14 20 14 22 0-4 3-8 2-11-2-3 4-7 5-11 2Z" fill="#C4402B" stroke="#1C1440" strokeWidth="3.500" strokeLinejoin="round" />
                : <path d="M107 125c3 7 11 7 13-1 2 8 10 8 13 1" stroke="#1C1440" strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round" />}

            {headphones && (
              <g>
                <path d="M44 98C40 50 74 24 120 24s80 26 76 74" stroke={INK} strokeWidth="13" strokeLinecap="round" />
                <path d="M44 98C40 50 74 24 120 24s80 26 76 74" stroke="#C4402B" strokeWidth="6" strokeLinecap="round" />
                <rect x="30" y="82" width="23" height="40" rx="11.500" fill="#C4402B" stroke={INK} strokeWidth="4" />
                <rect x="187" y="82" width="23" height="40" rx="11.500" fill="#C4402B" stroke={INK} strokeWidth="4" />
              </g>
            )}
          </g>

          <g className="kitty__bow">
            <path d="M120 158c-10-12-26-14-28-8-2 7-2 13 0 18 3 5 18 1 28-10ZM120 158c10-12 26-14 28-8 2 7 2 13 0 18-3 5-18 1-28-10Z" fill="#E8634C" stroke={INK} strokeWidth="3.500" strokeLinejoin="round" />
            <circle cx="120" cy="158" r="6.500" fill="#FFD3C8" stroke={INK} strokeWidth="3.500" />
          </g>

          <g className="kitty__arm kitty__arm--left"><Arm x={88} tilt={11} /></g>
          <g className="kitty__arm kitty__arm--right"><Arm x={152} tilt={-11} /></g>
        </g>

        {[78, 162].map((x) => (
          <g key={x} className="kitty__paw">
            <rect x={x - 19} y="172" width="38" height="26" rx="13" fill="#fff" stroke={INK} strokeWidth="4" />
            <path d={`M${x - 6} 189v6M${x + 6} 189v6`} stroke={INK} strokeWidth="3" strokeLinecap="round" />
          </g>
        ))}

        {now === 'happy' && [[30, 60, 0], [208, 44, 0.25], [18, 20, 0.5]].map(([x, y, delay]) => (
          <path key={x} className="kitty__heart" style={{ animationDelay: `${delay}s` }} transform={`translate(${x} ${y})`} d="M0 6C-9-1-7-10 0-6c7-4 9 5 0 12Z" fill="#E8634C" />
        ))}
      </svg>
    </div>
  );
}
