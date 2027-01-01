// GoArts AI - Choosing a design: ready-made ones in a new order each time, the person's own upload, and saved ones
import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { aiAPI } from '../../lib/api';
import { drawDesign } from '../../lib/studio/draw';
import { loadFonts } from '../../lib/studio/fonts';
import { readImage } from '../../lib/studio/media';
import { fromAI, isSeeThrough, plainSlots, toDataUrl } from '../../lib/studio/own';
import { OCCASIONS, guessOccasion, lookFrom, offer, rememberTemplate } from '../../lib/studio/templates';
import { Check, FilePick, SelectField, TextField, errorText } from './Fields';

const SHOWN = 6;
const LOOK = ['template', 'layout', 'art', 'pattern', 'effect', 'shape', 'paper', 'caps', 'align', 'place', 'shade', 'textScale', 'artStrength', 'bodyFont', 'font', 'seed', 'palette', 'slots', 'photoBox'];

export const occasionOf = (studio, brief) => brief.occasion || guessOccasion(studio.role, `${brief.title} ${brief.notes}`);
export const occasionName = (studio, brief) => OCCASIONS[studio.role].find(([id]) => id === occasionOf(studio, brief))?.[1] || '';
/** Designs for AI to choose from, without the ones this person used lately. */
export const choicesForAI = (studio, brief) => offer(studio.role, occasionOf(studio, brief), studio.user.id).slice(0, 8);
export const aboutDesigns = (choices) => choices.map(({ template: t }) => ({ id: t.id, about: `${t.label}, for ${t.fits.join(', ')}` }));

function Thumb({ design, ratio, fonts }) {
  const ref = useRef(null);
  useEffect(() => {
    const W = 260;
    ref.current.width = W;
    ref.current.height = Math.round(W / ratio);
    drawDesign(ref.current.getContext('2d'), W, ref.current.height, design, { t: 0.6 });
  }, [design, ratio, fonts]);
  return <canvas ref={ref} style={{ aspectRatio: ratio }} />;
}

/** Asks AI where the words go. Always gives places to work with, and says so when AI did not find them. */
export async function readOwn(media) {
  try {
    const { data } = await aiAPI.readTemplate(toDataUrl(media.el, { side: 1400, maxBytes: 2.5e6 }));
    return { slots: fromAI(data.slots), photoBox: data.photoBox, found: true };
  } catch (err) {
    return { slots: plainSlots(), photoBox: null, notice: `${errorText(err, 'AI could not read this design.')} You can drag each line to its place.` };
  }
}

