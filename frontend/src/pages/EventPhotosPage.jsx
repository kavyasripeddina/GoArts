// GoArts AI - Event photos in, a finished reel or poster out
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clapperboard, Image as ImageIcon, Loader2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Navbar, Footer } from '../components/shared';
import { PageHead } from '../components/Tool';
import { Check, FilePick, SelectField, StudioGate, TextField, WRITING_LANGUAGES, emptyBrief, errorText } from '../components/studio/Fields';
import { useStudio } from '../components/studio/useStudio';
import { loadDraft } from '../lib/studio/drafts';
import { readImage, release } from '../lib/studio/media';
import { makeFromPhotos } from '../lib/studio/quick';
import { OCCASIONS, guessOccasion } from '../lib/studio/templates';
import '../components/studio/studio.css';

const MOST = 10;
const HEAD = {
  customer: 'Add a few photos of your event and get a finished reel or poster to share.',
  artist: 'Add a few photos of your show and get a finished reel or poster that brings you the next one.',
  admin: 'Add a few photos of an event and get a finished reel or poster for GoArts.',
};
const ABOUT = { customer: 'Anu’s birthday, dinner and old songs at home', artist: 'Ghazal night at Lake Hall, 200 people', admin: 'College fest in Pune with three GoArts artists' };

function PhotosToResult({ studio }) {
  const navigate = useNavigate();
  const [photos, setPhotos] = useState([]);
  const [form, setForm] = useState(() => emptyBrief(studio));
  const [look, setLook] = useState(true);
  const [adding, setAdding] = useState(false);
  const [making, setMaking] = useState('');
  const [drafts, setDrafts] = useState([]);
  const all = useRef([]);
  all.current = photos;
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    Promise.all(['reel', 'poster'].map((kind) => loadDraft(`${kind}:${studio.user.id}`).then((d) => d && kind))).then((found) => setDrafts(found.filter(Boolean)));
    return () => all.current.forEach(release);
  }, [studio.user.id]);

  const add = async (files) => {
    setAdding(true);
    const room = MOST - photos.length;
    if (files.length > room) toast(`You can use up to ${MOST} photos, so the first ${room} were added.`);
    for (const f of files.slice(0, room)) {
      try { const photo = await readImage(f); setPhotos((old) => [...old, photo]); } catch (err) { toast.error(`${f.name}: ${err.message}`); }
    }
    setAdding(false);
  };
  const make = async (kind) => {
    setMaking(kind);
    try {
      const occasion = form.occasion || guessOccasion(studio.role, `${form.title} ${form.notes}`);
      const to = await makeFromPhotos({ kind, photos, details: { ...form, notes: form.title }, look: look && studio.aiReady, studio, occasion, occasionLabel: OCCASIONS[studio.role].find(([id]) => id === occasion)?.[1] || '' });
      navigate(to);
    } catch (err) {
      toast.error(errorText(err, err.message || 'This could not be made. Please try again.'));
      setMaking('');
    }
  };
  const ready = photos.length > 0 && !adding && !making;

  return (
    <div className="quick">
      <section aria-label="Your photos">
        <FilePick label={adding ? 'Opening your photos' : photos.length ? 'Add more photos' : 'Choose photos of the event'} accept="image/*" multiple busy={adding || Boolean(making) || photos.length >= MOST} onFiles={add} className={`btn btn-full ${photos.length ? 'btn-outline' : 'btn-hot btn-lg'}`} />
        {photos.length > 0 ? (
          <ul className="quick__photos">
            {photos.map((p, i) => (
              <li key={p.el.src}>
                <img src={p.el.src} alt={`Photo ${i + 1}`} />
                <button type="button" aria-label={`Remove photo ${i + 1}`} disabled={Boolean(making)} onClick={() => { release(p); setPhotos(photos.filter((x) => x !== p)); }}><X size={18} /></button>
              </li>
            ))}
          </ul>
        ) : <p className="studio__hint">3 to 8 photos work best, and you can add up to {MOST}. A poster shows up to 6.</p>}
      </section>

      <section className="studio__panel" aria-label="About the event">
        <TextField label="What was the event?" value={form.title} onChange={set('title')} placeholder={ABOUT[studio.role]} maxLength={120} />
        <div className="tool__pair">
          <TextField label="Date (optional)" type="date" value={form.date} onChange={set('date')} />
          <TextField label="Place (optional)" value={form.venue} onChange={set('venue')} placeholder="Lake Hall, Pune" maxLength={160} />
          <SelectField label="Occasion" value={form.occasion} onChange={set('occasion')} options={[{ id: '', label: 'Any occasion' }, ...OCCASIONS[studio.role].map(([id, label]) => ({ id, label }))]} />
          <SelectField label="Language" value={form.language} onChange={set('language')} options={WRITING_LANGUAGES} />
        </div>
        {studio.aiReady && (
          <div>
            <Check label="Let AI look at my photos" checked={look} onChange={setLook} />
            <small className="studio__hint" style={{ marginTop: 0 }}>It picks the order and writes words that fit. Small copies are sent to Google for this. Without it you get simple words.</small>
          </div>
        )}
        <div className="quick__make">
          {[['reel', 'Make a reel', Clapperboard], ['poster', 'Make a poster', ImageIcon]].map(([kind, label, Icon]) => (
            <button key={kind} type="button" className={`btn btn-lg ${kind === 'reel' ? 'btn-hot' : 'btn-primary'}`} disabled={!ready} onClick={() => make(kind)}>
              {making === kind ? <><Loader2 size={20} className="spin" /> Making it</> : <><Icon size={20} /> {label}</>}
            </button>
          ))}
        </div>
        {!photos.length && <small className="studio__hint" style={{ marginTop: '-0.6rem' }}>Add photos first.</small>}
        {drafts.length > 0 && <small className="studio__hint" style={{ marginTop: '-0.4rem' }}>The new one takes the place of the {drafts.join(' or ')} you were last working on.</small>}
      </section>
    </div>
  );
}

export default function EventPhotosPage() {
  const studio = useStudio();
  return (
    <>
      <Navbar />
      <main style={{ minHeight: '100vh' }}>
        <PageHead title="Event photos" text={HEAD[studio.role || 'customer']} />
        <div className="container">
          <StudioGate studio={studio} tool="Event photos" items={['A reel with your photos, moving words and music', 'A poster that shows up to 6 photos together', 'Words and order chosen by AI, and you can change all of it', 'Download it, or publish it on GoArts']}>
            <PhotosToResult studio={studio} />
          </StudioGate>
        </div>
      </main>
      <Footer />
    </>
  );
}
