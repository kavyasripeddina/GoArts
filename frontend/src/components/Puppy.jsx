// GoArts AI - The puppy that keeps people company while they sign in or create an account.
// It follows what they type, covers its eyes for passwords, and wags its tail when tapped.
import { useEffect, useId, useRef, useState } from 'react';
import './puppy.css';

const INK = '#2F1F86';
const FUR = '#FBD3A4';
const EAR = '#D88F58';
const HEAD = 'M120 36c42 0 70 24 70 60 0 36-28 58-70 58s-70-22-70-58c0-36 28-60 70-60Z';
const SAYS = {
  idle: 'Woof! Hi!',
  reading: 'Ooh, nice!',
  hiding: 'Not looking!',
  peeking: 'Just a peek...',
  sad: 'Oh no! Try again?',
  happy: 'Yay! Woof!',
};

// Ties the puppy to a form: spread formProps on the element around the fields and
// put data-puppy="password" on password fields.
export function usePuppy({ showPassword = false, failed = false, busy = false }) {
  const [field, setField] = useState(null);
  const [typed, setTyped] = useState(0);
  const isText = (el) => el.tagName === 'INPUT' && !['file', 'checkbox', 'radio'].includes(el.type);
  // Not the capture handlers: a re-render before the field's own onChange would undo the typing
  const formProps = {
    onFocus: (e) => {
      if (!isText(e.target)) return;
      setField(e.target.dataset.puppy === 'password' ? 'password' : 'text');
      setTyped(e.target.value.length);
    },
    onBlur: () => setField(null),
    onInput: (e) => isText(e.target) && setTyped(e.target.value.length),
  };
  const mood = busy ? 'happy'
    : field === 'password' ? (showPassword ? 'peeking' : 'hiding')
      : failed ? 'sad'
        : field === 'text' ? 'reading' : 'idle';
  return { formProps, puppy: { mood, look: field === 'text' ? Math.min(typed / 24, 1) * 2 - 1 : null } };
}

