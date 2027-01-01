// GoArts AI - Poster maker: AI writes the words, and everything on the poster can be changed
import { useEffect, useRef, useState } from 'react';
import { Download, Plus, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHead } from '../components/Tool';
import { Navbar, Footer } from '../components/shared';
import {
  AIPicture, Brief, Check, Choice, Colours, FilePick, FontField, PhotoPlace, RemoveButton, SelectField, Slider, StartAgain,
  StudioGate, TextField, dateInWords, emptyBrief, errorText,
} from '../components/studio/Fields';
import { useDrag } from '../components/studio/useDrag';
import { useStudio } from '../components/studio/useStudio';
import { aiAPI } from '../lib/api';
import { LAYOUTS, PATTERNS, drawDesign } from '../lib/studio/draw';
import { clearDraft, loadDraft, saveDraft } from '../lib/studio/drafts';
import { loadFonts } from '../lib/studio/fonts';
import { download, fileName, readImage, release } from '../lib/studio/media';
import '../components/studio/studio.css';

const SIZES = [
  { id: 'post', label: 'Instagram post (4:5)', w: 1080, h: 1350, shape: '3:4' },
  { id: 'story', label: 'Story or WhatsApp status (9:16)', w: 1080, h: 1920, shape: '9:16' },
  { id: 'square', label: 'Square (1:1)', w: 1080, h: 1080, shape: '1:1' },
  { id: 'print', label: 'A4 for printing', w: 2480, h: 3508, shape: '3:4' },
  { id: 'wide', label: 'Wide, for YouTube or a screen (16:9)', w: 1920, h: 1080, shape: '16:9' },
];
const LINES = { headline: 'Main words', second: 'Second line', tagline: 'Small line', when: 'Date and time', where: 'Place', action: 'Button', contact: 'Contact', extra: 'Extra line' };
const PANELS = [['brief', 'Write'], ['words', 'Words'], ['photo', 'Photo'], ['look', 'Look']];
const HEAD = {
  customer: 'Make an invitation or poster for your event, with your own words, photos and colours.',
  artist: 'Make a poster that gets you seen and booked, with your own words, photos and colours.',
  admin: 'Make posters for GoArts: invite artists, bring in customers or share news.',
};
const line = (kind, text = '') => ({ id: kind === 'extra' ? `extra-${Date.now()}` : kind, kind, text, show: true, scale: 1, font: '', color: '', dx: 0, dy: 0 });
const firstDesign = (studio) => ({
  size: 'post', layout: { customer: 'invite', artist: 'full', admin: 'words' }[studio.role], palette: studio.palettes[0],
  font: { customer: 'classic', artist: 'tall', admin: 'friendly' }[studio.role], pattern: { customer: 'rangoli', artist: 'lights', admin: 'confetti' }[studio.role],
  shade: 70, textScale: 1, caps: false, align: '', place: null, photoAt: { zoom: 1, x: 50, y: 50 }, logoCorner: 'right', logoScale: 1, pictureIdea: '',
  texts: [line('headline', { customer: 'You are invited', artist: 'Live in concert', admin: 'Live artists for your event' }[studio.role]), line('second', studio.role === 'artist' ? studio.startFrom[0]?.details.who : ''), line('tagline'), line('when'), line('where'), line('action'), line('contact')],
});

