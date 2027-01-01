// A customer posts an event for artists to pitch for
import { useState } from 'react';
import toast from 'react-hot-toast';
import { eventsAPI } from '../../lib/api';
import CityPicker from '../CityPicker';
import { GigModal } from './GigModal';
import { GIG_CATEGORIES, parseAmount, todayInIndia } from './gigUtils';

export default function PostGigModal({ defaultCity, onClose, onSuccess }) {
  const [form, setForm] = useState({
    title: '', category: 'Singer', eventDate: '', city: defaultCity || 'Hyderabad', venue: '',
    budget: '', audienceSize: '', duration: '3', description: '',
  });
  const [customCategory, setCustomCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }));
  const category = form.category === '__custom__' ? customCategory.trim() : form.category;

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const budget = parseAmount(form.budget);
    if (!form.title.trim()) return toast.error('Please enter an event title.');
    if (!category) return toast.error('Please enter the type of performer you need.');
    if (!form.eventDate) return toast.error('Please choose the event date.');
    if (form.eventDate < todayInIndia()) return toast.error('Please choose a date that has not passed.');
    if (!form.city.trim()) return toast.error('Please enter the city.');
    if (!budget) return toast.error('Please enter your budget as a number, such as 50000.');

    setSaving(true);
    try {
      const { data } = await eventsAPI.create({ ...form, city: form.city.trim(), category, budget });
      onSuccess(data.event);
    } catch (err) {
      toast.error(err.response?.data?.error || 'The gig could not be posted. Please try again.');
      setSaving(false);
    }
  };

  return (
    <GigModal
      title="Post an event gig"
      subtitle="Artists see this and send you their quotes"
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Posting...' : 'Post gig'}</button>
        </>
      }
    >
      <div className="gig-form">
        <div className="form-group">
          <label className="form-label" htmlFor="gig-title">What do you need? *</label>
          <input id="gig-title" className="form-input" maxLength={150} placeholder="e.g. Singer for a wedding sangeet" value={form.title} onChange={set('title')} />
        </div>
        <div className="gig-fields">
          <div className="form-group">
            <label className="form-label" htmlFor="gig-category">Performer *</label>
            <select id="gig-category" className="form-select" value={form.category} onChange={set('category')}>
              {GIG_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              <option value="__custom__">Something else</option>
            </select>
            {form.category === '__custom__' && (
              <input className="form-input" aria-label="Type of performer" maxLength={60} placeholder="e.g. Magician, Anchor" value={customCategory} onChange={(e) => setCustomCategory(e.target.value)} />
            )}
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="gig-date">Event date *</label>
            <input id="gig-date" className="form-input" type="date" min={todayInIndia()} value={form.eventDate} onChange={set('eventDate')} />
          </div>
        </div>
        <CityPicker label="City *" value={form.city} onChange={(city) => setForm((p) => ({ ...p, city }))} />
        <div className="gig-fields">
          <div className="form-group">
            <label className="form-label" htmlFor="gig-venue">Venue</label>
            <input id="gig-venue" className="form-input" maxLength={200} placeholder="e.g. Novotel HICC" value={form.venue} onChange={set('venue')} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="gig-budget">Your budget (₹) *</label>
            <input id="gig-budget" className="form-input" inputMode="numeric" placeholder="e.g. 50000" value={form.budget} onChange={set('budget')} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="gig-audience">Guests expected</label>
            <input id="gig-audience" className="form-input" inputMode="numeric" placeholder="e.g. 300" value={form.audienceSize} onChange={set('audienceSize')} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="gig-duration">Hours</label>
            <input id="gig-duration" className="form-input" inputMode="numeric" value={form.duration} onChange={set('duration')} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="gig-description">Details for the artist</label>
          <textarea id="gig-description" className="form-textarea" rows={3} maxLength={2000} placeholder="Language, songs, sound system, timings..." value={form.description} onChange={set('description')} />
        </div>
      </div>
    </GigModal>
  );
}