const Eye = ({ x }) => (
  <g className="puppy__blink" style={{ transformOrigin: `${x}px 100px` }}>
    <ellipse cx={x} cy="100" rx="13.5" ry="15.5" fill="#1C1440" />
    <ellipse cx={x} cy="107" rx="8.5" ry="6" fill="#9A5B34" />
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

export default function Puppy({ mood = 'idle', look = null, headphones = false, className = '' }) {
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
    <div ref={box} className={`puppy puppy--${now} ${className}`} aria-hidden="true" onClick={() => setPetted(true)}>
      <span key={now} className="puppy__says">{SAYS[now]}</span>
      <svg viewBox="0 0 240 200" fill="none">
        <defs>
          <clipPath id={`${id}c`}><rect x="0" y="-40" width="240" height="226" /></clipPath>
          <clipPath id={`${id}h`}><path d={HEAD} /></clipPath>
        </defs>

        <g clipPath={`url(#${id}c)`}>
          <g className="puppy__tail">
            <path d="M166 176c22 2 38-10 42-34" stroke={INK} strokeWidth="25" strokeLinecap="round" />
            <path d="M166 176c22 2 38-10 42-34" stroke={FUR} strokeWidth="17" strokeLinecap="round" />
            <path d="M207 147l1-5" stroke="#fff" strokeWidth="17" strokeLinecap="round" />
          </g>
          <path d="M72 200c-4-38 14-60 48-60s52 22 48 60Z" fill={FUR} stroke={INK} strokeWidth="4" />

          <g className="puppy__head">
            <path d={HEAD} fill={FUR} />
            <g clipPath={`url(#${id}h)`}>
              <path d="M109 20c-2 30 2 50-8 66-8 12-30 20-30 44 0 22 24 32 49 32s49-10 49-32c0-24-22-32-30-44-10-16-6-36-8-66Z" fill="#fff" />
            </g>
            <path d={HEAD} stroke={INK} strokeWidth="4" />
            {!headphones && <path d="M112 37c-2-9 3-15 9-17-1 5 1 7 7 7-3 2-4 5-3 10" fill={FUR} stroke={INK} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />}

            <ellipse className="puppy__cheek" cx="73" cy="124" rx="11" ry="7.500" fill="#FF9E8C" />
            <ellipse className="puppy__cheek" cx="167" cy="124" rx="11" ry="7.500" fill="#FF9E8C" />

            {now === 'happy'
              ? <path d="M76 104c4-12 22-12 26 0M138 104c4-12 22-12 26 0" stroke="#1C1440" strokeWidth="5" strokeLinecap="round" />
              : <g className="puppy__eyes"><Eye x={89} /><Eye x={151} /></g>}
            {now === 'sad' && (
              <>
                <path d="M72 80l18-7M168 80l-18-7" stroke="#1C1440" strokeWidth="4" strokeLinecap="round" />
                <path className="puppy__tear" d="M163 114c5 7 7 10 7 14a7 7 0 0 1-14 0c0-4 2-7 7-14Z" fill="#8FC7FF" stroke={INK} strokeWidth="2" />
              </>
            )}

            {now === 'sad'
              ? <path d="M109 139c5-7 17-7 22 0" stroke="#1C1440" strokeWidth="3.500" strokeLinecap="round" />
              : (
                <>
                  {now === 'happy' || now === 'reading'
                    ? <path d="M106 128c1 20 27 20 28 0-5 4-10 3-14-1-4 4-9 5-14 1Z" fill="#8E2A1C" stroke="#1C1440" strokeWidth="3.500" strokeLinejoin="round" />
                    : null}
                  {now !== 'hiding' && (
                    <g className="puppy__tongue">
                      <path d="M112 133h16v11c0 11-16 11-16 0Z" fill="#FF8F80" stroke="#1C1440" strokeWidth="3" strokeLinejoin="round" />
                      <path d="M120 135v8" stroke="#D9503A" strokeWidth="2.500" strokeLinecap="round" />
                    </g>
                  )}
                  <path d="M103 126c2 10 14 10 17 1 3 9 15 9 17-1" stroke="#1C1440" strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round" />
                </>
              )}
            <path d="M120 118v9" stroke="#1C1440" strokeWidth="3.500" strokeLinecap="round" />
            <path d="M107 112c0-7 26-7 26 0 0 6-8 11-13 11s-13-5-13-11Z" fill="#1C1440" />
            <ellipse cx="115" cy="111" rx="4" ry="2" fill="#fff" opacity="0.85" />

            <g className="puppy__ear puppy__ear--left">
              <path d="M76 44C52 36 34 50 28 76c-5 22-4 46 8 52 14 6 24-14 27-34 2-16 6-34 13-50Z" fill={EAR} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
            </g>
            <g className="puppy__ear puppy__ear--right">
              <path d="M164 44c24-8 42 6 48 32 5 22 4 46-8 52-14 6-24-14-27-34-2-16-6-34-13-50Z" fill={EAR} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
            </g>

            {headphones && (
              <g>
                <path d="M44 98C40 50 74 24 120 24s80 26 76 74" stroke={INK} strokeWidth="13" strokeLinecap="round" />
                <path d="M44 98C40 50 74 24 120 24s80 26 76 74" stroke="#C4402B" strokeWidth="6" strokeLinecap="round" />
                <rect x="30" y="82" width="23" height="40" rx="11.500" fill="#C4402B" stroke={INK} strokeWidth="4" />
                <rect x="187" y="82" width="23" height="40" rx="11.500" fill="#C4402B" stroke={INK} strokeWidth="4" />
              </g>
            )}
          </g>

          <g className="puppy__collar">
            <path d="M82 154c22 14 54 14 76 0" stroke={INK} strokeWidth="15" strokeLinecap="round" />
            <path d="M82 154c22 14 54 14 76 0" stroke="#D9503A" strokeWidth="8" strokeLinecap="round" />
            <circle cx="120" cy="173" r="9" fill="#FFD166" stroke={INK} strokeWidth="3.500" />
            <path d="M120 177.500c-5-3.500-5-7-2.500-7 1.300 0 2.500 1.500 2.500 1.500s1.200-1.500 2.500-1.500c2.500 0 2.500 3.500-2.500 7Z" fill={INK} />
          </g>

          <g className="puppy__arm puppy__arm--left"><Arm x={88} tilt={11} /></g>
          <g className="puppy__arm puppy__arm--right"><Arm x={152} tilt={-11} /></g>
        </g>

        {[78, 162].map((x) => (
          <g key={x} className="puppy__paw">
            <rect x={x - 19} y="172" width="38" height="26" rx="13" fill="#fff" stroke={INK} strokeWidth="4" />
            <path d={`M${x - 6} 189v6M${x + 6} 189v6`} stroke={INK} strokeWidth="3" strokeLinecap="round" />
          </g>
        ))}

        {now === 'happy' && [[30, 60, 0], [208, 44, 0.25], [18, 20, 0.5]].map(([x, y, delay]) => (
          <path key={x} className="puppy__heart" style={{ animationDelay: `${delay}s` }} transform={`translate(${x} ${y})`} d="M0 6C-9-1-7-10 0-6c7-4 9 5 0 12Z" fill="#E8634C" />
        ))}
      </svg>
    </div>
  );
}
