// GoArts AI - Controls shared by the poster, reel and social post makers
import { useId, useRef, useState } from 'react';
import { ImagePlus, Loader2, Sparkles, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { EliteNote, ToolEmpty, ToolLoading } from '../Tool';
import { ownPhoto } from '../../lib/artistPhoto';
import { aiAPI } from '../../lib/api';
import { useAccess } from '../../context/accessContextCore';
import AccessNote from '../access/AccessNote';
import { contrast } from '../../lib/studio/color';
import { FONTS } from '../../lib/studio/fonts';
import { readImageUrl } from '../../lib/studio/media';

export const TONES = ['Warm and clear', 'Exciting', 'Elegant', 'Funny', 'Traditional', 'Professional', 'Emotional'];
export const WRITING_LANGUAGES = ['English', 'Hindi', 'Telugu', 'Tamil', 'Kannada', 'Malayalam', 'Marathi', 'Gujarati', 'Bengali', 'Punjabi', 'Hinglish'];
export const errorText = (err, other) => err?.response?.data?.error || (err?.code === 'ECONNABORTED' ? 'This is taking too long. Please try again.' : other);

/** Shows the maker only to people whose plan includes it. */
export function StudioGate({ studio, tool, items, children }) {
  const { allowed } = useAccess();
  if (studio.loading) return <ToolLoading text="Opening" />;
  if (studio.failed) return <p className="tool__note"><span>This page could not load. Please check your connection.</span><button type="button" className="btn btn-outline btn-sm" onClick={() => window.location.reload()}>Try again</button></p>;
  if (studio.open && allowed) return children;
  return (
    <div className="tool-page">
      {studio.user && !studio.open
        ? <EliteNote tool={tool} />
        : <AccessNote action="use it" lead={studio.user ? `${tool} is included in your plan.` : `${tool} is part of the Elite plan.`} />}
      <div style={{ marginTop: '2rem' }}><ToolEmpty items={items} /></div>
    </div>
  );
}

export function Field({ label, children, hint }) {
  const id = useId();
  return (
    <div>
      <label className="form-label" htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <small className="studio__hint">{hint}</small>}
    </div>
  );
}
export const TextField = ({ label, value, onChange, hint, rows, ...rest }) => (
  <Field label={label} hint={hint}>
    {(id) => (rows
      ? <textarea id={id} className="form-input" rows={rows} value={value || ''} onChange={(e) => onChange(e.target.value)} {...rest} />
      : <input id={id} className="form-input" value={value || ''} onChange={(e) => onChange(e.target.value)} {...rest} />)}
  </Field>
);
export const SelectField = ({ label, value, onChange, options, hint }) => (
  <Field label={label} hint={hint}>
    {(id) => (
      <select id={id} className="form-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.id} value={o.id}>{o.label}</option>))}
      </select>
    )}
  </Field>
);
export const Slider = ({ label, value, onChange, min, max, step = 1, show }) => (
  <Field label={<span className="tool__range"><span>{label}</span><span>{show ? show(value) : value}</span></span>}>
    {(id) => <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />}
  </Field>
);
export const Check = ({ label, checked, onChange }) => (
  <label className="studio__check"><input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} /> {label}</label>
);

/** One choice out of a few, as buttons. */
export const Choice = ({ label, options, value, onChange }) => (
  <div role="group" aria-label={label}>
    <p className="form-label">{label}</p>
    <div className="studio__choice">
      {options.map((o) => <button key={String(o.id)} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  </div>
);

export const FilePick = ({ label, accept, multiple, onFiles, busy, className = 'btn btn-outline btn-full', icon: Icon = ImagePlus }) => {
  const input = useRef(null);
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={() => input.current.click()}>{busy ? <Loader2 size={18} className="spin" /> : <Icon size={18} />} {label}</button>
      <input ref={input} type="file" hidden accept={accept} multiple={multiple} aria-label={label} onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) onFiles(files); }} />
    </>
  );
};

