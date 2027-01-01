// GoArts AI - An artist's show plan: songs, stage needs and a running order for one gig
import { useState } from 'react';
import { Copy } from 'lucide-react';
import { AINotice, PickOrType, ToolEmpty, ToolLoading } from './Tool';
import { WRITING_LANGUAGES, errorText } from './studio/Fields';
import { aiAPI } from '../lib/api';
import { useAccess } from '../context/accessContextCore';
import { copyText } from '../lib/utils';
import toast from 'react-hot-toast';

const GIG_TYPES = ['Wedding Sangeet', 'College Festival Headline', 'Corporate Annual Gala', 'Club / Lounge Night', 'Concert & Arena Tour', 'Private VIP Anniversary'];
const MOODS = [
  ['High Energy & Dance', 'High energy, dancing'],
  ['Romantic, Soulful & Acoustic', 'Romantic and soulful'],
  ['Euphoric EDM & Drop Festival', 'EDM festival'],
  ['Sufi, Retro & Ghazal Fusion', 'Sufi, retro and ghazal'],
  ['Corporate Sophisticated & Upbeat', 'Corporate, light and upbeat'],
];
const VENUES = ['Outdoor Banquet Lawn', 'Indoor Auditorium / Hall', 'Stadium / Open-Air Arena', 'Rooftop Lounge / Club', 'Intimate Acoustic Stage'];

const asText = (plan) => [
  `Show plan: ${plan.eventType}, ${plan.durationMinutes} minutes`,
  ['SONGS AND PARTS', plan.songs.map((x, i) => `${i + 1}. ${x.title} (${x.minutes} min). ${x.cue}`)],
  ['STAGE AND SOUND', plan.stageNeeds], ['GREEN ROOM', plan.comfort],
  ['RUNNING ORDER', plan.runningOrder.map((x) => `${x.time}: ${x.task}`)], ['WITH THE CROWD', plan.crowdIdeas],
].map((part) => (typeof part === 'string' ? part : `${part[0]}\n${part[1].join('\n')}`)).join('\n\n');

const Lines = ({ title, items }) => (items?.length > 0 ? <section className="tool__part"><h3>{title}</h3><ul className="rows">{items.map((x) => <li key={x}>{x}</li>)}</ul></section> : null);

export default function GigPlanner() {
  const [form, setForm] = useState({
    eventType: GIG_TYPES[0], durationMinutes: 90, audienceVibe: MOODS[0][0], genre: '', venueType: VENUES[0], specialRequests: '', language: '', lineup: '', mustPlay: '', avoid: '',
  });
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const field = (key) => ({ value: form[key], onChange: (e) => set(key)(e.target.value) });

  const { requireAccess } = useAccess();
  const generate = async (e) => {
    e.preventDefault();
    if (!requireAccess('plan shows with AI')) return;
    setLoading(true);
    try {
      const { data } = await aiAPI.gigPrep({ ...form, durationMinutes: Number(form.durationMinutes), eventType: form.eventType.trim() || 'Live Event' });
      setPlan({ ...data.plan, notice: data.notice });
    } catch (err) {
      toast.error(errorText(err, 'Could not make the show plan.'));
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="tool tool--nested">
      <form className="tool__form" onSubmit={generate}>
        <PickOrType label="Event" options={GIG_TYPES} value={form.eventType} onChange={set('eventType')} placeholder="Haldi afternoon, alumni night" />
        <div className="tool__pair">
          <div>
            <label className="form-label" htmlFor="gig-minutes">Minutes on stage</label>
            <input id="gig-minutes" type="number" min="15" max="300" className="form-input" {...field('durationMinutes')} />
          </div>
          <div>
            <label className="form-label" htmlFor="gig-mood">Mood</label>
            <select id="gig-mood" className="form-input" {...field('audienceVibe')}>{MOODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          </div>
        </div>
        <div>
          <label className="form-label" htmlFor="gig-style">Your music or act</label>
          <input id="gig-style" className="form-input" required placeholder="Bollywood hits, stand-up, folk dance" {...field('genre')} />
        </div>
        <div className="tool__pair">
          <div>
            <label className="form-label" htmlFor="gig-lineup">Who is on stage</label>
            <input id="gig-lineup" className="form-input" placeholder="Singer, keyboard, tabla" {...field('lineup')} />
          </div>
          <div>
            <label className="form-label" htmlFor="gig-language">Language</label>
            <select id="gig-language" className="form-input" {...field('language')}><option value="">Any</option>{WRITING_LANGUAGES.map((l) => <option key={l}>{l}</option>)}</select>
          </div>
        </div>
        <PickOrType label="Venue" options={VENUES} value={form.venueType} onChange={set('venueType')} placeholder="Beach, college ground" />
        <div>
          <label className="form-label" htmlFor="gig-must">Songs or parts you must include (optional)</label>
          <textarea id="gig-must" rows={2} className="form-input" {...field('mustPlay')} />
        </div>
        <div>
          <label className="form-label" htmlFor="gig-avoid">Leave out (optional)</label>
          <input id="gig-avoid" className="form-input" placeholder="Sad songs" {...field('avoid')} />
        </div>
        <div>
          <label className="form-label" htmlFor="gig-notes">Anything the customer asked for (optional)</label>
          <textarea id="gig-notes" rows={2} className="form-input" placeholder="A song for the couple's entry" {...field('specialRequests')} />
        </div>
        <button type="submit" disabled={loading} className="btn btn-hot btn-full">{loading ? 'Making your plan' : 'Make my show plan'}</button>
      </form>

      <div aria-live="polite">
        {loading ? <ToolLoading jump text="Making your show plan" /> : !plan ? (
          <ToolEmpty items={['A song order that builds the energy', 'A stage and sound list to send the organiser', 'A running order, from sound check to the last song', 'Ideas for getting the crowd involved']} />
        ) : (
          <>
            <AINotice text={plan.notice} />
            <div className="tool__head">
              <div><h2>Your show plan</h2><p>{plan.eventType}, {plan.durationMinutes} minutes</p></div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => copyText(asText(plan))}><Copy size={16} /> Copy the plan</button>
            </div>
            <section className="tool__part">
              <h3>Songs and parts</h3>
              <ol className="rows">
                {plan.songs.map((song, i) => (
                  <li key={song.title + i}>
                    <span><b>{i + 1}. {song.title}</b><small>{song.cue}</small></span>
                    <span style={{ textAlign: 'right', flexShrink: 0 }}>{song.minutes} min<small>{song.energy} energy</small></span>
                  </li>
                ))}
              </ol>
            </section>
            <div className="tool__cols">
              <Lines title="Stage and sound" items={plan.stageNeeds} />
              <section className="tool__part">
                <h3>Running order</h3>
                <ul className="rows rows--time">{plan.runningOrder.map((t) => <li key={t.time + t.task}><strong>{t.time}</strong><span>{t.task}</span></li>)}</ul>
              </section>
              <Lines title="Green room" items={plan.comfort} />
              <Lines title="With the crowd" items={plan.crowdIdeas} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
