// GoArts AI - An artist's show plan: songs, stage needs and a running order for one gig
import { useState } from 'react';
import { Copy } from 'lucide-react';
import { PickOrType, ToolEmpty, ToolLoading } from './Tool';
import { aiAPI } from '../lib/api';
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

const asText = (plan) => `Show plan: ${plan.eventType}, ${plan.durationMinutes} minutes
Style: ${plan.genre} | Mood: ${plan.audienceVibe} | Venue: ${plan.venueType}

SONGS
${plan.curatedSetlist?.map((s) => `${s.order}. ${s.title} (${s.duration}), ${s.tempo}. ${s.cue}`).join('\n')}

STAGE AND SOUND
${plan.stageRider?.audioChannels?.join('\n')}
Monitors: ${plan.stageRider?.monitoring}
Power and stage: ${plan.stageRider?.powerAndStaging}
Green room: ${plan.stageRider?.greenRoomHospitality}

RUNNING ORDER
${plan.runOfShowTimeline?.map((t) => `${t.time}: ${t.task}`).join('\n')}

WITH THE CROWD
${plan.crowdEngagementTips?.map((tip) => `- ${tip}`).join('\n')}`;

export default function GigPlanner() {
  const [form, setForm] = useState({
    eventType: GIG_TYPES[0], durationMinutes: 90, audienceVibe: MOODS[0][0], genre: 'Tollywood & Bollywood Live Hits', venueType: VENUES[0], specialRequests: '',
  });
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const field = (key) => ({ value: form[key], onChange: (e) => set(key)(e.target.value) });

  const generate = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await aiAPI.gigPrep({ ...form, durationMinutes: Number(form.durationMinutes), eventType: form.eventType.trim() || 'Live Event' });
      setPlan(data.plan);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not make the show plan.');
    } finally {
      setLoading(false);
    }
  };

  const copy = () => navigator.clipboard.writeText(asText(plan)).then(() => toast.success('Show plan copied'), () => toast.error('Could not copy the plan.'));
  const rider = plan?.stageRider || {};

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
          <input id="gig-style" className="form-input" placeholder="Bollywood hits, rock, Sufi" {...field('genre')} />
        </div>
        <PickOrType label="Venue" options={VENUES} value={form.venueType} onChange={set('venueType')} placeholder="Beach, college ground" />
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
            <div className="tool__head">
              <div><h2>Your show plan</h2><p>{plan.eventType}, {plan.durationMinutes} minutes</p></div>
              <button type="button" className="btn btn-outline btn-sm" onClick={copy}><Copy size={16} /> Copy the plan</button>
            </div>
            <section className="tool__part">
              <h3>Songs</h3>
              <ol className="rows">
                {plan.curatedSetlist?.map((song) => (
                  <li key={song.order}>
                    <span><b>{song.order}. {song.title}</b><small>{song.cue}</small></span>
                    <span style={{ textAlign: 'right' }}>{song.duration}<small>{[song.tempo, song.energy && `${song.energy} energy`].filter(Boolean).join(', ')}</small></span>
                  </li>
                ))}
              </ol>
            </section>
            <div className="tool__cols">
              <section className="tool__part">
                <h3>Sound channels</h3>
                <ul className="rows">{rider.audioChannels?.map((channel) => <li key={channel}>{channel}</li>)}</ul>
              </section>
              <section className="tool__part">
                <h3>Stage and comfort</h3>
                <ul className="rows rows--time">
                  <li><strong>Monitors</strong><span>{rider.monitoring}</span></li>
                  <li><strong>Power, stage</strong><span>{rider.powerAndStaging}</span></li>
                  <li><strong>Green room</strong><span>{rider.greenRoomHospitality}</span></li>
                </ul>
              </section>
              <section className="tool__part">
                <h3>Running order</h3>
                <ul className="rows rows--time">{plan.runOfShowTimeline?.map((t) => <li key={t.time + t.task}><strong>{t.time}</strong><span>{t.task}</span></li>)}</ul>
              </section>
              {plan.crowdEngagementTips?.length > 0 && (
                <section className="tool__part">
                  <h3>With the crowd</h3>
                  <ul className="rows">{plan.crowdEngagementTips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
                </section>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