/** What the piece is for, the details, and the button that asks AI to write it. */
export function Brief({ studio, brief, setBrief, onWrite, writing, button, onPhoto, ownTemplate, children }) {
  const set = (key) => (value) => setBrief((b) => ({ ...b, [key]: value }));
  const use = (id) => {
    const from = studio.startFrom.find((s) => s.id === id);
    setBrief((b) => ({ ...b, from: id, ...(from ? { ...from.details } : {}) }));
    const photo = ownPhoto(from?.image);
    if (photo && onPhoto) readImageUrl(photo).then(onPhoto).catch((err) => toast(err.message));
  };
  const names = { customer: ['Event', 'Sangeet night', 'Artist or host', 'Asha Rao Live'], artist: ['Show or song', 'Ghazal evening', 'Your stage name', 'Asha Rao'], admin: ['About', 'Diwali greeting', 'Artist (optional)', 'Asha Rao'] }[studio.role];
  return (
    <form className="studio__panel" onSubmit={(e) => { e.preventDefault(); onWrite(); }}>
      <SelectField label="What is it for?" value={brief.purpose} onChange={set('purpose')} options={studio.purposes} />
      {studio.startFrom.length > 0 && (
        <SelectField
          label={{ customer: 'Use one of your bookings', artist: 'Use your profile or a booking', admin: 'Use an artist' }[studio.role]}
          value={brief.from || ''} onChange={use} options={[{ id: '', label: 'I will type it myself' }, ...studio.startFrom]}
        />
      )}
      <TextField label="What do you want it to say?" rows={3} maxLength={1200} value={brief.notes} onChange={set('notes')} placeholder={{ customer: 'My sister’s sangeet. Fun and colourful, dress code yellow, dinner at 8', artist: 'I sing old Hindi songs with a live tabla. Make hosts want to book me for weddings', admin: 'Ask folk dancers in Telangana to join. Joining is free' }[studio.role]} />
      <div className="tool__pair">
        <TextField label={names[0]} value={brief.title} onChange={set('title')} placeholder={names[1]} maxLength={120} />
        <TextField label={names[2]} value={brief.who} onChange={set('who')} placeholder={names[3]} maxLength={120} />
        <TextField label="Date" type="date" value={brief.date} onChange={set('date')} />
        <TextField label="Time" value={brief.time} onChange={set('time')} placeholder="7 PM" maxLength={40} />
      </div>
      <TextField label="Place" value={brief.venue} onChange={set('venue')} placeholder="Hall or ground, and city" maxLength={160} />
      <TextField label="Contact line" value={brief.contact} onChange={set('contact')} placeholder="Phone, Instagram or website" hint="Not sent to the AI." maxLength={120} />
      <div className="tool__pair">
        <SelectField label="Style of words" value={brief.tone} onChange={set('tone')} options={TONES} />
        <SelectField label="Language" value={brief.language} onChange={set('language')} options={WRITING_LANGUAGES} />
      </div>
      {children}
      {!ownTemplate && <Check label="Pick a new design for me" checked={brief.fresh !== false} onChange={set('fresh')} />}
      <button type="submit" className="btn btn-hot btn-full" disabled={writing}>{writing ? <><Loader2 size={18} className="spin" /> Writing</> : <><Sparkles size={18} /> {button}</>}</button>
      {!studio.aiReady && <small className="studio__hint">AI writing is not switched on, so you get starter words to change.</small>}
    </form>
  );
}
export const emptyBrief = (studio) => ({ occasion: '', fresh: true, purpose: studio.purposes[0].id, from: '', notes: '', title: '', who: studio.role === 'artist' ? studio.startFrom[0]?.details.who || '' : '', date: '', time: '', venue: '', contact: '', tone: TONES[0], language: 'English' });
export const dateInWords = (date) => (date ? new Date(`${date}T00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '');

export function Colours({ palette, palettes, onChange, drawing }) {
  const pale = contrast(palette.background, palette.text) < 3;
  return (
    <div>
      <p className="form-label">Colours</p>
      <div className="studio__palettes">
        {palettes.map((p) => (
          <button key={[p.background, p.text, p.accent, p.extra].join()} type="button" aria-label={`Colours ${p.background}, ${p.text}, ${p.accent}`} aria-pressed={['background', 'text', 'accent'].every((k) => p[k] === palette[k])} onClick={() => onChange({ ...p })}>
            {['background', 'text', 'accent'].map((k) => <i key={k} style={{ background: p[k] }} />)}
          </button>
        ))}
      </div>
      <div className="studio__pickers">
        {[['background', 'Background'], ['text', 'Words'], ['accent', 'Highlight']].map(([key, label]) => (
          <label key={key}><input type="color" value={palette[key]} onChange={(e) => onChange({ ...palette, [key]: e.target.value })} /> {label}</label>
        ))}
        {drawing?.map((color, i) => <label key={i}><input type="color" value={color} onChange={(e) => onChange({ ...palette, extra: drawing.map((c, k) => (k === i ? e.target.value : c)) })} /> Drawing {i + 1}</label>)}
      </div>
      {pale && <small className="studio__hint" role="status">These words are hard to read on this background.</small>}
    </div>
  );
}
export const FontField = ({ value, onChange, label = 'Lettering', other }) => <SelectField label={label} value={value} onChange={onChange} options={other ? [other, ...FONTS] : FONTS} />;

/** Asks Gemini for a background picture. */
export function AIPicture({ studio, shape, idea, onPicture }) {
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(studio.picturesLeft);
  const make = async () => {
    const prompt = wish.trim() || idea;
    if (!prompt) { toast.error('Describe the picture you want.'); return; }
    setBusy(true);
    try {
      const { data } = await aiAPI.picture({ prompt, shape });
      setLeft(data.picturesLeft);
      onPicture(await readImageUrl(data.image));
    } catch (err) {
      toast.error(errorText(err, err.message || 'The picture could not be made.'), { duration: 7000 });
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="studio__more">
      <summary>Make a picture with AI</summary>
      <TextField label="What should it show?" rows={2} maxLength={600} value={wish} onChange={setWish} placeholder={idea || 'Marigold garlands and warm lights at dusk'} />
      <button type="button" className="btn btn-outline btn-full" disabled={busy || left === 0} onClick={make}>{busy ? <><Loader2 size={18} className="spin" /> Making it, up to a minute</> : <><Sparkles size={18} /> Make a picture</>}</button>
      {left !== null && <small className="studio__hint">{left} left today.</small>}
    </details>
  );
}

export const PhotoPlace = ({ value, onChange }) => (
  <>
    <Slider label="Zoom" min={1} max={3} step={0.05} value={value.zoom ?? 1} onChange={(zoom) => onChange({ zoom })} show={(v) => `${Math.round(v * 100)}%`} />
    <div className="tool__pair">
      <Slider label="Left or right" min={0} max={100} value={value.x ?? 50} onChange={(x) => onChange({ x })} show={() => ''} />
      <Slider label="Up or down" min={0} max={100} value={value.y ?? 50} onChange={(y) => onChange({ y })} show={() => ''} />
    </div>
  </>
);
export const RemoveButton = ({ label, onClick }) => <button type="button" className="btn btn-ghost btn-sm" onClick={onClick}><Trash2 size={16} /> {label}</button>;

/** A button that asks once more before it clears the work. */
export function StartAgain({ onConfirm }) {
  const [sure, setSure] = useState(false);
  return <button type="button" className="btn btn-ghost btn-sm" onBlur={() => setSure(false)} onClick={() => { if (sure) onConfirm(); setSure(!sure); }}>{sure ? 'Clear everything?' : 'Start again'}</button>;
}
