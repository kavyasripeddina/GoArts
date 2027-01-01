// GoArts AI - Poster maker: AI writes the words, and everything on the poster can be changed
import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Plus, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHead } from '../components/Tool';
import Publish from '../components/posts/Publish';
import Designs, { PhotoBox, SlotFields, aboutDesigns, choicesForAI, occasionName } from '../components/studio/Designs';
import Look from '../components/studio/Look';
import { Navbar, Footer } from '../components/shared';
import {
  AIPicture, Brief, Check, FilePick, FontField, PhotoPlace, RemoveButton, SelectField, Slider, StartAgain,
  StudioGate, TextField, dateInWords, emptyBrief, errorText,
} from '../components/studio/Fields';
import { useDrag } from '../components/studio/useDrag';
import { useStudio } from '../components/studio/useStudio';
import { aiAPI } from '../lib/api';
import { drawDesign } from '../lib/studio/draw';
import { clearDraft, loadDraft, saveDraft } from '../lib/studio/drafts';
import { loadFonts } from '../lib/studio/fonts';
import { download, fileName, readImage, release } from '../lib/studio/media';
import { isSeeThrough, toDataUrl, withoutWords } from '../lib/studio/own';
import { STARTER, firstDesign, line } from '../lib/studio/starters';
import { lookFrom, offer, rememberTemplate } from '../lib/studio/templates';
import '../components/studio/studio.css';

const SIZES = [
  { id: 'post', label: 'Instagram post (4:5)', w: 1080, h: 1350, shape: '3:4' },
  { id: 'story', label: 'Story or WhatsApp status (9:16)', w: 1080, h: 1920, shape: '9:16' },
  { id: 'square', label: 'Square (1:1)', w: 1080, h: 1080, shape: '1:1' },
  { id: 'print', label: 'A4 for printing', w: 2480, h: 3508, shape: '3:4' },
  { id: 'wide', label: 'Wide, for YouTube or a screen (16:9)', w: 1920, h: 1080, shape: '16:9' },
];
const LINES = { headline: 'Main words', second: 'Second line', tagline: 'Small line', when: 'Date and time', where: 'Place', action: 'Button', contact: 'Contact', extra: 'Extra line' };
const LOGO_CORNERS = [{ id: 'left', label: 'Top left' }, { id: 'right', label: 'Top right' }, { id: 'bottom-left', label: 'Bottom left' }, { id: 'bottom-right', label: 'Bottom right' }];
const PANELS = [['design', 'Design'], ['brief', 'Write'], ['words', 'Words'], ['photo', 'Photo'], ['look', 'Look']];
const HEAD = {
  customer: 'Make an invitation or poster for your event, with your own words, photos and colours.',
  artist: 'Make a poster that gets you seen and booked, with your own words, photos and colours.',
  admin: 'Make posters for GoArts: invite artists, bring in customers or share news.',
};
/** Gives every place on the person's template a line, starting with the words that were there. */
function linesFor(slots, texts, starter) {
  const plain = texts.filter((t) => !t.id.startsWith('extra-t')).map((t) => {
    const slot = slots.find((s) => s.id === t.id);
    if (!slot) return t.kind === 'extra' ? t : { ...t, show: false };
    return { ...t, show: true, dx: 0, dy: 0, text: t.text && t.text !== starter ? t.text : slot.words || t.text };
  });
  return [...plain, ...slots.filter((s) => !plain.some((t) => t.id === s.id)).map((s) => ({ ...line('extra', s.words), id: s.id }))];
}
/** Back to a ready-made design: every line can be seen again. */
const plainLines = (texts) => texts.filter((t) => !t.id.startsWith('extra-t')).map((t) => ({ ...t, show: true, dx: 0, dy: 0, color: '' }));