/** `preview(look)` gives a design to draw with the person's own words. */
export default function Designs({ studio, brief, setBrief, look, own, ratio, preview, onPick, onOwn, letters, after }) {
  const [round, setRound] = useState(() => Date.now());
  const [from, setFrom] = useState(0);
  const [fonts, setFonts] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null);
  const [images, setImages] = useState({});
  const [name, setName] = useState('');
  const [sure, setSure] = useState('');
  const occasion = occasionOf(studio, brief);
  const all = useMemo(() => offer(studio.role, occasion, studio.user.id, round), [studio, occasion, round]);
  const shown = all.slice(from, from + SHOWN);
  const fitting = all.filter((x) => !occasion || x.template.fits.includes(occasion)).length;

  useEffect(() => { setFrom(0); }, [occasion]);
  const wanted = [...new Set([...shown.map((x) => x.template.look.font), ...(saved || []).map((t) => t.look.font).filter(Boolean)])].join();
  useEffect(() => {
    let current = true;
    loadFonts(wanted.split(','), letters + letters.toUpperCase()).then(() => { if (current) setFonts((n) => n + 1); });
    return () => { current = false; };
  }, [wanted, letters]);

  useEffect(() => {
    let current = true;
    const urls = [];
    aiAPI.templates().then(async ({ data }) => {
      if (!current) return;
      setSaved(data.templates);
      await Promise.all(data.templates.filter((t) => t.hasImage).map(async (t) => {
        const blob = await aiAPI.templateImage(t.id).then((r) => r.data, () => null);
        if (!blob || !current) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        setImages((old) => ({ ...old, [t.id]: { url, blob } }));
      }));
    }).catch(() => { if (current) setSaved([]); });
    return () => { current = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, []);

  const pick = (choice) => { rememberTemplate(studio.user.id, choice.template.id); onPick(lookFrom(choice)); };
  const upload = async ([file]) => {
    setBusy(true);
    try {
      const media = await readImage(file);
      onOwn(media, await readOwn(media));
    } catch (err) { toast.error(err.message); }
    setBusy(false);
  };
  const open = async (t) => {
    if (!t.hasImage) { onPick(t.look); return; }
    const blob = images[t.id]?.blob;
    if (!blob) { toast.error('This template is still loading. Please try again in a moment.'); return; }
    onOwn(await readImage(blob), { slots: t.look.slots, photoBox: t.look.photoBox, look: t.look });
  };
  const save = async () => {
    setBusy(true);
    try {
      const isOwn = look.layout === 'own' && own;
      const { data } = await aiAPI.saveTemplate({
        name, look: Object.fromEntries(LOOK.filter((k) => look[k] !== undefined).map((k) => [k, look[k]])),
        ...(isOwn ? { image: toDataUrl(own.el, { side: 1600, maxBytes: 1.4e6, clear: isSeeThrough(own.el) }) } : {}),
      });
      setSaved((old) => [data.template, ...(old || [])]);
      if (isOwn) setImages((old) => ({ ...old, [data.template.id]: { url: own.el.src, blob: own.blob } }));
      setName('');
      toast.success('Saved. Only you can see it.');
    } catch (err) { toast.error(errorText(err, err.message || 'The template could not be saved.')); }
    setBusy(false);
  };
  const remove = async (id) => {
    if (sure !== id) { setSure(id); return; }
    try { await aiAPI.deleteTemplate(id); setSaved((old) => old.filter((t) => t.id !== id)); } catch (err) { toast.error(errorText(err, 'The template could not be deleted.')); }
    setSure('');
  };

  return (
    <div className="studio__panel">
      <SelectField label="What is the occasion?" value={brief.occasion || ''} onChange={(value) => setBrief((b) => ({ ...b, occasion: value }))} options={[{ id: '', label: 'Any occasion' }, ...OCCASIONS[studio.role].map(([id, label]) => ({ id, label }))]} />
      <div className="studio__designs" style={{ '--ratio': ratio }}>
        {shown.map((x) => (
          <button key={`${x.template.id}-${round}`} type="button" aria-pressed={look.template === x.template.id && look.layout !== 'own'} onClick={() => pick(x)}>
            <Thumb design={preview(lookFrom(x))} ratio={ratio} fonts={fonts} />
            <span>{x.template.label}</span>
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-outline btn-full" onClick={() => { if (from + SHOWN < Math.max(fitting, SHOWN)) setFrom(from + SHOWN); else { setFrom(0); setRound(Date.now()); } }}><RefreshCw size={18} /> Show other designs</button>

      <hr />
      <div>
        <h3 className="studio__title">Use your own template</h3>
        <p className="studio__hint">Add a picture of your design, blank or with old words on it. AI finds where the words go and keeps the rest. The picture is sent to Google for this. Use a design you made or are allowed to use.</p>
      </div>
      <FilePick label={busy ? 'Reading your design' : own ? 'Use another template of mine' : 'Add my template'} accept="image/*" busy={busy} onFiles={upload} className="btn btn-primary btn-full" icon={Upload} />
      {after}

      <hr />
      <h3 className="studio__title">My saved templates</h3>
      {saved?.length > 0 ? (
        <div className="studio__designs" style={{ '--ratio': ratio }}>
          {saved.map((t) => (
            <div key={t.id}>
              <button type="button" aria-label={`Use ${t.name}`} onClick={() => open(t)}>
                {t.hasImage ? <span className="studio__own">{images[t.id] && <img src={images[t.id].url} alt="" />}</span> : <Thumb design={preview(t.look)} ratio={ratio} fonts={fonts} />}
                <span>{t.name}</span>
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onBlur={() => setSure('')} onClick={() => remove(t.id)}><Trash2 size={15} /> {sure === t.id ? 'Delete it?' : 'Delete'}</button>
            </div>
          ))}
        </div>
      ) : <p className="studio__hint" style={{ margin: 0 }}>{saved ? 'Save the design you are working on to use it again. Only you can see it.' : 'Loading'}</p>}
      <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ display: 'grid', gap: '0.75rem' }}>
        <TextField label="Name for this design" value={name} onChange={setName} maxLength={60} placeholder="Our family parties" />
        <button type="submit" className="btn btn-outline btn-full" disabled={busy || !name.trim()}>Save this design</button>
      </form>
    </div>
  );
}

/** Where a line sits on the person's own template. */
export function SlotFields({ slot, dx = 0, dy = 0, change }) {
  const [x, , w, h] = slot.box;
  const middle = x + w / 2;
  return (
    <>
      <div className="tool__pair">
        <SelectField label="Line up" value={slot.align} onChange={(align) => change({ align })} options={[{ id: 'left', label: 'Left' }, { id: 'center', label: 'Centre' }, { id: 'right', label: 'Right' }]} />
      </div>
      <div className="tool__pair">
        {[['Width', w, 2, 1], ['Height', h, 3, 0.6]].map(([label, value, at, max]) => (
          <div key={label}>
            <label className="form-label">{label}<input type="range" min={0.03} max={max} step={0.01} value={value} onChange={(e) => { const box = [...slot.box]; const next = Number(e.target.value); box[at] = next; if (at === 2) box[0] = slot.align === 'left' ? x : slot.align === 'right' ? x + w - next : middle - next / 2; else box[1] = slot.box[1] + (h - next) / 2; change({ box }); }} /></label>
          </div>
        ))}
      </div>
      <Check
        label="Cover the old words here" checked={slot.clean}
        onChange={(clean) => change({ clean, found: slot.words ? slot.found : clean ? [x + dx, slot.box[1] + dy, w, h] : undefined })}
      />
    </>
  );
}

/** Where the photo sits on the person's own template. */
export function PhotoBox({ box, change }) {
  const names = ['From the left', 'From the top', 'Width', 'Height'];
  return (
    <div className="tool__pair">
      {names.map((label, i) => <label key={label} className="form-label">{label}<input type="range" min={i < 2 ? 0 : 0.05} max={1} step={0.01} value={box[i]} onChange={(e) => change(box.map((v, k) => (k === i ? Number(e.target.value) : v)))} /></label>)}
    </div>
  );
}