function PosterMaker({ studio }) {
  const key = `poster:${studio.user.id}`;
  const [brief, setBrief] = useState(() => emptyBrief(studio));
  const [design, setDesign] = useState(() => firstDesign(studio));
  const [photo, setPhoto] = useState(null);
  const [logo, setLogo] = useState(null);
  const [panel, setPanel] = useState('brief');
  const [picked, setPicked] = useState(null);
  const [writing, setWriting] = useState(false);
  const [notice, setNotice] = useState('');
  const [fontsReady, setFontsReady] = useState(0);
  const [ready, setReady] = useState(false);
  const canvasRef = useRef(null);
  const boxes = useRef([]);
  const size = SIZES.find((s) => s.id === design.size);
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
        const [p, l] = await Promise.all([draft.photo && readImage(draft.photo).catch(() => null), draft.logo && readImage(draft.logo).catch(() => null)]);
        if (!current) return;
        setPhoto(p || null);
        setLogo(l || null);
        setPanel('words');
      }
      setReady(true);
    });
    return () => { current = false; };
  }, [key]);
  useEffect(() => {
    if (!ready) return undefined;
    const timer = setTimeout(() => saveDraft(key, { design, brief, photo: photo?.blob, logo: logo?.blob }), 800);
    return () => clearTimeout(timer);
  }, [ready, key, design, brief, photo, logo]);

  const letters = design.texts.map((t) => t.text).join('');
  const fonts = [design.font, ...design.texts.map((t) => t.font).filter(Boolean)].join();
  useEffect(() => {
    let current = true;
    loadFonts(fonts.split(','), letters + letters.toUpperCase()).then(() => { if (current) setFontsReady((n) => n + 1); });
    return () => { current = false; };
  }, [fonts, letters]);

  const paint = (canvas, W, H) => {
    canvas.width = W;
    canvas.height = H;
    return drawDesign(canvas.getContext('2d'), W, H, {
      ...design, align: design.align || undefined, photo: photo && { el: photo.el, ...design.photoAt }, logo: logo && { el: logo.el, corner: design.logoCorner, scale: design.logoScale },
    }, { t: 0.6 });
  };
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const k = Math.min(1, 1080 / size.w);
      boxes.current = paint(canvasRef.current, Math.round(size.w * k), Math.round(size.h * k));
    });
    return () => cancelAnimationFrame(frame);
  }, [design, photo, logo, fontsReady, size]);

  const write = async () => {
    setWriting(true);
    try {
      const { data } = await aiAPI.generatePoster(brief);
      const c = data.concept;
      const words = {
        headline: c.headline, second: c.second, tagline: c.tagline, action: c.action,
        when: [dateInWords(brief.date), brief.time].filter(Boolean).join(', '), where: brief.venue, contact: brief.contact,
      };
      setDesign((d) => ({
        ...d,
        texts: d.texts.map((t) => (t.kind in words ? { ...t, text: words[t.kind], show: true } : t)),
        // Colours and layout come from the AI only when it really answered
        ...(data.aiWritten ? { palette: c.palette, layout: c.layout } : {}),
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
  const addPhoto = (media) => { swap(setPhoto, media); change({ photoAt: { zoom: 1, x: 50, y: 50 } }); };
  const choose = (setter) => async ([file]) => {
    try {
      const media = await readImage(file);
      if (setter === setPhoto) addPhoto(media); else swap(setter, media);
    } catch (err) { toast.error(err.message); }
  };

  const save = async (type) => {
    const canvas = document.createElement('canvas');
    await loadFonts(fonts.split(','), letters + letters.toUpperCase());
    paint(canvas, size.w, size.h);
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, type === 'jpg' ? 'image/jpeg' : 'image/png', 0.95); });
    if (!blob) { toast.error('The poster could not be saved. Try a smaller size.'); return; }
    download(blob, fileName(design.texts[0].text, type));
    toast.success('Poster saved to your downloads');
  };
  const startAgain = () => {
    clearDraft(key);
    setDesign(firstDesign(studio)); setBrief(emptyBrief(studio)); swap(setPhoto, null); swap(setLogo, null); setNotice(''); setPanel('brief');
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
      </section>

      <section className="studio__side" aria-label="Change your poster">
        <div className="studio__tabs" role="group" aria-label="What to change">{PANELS.map(([id, label]) => <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(id)}>{label}</button>)}</div>
        {notice && <p className="studio__notice" role="status">{notice}</p>}

        {panel === 'brief' && <Brief studio={studio} brief={brief} setBrief={setBrief} onWrite={write} writing={writing} button="Write my poster" onPhoto={addPhoto} />}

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
                    <div className="studio__row">
                      <label className="studio__check"><input type="color" value={t.color || design.palette[t.kind === 'second' || t.kind === 'action' ? 'accent' : 'text']} onChange={(e) => changeLine(t.id, { color: e.target.value })} /> Colour</label>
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
            {photo && <><PhotoPlace value={design.photoAt} onChange={(p) => change({ photoAt: { ...design.photoAt, ...p } })} /><RemoveButton label="Remove the photo" onClick={() => swap(setPhoto, null)} /></>}
            <AIPicture studio={studio} shape={size.shape} idea={design.pictureIdea} onPicture={addPhoto} />
            <hr />
            <FilePick label={logo ? 'Change the logo' : 'Add a logo'} accept="image/*" onFiles={choose(setLogo)} />
            {logo && (
              <>
                <div className="tool__pair">
                  <SelectField label="Corner" value={design.logoCorner} onChange={(logoCorner) => change({ logoCorner })} options={[{ id: 'left', label: 'Left' }, { id: 'right', label: 'Right' }]} />
                  <Slider label="Logo size" min={0.5} max={2.5} step={0.1} value={design.logoScale} onChange={(logoScale) => change({ logoScale })} show={(v) => `${Math.round(v * 100)}%`} />
                </div>
                <RemoveButton label="Remove the logo" onClick={() => swap(setLogo, null)} />
              </>
            )}
          </div>
        )}

        {panel === 'look' && (
          <div className="studio__panel">
            <SelectField label="Size" value={design.size} onChange={(s) => change({ size: s })} options={SIZES} />
            <Choice label="Layout" options={LAYOUTS} value={design.layout} onChange={(layout) => change({ layout, place: null, align: '' })} />
            <Colours palette={design.palette} palettes={studio.palettes} onChange={(palette) => change({ palette })} />
            <FontField value={design.font} onChange={(font) => change({ font })} />
            <Slider label="Size of all words" min={0.6} max={1.6} step={0.05} value={design.textScale} onChange={(textScale) => change({ textScale })} show={(v) => `${Math.round(v * 100)}%`} />
            <Choice label="Words sit" options={[{ id: null, label: 'As in the layout' }, { id: 0, label: 'Top' }, { id: 0.5, label: 'Middle' }, { id: 1, label: 'Bottom' }]} value={design.place} onChange={(place) => change({ place })} />
            <Choice label="Line up words" options={[{ id: '', label: 'As in the layout' }, { id: 'left', label: 'Left' }, { id: 'center', label: 'Centre' }, { id: 'right', label: 'Right' }]} value={design.align} onChange={(align) => change({ align })} />
            <Choice label="Pattern" options={PATTERNS} value={design.pattern} onChange={(pattern) => change({ pattern })} />
            {photo && ['full', 'words'].includes(design.layout) && <Slider label="Colour over the photo" min={0} max={100} value={design.shade} onChange={(shade) => change({ shade })} show={(v) => `${v}%`} />}
            <Check label="Main words in capitals" checked={design.caps} onChange={(caps) => change({ caps })} />
          </div>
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
          <StudioGate studio={studio} tool="The poster maker" items={['Words written by AI in 11 languages, and you can change every line', 'Your own photos, logo, colours and lettering', 'Six layouts, for Instagram, WhatsApp, YouTube and A4 printing']}>
            <PosterMaker studio={studio} />
          </StudioGate>
        </div>
      </main>
      <Footer />
    </>
  );
}