function PosterMaker({ studio }) {
  const key = `poster:${studio.user.id}`;
  const [brief, setBrief] = useState(() => emptyBrief(studio));
  const [design, setDesign] = useState(() => firstDesign(studio));
  const [photo, setPhoto] = useState(null);
  const [more, setMore] = useState([]); // other photos that share the place: { el, blob, x, y }
  const [logo, setLogo] = useState(null);
  const [own, setOwn] = useState(null); // the person's own template
  const [panel, setPanel] = useState('design');
  const [picked, setPicked] = useState(null);
  const [writing, setWriting] = useState(false);
  const [notice, setNotice] = useState('');
  const [fontsReady, setFontsReady] = useState(0);
  const [ready, setReady] = useState(false);
  const canvasRef = useRef(null);
  const boxes = useRef([]);
  const size = useMemo(() => {
    if (design.size !== 'own' || !own) return SIZES.find((s) => s.id === design.size) || SIZES[0];
    const [w, h] = [own.el.naturalWidth, own.el.naturalHeight];
    const k = Math.max(1, 1600 / Math.max(w, h));
    return { id: 'own', w: Math.round(w * k), h: Math.round(h * k), shape: w > h * 1.15 ? '16:9' : h > w * 1.5 ? '9:16' : h > w * 1.1 ? '3:4' : '1:1' };
  }, [design.size, own]);
  const isOwn = design.layout === 'own' && Boolean(own);
  const covered = JSON.stringify((design.slots || []).map((s) => s.clean && (s.found || s.box)));
  const ownDesign = useMemo(() => (isOwn ? { el: withoutWords(own.el, design.slots), seeThrough: isSeeThrough(own.el) } : null), [isOwn, own, covered]);
  const change = (patch) => setDesign((d) => ({ ...d, ...patch }));
  const changeLine = (id, patch) => setDesign((d) => ({ ...d, texts: d.texts.map((t) => (t.id === id ? { ...t, ...(typeof patch === 'function' ? patch(t) : patch) } : t)) }));

  // Pick up where this person left off on this device
  useEffect(() => {
    let current = true;
    loadDraft(key).then(async (draft) => {
      if (!current) return;
      if (draft?.design) {
        setDesign(draft.design);
        setBrief((b) => ({ ...b, ...draft.brief }));
        const [p, l, o] = await Promise.all([draft.photo && readImage(draft.photo).catch(() => null), draft.logo && readImage(draft.logo).catch(() => null), draft.own && readImage(draft.own).catch(() => null)]);
        if (!current) return;
        const others = (await Promise.all((draft.more || []).map(async ({ blob, x, y }) => { const m = await readImage(blob).catch(() => null); return m && { ...m, x, y }; }))).filter(Boolean);
        if (!current) return;
        setMore(others);
        setNotice(draft.notice || '');
        setPhoto(p || null);
        setLogo(l || null);
        setOwn(o || null);
        if (!o && draft.design.layout === 'own') setDesign((d) => ({ ...d, ...lookFrom(offer(studio.role, '', studio.user.id)[0]), size: 'post', texts: plainLines(d.texts) }));
        setPanel('words');
      }
      setReady(true);
    });
    return () => { current = false; };
  }, [key]);
  useEffect(() => {
    if (!ready) return undefined;
    const timer = setTimeout(() => saveDraft(key, { design, brief, photo: photo?.blob, more: more.map(({ blob, x, y }) => ({ blob, x, y })), logo: logo?.blob, own: isOwn ? own.blob : null }), 800);
    return () => clearTimeout(timer);
  }, [ready, key, design, brief, photo, more, logo, own, isOwn]);

  const letters = design.texts.map((t) => t.text).join('');
  const fonts = [design.font, design.bodyFont, ...design.texts.map((t) => t.font), ...(isOwn ? design.slots.map((s) => s.font) : [])].filter(Boolean).join();
  useEffect(() => {
    let current = true;
    loadFonts(fonts.split(','), letters + letters.toUpperCase()).then(() => { if (current) setFontsReady((n) => n + 1); });
    return () => { current = false; };
  }, [fonts, letters]);

  const paint = (canvas, W, H) => {
    canvas.width = W;
    canvas.height = H;
    return drawDesign(canvas.getContext('2d'), W, H, withFiles(design), { t: 0.6 });
  };
  const withFiles = (d) => ({
      ...d, own: d.layout === 'own' ? ownDesign && { ...ownDesign, slots: d.slots, photoBox: d.photoBox } : null, photo: photo && { el: photo.el, more, ...design.photoAt }, logo: logo && { el: logo.el, corner: design.logoCorner, scale: design.logoScale },
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const k = Math.min(1, 1080 / size.w);
      boxes.current = paint(canvasRef.current, Math.round(size.w * k), Math.round(size.h * k));
    });
    return () => cancelAnimationFrame(frame);
  }, [design, photo, more, logo, ownDesign, fontsReady, size]);

  const write = async () => {
    setWriting(true);
    try {
      const choices = !isOwn && brief.fresh !== false ? choicesForAI(studio, brief) : [];
      const rooms = isOwn ? Object.fromEntries(design.slots.filter((s) => s.kind !== 'extra').map((s) => [s.kind, Math.max(s.words.length * 1.2, 16)])) : undefined;
      const { data } = await aiAPI.generatePoster({ ...brief, occasion: occasionName(studio, brief), templates: aboutDesigns(choices), rooms });
      const c = data.concept;
      const chosen = choices.find((x) => x.template.id === c.template) || choices[0];
      if (chosen) rememberTemplate(studio.user.id, chosen.template.id);
      const words = {
        headline: c.headline, second: c.second, tagline: c.tagline, action: c.action,
        when: [dateInWords(brief.date), brief.time].filter(Boolean).join(', '), where: brief.venue, contact: brief.contact,
      };
      setDesign((d) => ({
        ...d,
        texts: d.texts.map((t) => (t.kind in words ? { ...t, text: words[t.kind], show: !isOwn || d.slots.some((s) => s.id === t.id) } : t)),
        ...(chosen ? lookFrom(chosen) : {}),
        // Colours come from the AI only when the person asked for some
        ...(data.aiWritten && c.useColours && !isOwn ? { palette: c.palette } : {}),
        pictureIdea: c.pictureIdea,
      }));
      setNotice(data.aiWritten ? '' : data.notice);
      setPanel('words');
      if (window.innerWidth < 1024) canvasRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      toast.error(errorText(err, 'The poster could not be written. Please try again.'));
    } finally {
      setWriting(false);
    }
  };

  const swap = (setter, next) => setter((old) => { release(old); return next; });
  const addPhoto = (media) => {
    swap(setPhoto, media);
    setDesign((d) => ({ ...d, photoAt: { zoom: 1, x: 50, y: 50 }, ...(d.layout === 'own' && !d.photoBox ? { photoBox: [0.3, 0.3, 0.4, 0.3] } : {}) }));
  };
  const pickLook = (look) => setDesign((d) => ({ ...d, ...look, ...(d.layout === 'own' ? { texts: plainLines(d.texts), size: d.size === 'own' ? 'post' : d.size } : {}) }));
  const useOwn = (media, { slots, photoBox, notice: said, look, found }) => {
    setOwn(media);
    setDesign((d) => ({ ...d, effect: 'none', caps: false, textScale: 1, ...look, template: '', layout: 'own', size: 'own', slots, photoBox: photoBox || null, texts: linesFor(slots, d.texts, STARTER[studio.role]) }));
    setNotice(said || (found ? 'AI found the places for your words. The old words are still there, so change the date, place and the rest here, or go to Write and let AI help.' : ''));
    setPanel('words');
  };
  const MOST_PHOTOS = 6;
  const addPhotos = async (files) => {
    const opened = [];
    for (const f of files.slice(0, MOST_PHOTOS - more.length - (photo ? 1 : 0))) {
      try { opened.push({ ...await readImage(f), x: 50, y: 50 }); } catch (err) { toast.error(`${f.name}: ${err.message}`); }
    }
    if (!opened.length) return;
    if (!photo) addPhoto(opened.shift());
    setMore((old) => [...old, ...opened]);
  };
  const removePhoto = () => { const [next, ...rest] = more; swap(setPhoto, next || null); setMore(rest); change({ photoAt: { zoom: 1, x: next?.x ?? 50, y: next?.y ?? 50 } }); };
  const changeSlot = (id, patch) => setDesign((d) => ({ ...d, slots: d.slots.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const choose = (setter) => async ([file]) => {
    try {
      const media = await readImage(file);
      if (setter === setPhoto) addPhoto(media); else swap(setter, media);
    } catch (err) { toast.error(err.message); }
  };

  const render = async (k = 1) => {
    const canvas = document.createElement('canvas');
    await loadFonts(fonts.split(','), letters + letters.toUpperCase());
    paint(canvas, Math.round(size.w * k), Math.round(size.h * k));
    return canvas;
  };
  /** A copy small enough to show on GoArts. */
  const forGoArts = async () => ({ kind: 'poster', shape: size.w / size.h, picture: toDataUrl(await render(Math.min(1, 1200 / Math.max(size.w, size.h))), { side: 1200, maxBytes: 7e5 }) });
  const save = async (type) => {
    const canvas = await render();
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, type === 'jpg' ? 'image/jpeg' : 'image/png', 0.95); });
    if (!blob) { toast.error('The poster could not be saved. Try a smaller size.'); return; }
    download(blob, fileName(design.texts[0].text, type));
    toast.success('Poster saved to your downloads');
  };
  const startAgain = () => {
    clearDraft(key);
    setDesign(firstDesign(studio)); setBrief(emptyBrief(studio)); swap(setPhoto, null); more.forEach(release); setMore([]); swap(setLogo, null); swap(setOwn, null); setNotice(''); setPanel('design');
  };
  useDrag(canvasRef, boxes, {
    onPick: (id) => { setPicked(id); if (id) setPanel('words'); },
    onMove: (id, dx, dy) => changeLine(id, (t) => ({ dx: t.dx + dx, dy: t.dy + dy })),
  });
  const moved = design.texts.some((t) => t.dx || t.dy);

  return (
    <div className="studio">
      <section className="studio__view" aria-label="Your poster">
        <canvas ref={canvasRef} className="studio__canvas" style={{ aspectRatio: `${size.w} / ${size.h}`, '--shape': size.w / size.h }} role="img" aria-label={`Poster: ${design.texts.filter((t) => t.show && t.text).map((t) => t.text).join('. ')}`} />
        <p className="studio__hint">Drag any words to move them.{moved && <button type="button" onClick={() => setDesign((d) => ({ ...d, texts: d.texts.map((t) => ({ ...t, dx: 0, dy: 0 })) }))}><RotateCcw size={14} /> Put them back</button>}</p>
        <div className="studio__save">
          <button type="button" className="btn btn-hot" onClick={() => save('png')}><Download size={18} /> Download</button>
          <button type="button" className="btn btn-outline" onClick={() => save('jpg')}>Smaller file (JPG)</button>
          <StartAgain onConfirm={startAgain} />
        </div>
        <Publish title={design.texts.find((t) => t.id === 'headline')?.text} make={forGoArts} />
      </section>

      <section className="studio__side" aria-label="Change your poster">
        <div className="studio__tabs" role="group" aria-label="What to change">{PANELS.map(([id, label]) => <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(id)}>{label}</button>)}</div>
        {notice && <p className="studio__notice" role="status">{notice}</p>}

        {panel === 'design' && (
          <Designs
            studio={studio} brief={brief} setBrief={setBrief} look={design} own={isOwn ? own : null} ratio={size.w / size.h} letters={letters}
            preview={(look) => withFiles({ ...design, ...look, texts: design.layout === 'own' ? plainLines(design.texts) : design.texts })} onPick={pickLook} onOwn={useOwn}
          />
        )}
        {panel === 'brief' && <Brief ownTemplate={isOwn} studio={studio} brief={brief} setBrief={setBrief} onWrite={write} writing={writing} button="Write my poster" onPhoto={addPhoto} />}

        {panel === 'words' && (
          <div className="studio__panel">
            {design.texts.map((t) => (
              <div key={t.id} className={`studio__line${picked === t.id ? ' is-picked' : ''}`}>
                <TextField label={LINES[t.kind]} rows={t.kind === 'headline' || t.kind === 'extra' ? 2 : undefined} maxLength={300} value={t.text} onChange={(text) => changeLine(t.id, { text })} onFocus={() => setPicked(t.id)} />
                {picked === t.id && (
                  <>
                    <div className="tool__pair">
                      <Slider label="Size" min={0.5} max={2} step={0.05} value={t.scale} onChange={(scale) => changeLine(t.id, { scale })} show={(v) => `${Math.round(v * 100)}%`} />
                      <FontField value={t.font} onChange={(font) => changeLine(t.id, { font })} other={{ id: '', label: 'Same as the poster' }} />
                    </div>
                    <Slider label="Turn" min={-45} max={45} value={t.turn || 0} onChange={(turn) => changeLine(t.id, { turn })} show={(v) => `${v}°`} />
                    {isOwn && design.slots.some((s) => s.id === t.id) && <SlotFields dx={t.dx} dy={t.dy} slot={design.slots.find((s) => s.id === t.id)} change={(patch) => changeSlot(t.id, patch)} />}
                    <div className="studio__row">
                      <label className="studio__check"><input type="color" value={t.color || (isOwn && design.slots.find((s) => s.id === t.id)?.color) || design.palette[t.kind === 'second' || t.kind === 'action' ? 'accent' : 'text']} onChange={(e) => changeLine(t.id, { color: e.target.value })} /> Colour</label>
                      {t.color && <button type="button" className="btn btn-ghost btn-sm" onClick={() => changeLine(t.id, { color: '' })}>Use poster colour</button>}
                      <Check label="Show" checked={t.show} onChange={(show) => changeLine(t.id, { show })} />
                      {t.kind === 'extra' && <RemoveButton label="Remove" onClick={() => change({ texts: design.texts.filter((x) => x.id !== t.id) })} />}
                    </div>
                  </>
                )}
              </div>
            ))}
            {design.texts.length < 15 && <button type="button" className="btn btn-outline btn-full" onClick={() => { const extra = line('extra', 'New line'); change({ texts: [...design.texts, extra] }); setPicked(extra.id); }}><Plus size={18} /> Add a line</button>}
          </div>
        )}

        {panel === 'photo' && (
          <div className="studio__panel">
            <FilePick label={photo ? 'Change the photo' : 'Add your photo'} accept="image/*" onFiles={choose(setPhoto)} />
            {photo && <><PhotoPlace value={design.photoAt} onChange={(p) => change({ photoAt: { ...design.photoAt, ...p } })} />{isOwn && design.photoBox && !ownDesign.seeThrough && <PhotoBox box={design.photoBox} change={(photoBox) => change({ photoBox })} />}<RemoveButton label="Remove this photo" onClick={removePhoto} /></>}
            {photo && more.length + 1 < MOST_PHOTOS && <FilePick label="Add more photos beside it" accept="image/*" multiple onFiles={addPhotos} />}
            {more.length > 0 && (
              <ul className="studio__photos">
                {more.map((m, i) => (
                  <li key={m.el.src}>
                    <img src={m.el.src} alt={`Photo ${i + 2}`} />
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => { release(m); setMore(more.filter((x) => x !== m)); }}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
            <AIPicture studio={studio} shape={size.shape} idea={design.pictureIdea} onPicture={addPhoto} />
            <hr />
            <FilePick label={logo ? 'Change the logo' : 'Add a logo'} accept="image/*" onFiles={choose(setLogo)} />
            {logo && (
              <>
                <div className="tool__pair">
                  <SelectField label="Corner" value={design.logoCorner} onChange={(logoCorner) => change({ logoCorner })} options={LOGO_CORNERS} />
                  <Slider label="Logo size" min={0.5} max={2.5} step={0.1} value={design.logoScale} onChange={(logoScale) => change({ logoScale })} show={(v) => `${Math.round(v * 100)}%`} />
                </div>
                <RemoveButton label="Remove the logo" onClick={() => swap(setLogo, null)} />
              </>
            )}
          </div>
        )}

        {panel === 'look' && (
          <Look look={design} change={change} studio={studio} hasPhoto={Boolean(photo)}>
            <SelectField label="Size" value={size.id} onChange={(id) => change({ size: id })} options={isOwn ? [{ id: 'own', label: 'Same as my template' }, ...SIZES] : SIZES} />
          </Look>
        )}
      </section>
    </div>
  );
}

export default function AIPosterCreatorPage() {
  const studio = useStudio();
  return (
    <>
      <Navbar />
      <main style={{ minHeight: '100vh' }}>
        <PageHead title="Poster maker" text={HEAD[studio.role || 'customer']} />
        <div className="container">
          <StudioGate studio={studio} tool="The poster maker" items={['Words written by AI in 11 languages, and you can change every line', 'Designs for every occasion, or your own template', 'Your own photos, logo, colours and lettering', 'Sizes for Instagram, WhatsApp, YouTube and A4 printing']}>
            <PosterMaker studio={studio} />
          </StudioGate>
        </div>
      </main>
      <Footer />
    </>
  );
}
