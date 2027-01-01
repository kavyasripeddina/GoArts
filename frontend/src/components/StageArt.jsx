// GoArts AI - The stage drawing at the top of the home page.
// It is part of the page, so the top looks finished before any artist has loaded.
const INK = '#1D1259';
const CURTAIN = 'M36 20h128c0 96-28 168-76 204 8 34 8 62 6 96H36Z';

export default function StageArt({ className = '' }) {
  return (
    <svg className={`stage ${className}`} viewBox="0 0 520 320" fill="none" aria-hidden="true">
      <defs>
        <clipPath id="stage-arch"><path d="M36 320V146C36 58 130 12 260 12s224 46 224 134v174Z" /></clipPath>
      </defs>
      <g clipPath="url(#stage-arch)">
        <path d="M0 0h520v320H0Z" fill="#CFC4FA" />
        <path d="M176 0l-26 290h150L204 0ZM344 0l26 290H220L316 0Z" fill="#fff" opacity="0.45" />
        <path d="M0 274h520v46H0Z" fill="#5B4AC2" />
        <path d="M0 274h520" stroke={INK} strokeWidth="4" />
        <ellipse cx="260" cy="292" rx="128" ry="13" fill="#8C7CE0" />

        {/* Speaker */}
        <rect x="322" y="172" width="76" height="118" rx="9" fill="#2F1F86" stroke={INK} strokeWidth="4" />
        <circle cx="360" cy="201" r="14" fill="#CFC4FA" stroke={INK} strokeWidth="4" />
        <circle cx="360" cy="250" r="25" fill="#CFC4FA" stroke={INK} strokeWidth="4" />
        <circle cx="360" cy="250" r="9" fill="#2F1F86" />

        {/* Guitar */}
        <g transform="rotate(-13 170 240)" stroke={INK} strokeWidth="4" strokeLinejoin="round">
          <path d="M164 92h12v110h-12Z" fill="#8E4A2A" />
          <path d="M159 68h22l-3 28h-16Z" fill="#5E2D18" />
          <path d="M170 184c20 0 30 12 26 28-2 8 2 12 8 20 14 22 0 54-34 54s-48-32-34-54c6-8 10-12 8-20-4-16 6-28 26-28Z" fill="#F0A35E" />
          <circle cx="170" cy="222" r="11" fill="#5E2D18" />
          <path d="M156 256h28" strokeWidth="6" strokeLinecap="round" />
          <path d="M170 98v156" stroke="#FFF1DF" strokeWidth="2" />
        </g>

        {/* Microphone */}
        <path d="M260 290V150" stroke={INK} strokeWidth="8" strokeLinecap="round" />
        <path d="M228 292c0-10 64-10 64 0Z" fill={INK} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        <g transform="rotate(24 260 140)">
          <path d="M249 112h22l-5 52h-12Z" fill="#fff" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
          <circle cx="260" cy="94" r="23" fill="#E8634C" stroke={INK} strokeWidth="4" />
          <path d="M240 88h40M239 101h42M252 73c-5 14-5 28 0 42M268 73c5 14 5 28 0 42" stroke={INK} strokeWidth="2.500" />
        </g>

        {/* Curtains */}
        {[undefined, 'translate(520 0) scale(-1 1)'].map((side) => (
          <g key={side || 'left'} transform={side}>
            <path d={CURTAIN} fill="#D9503A" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
            <path d="M68 20c0 90-4 150-14 196M104 20c0 86-14 146-38 192M136 20c-2 78-26 142-58 186M62 238v82M78 238l2 82" stroke="#A93422" strokeWidth="4" strokeLinecap="round" />
            <path d="M30 220c24 10 44 10 62 0" stroke="#FFD166" strokeWidth="11" strokeLinecap="round" />
          </g>
        ))}
        <path d="M36 0h448v44c-14 24-60 24-75 0-14 24-60 24-75 0-14 24-60 24-74 0-14 24-60 24-75 0-14 24-60 24-75 0-14 24-60 24-74 0Z" fill="#C4402B" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      </g>
      <path d="M36 320V146C36 58 130 12 260 12s224 46 224 134v174" stroke={INK} strokeWidth="5" />
      <g className="stage__notes" fill="#FFD166">
        <path d="M206 86v34a9 7 0 1 1-5-6V80l28-7v32a9 7 0 1 1-5-6V86Z" />
        <path d="M330 142v-32l5-1c1 9 13 10 11 22-2-6-7-8-11-8v23a9 7 0 1 1-5-4Z" />
      </g>
    </svg>
  );
}
