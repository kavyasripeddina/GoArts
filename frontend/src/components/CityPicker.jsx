// GoArts AI - Reusable Custom or Preset City Picker
import { useState, useEffect } from 'react';
import { MapPin } from 'lucide-react';

export const DEFAULT_CITIES = [
  'Hyderabad', 'Bengaluru', 'Chennai', 'Mumbai', 'Delhi', 'Pune', 'Kolkata', 'Ahmedabad',
  'Jaipur', 'Kochi', 'Vijayawada', 'Visakhapatnam', 'Chandigarh', 'Goa', 'Lucknow', 'Surat',
];

export default function CityPicker({
  value = '',
  onChange,
  label = 'City',
  emptyLabel = 'Select your city',
  placeholder = 'Type your city or town (e.g. Tirupati, Madurai, Udaipur)',
  cities = DEFAULT_CITIES,
  showIcon = true,
  compact = false,
  selectStyle = {},
}) {
  const isKnownOrEmpty = !value || cities.includes(value);
  const [isCustom, setIsCustom] = useState(!isKnownOrEmpty);

  useEffect(() => {
    if (value && !cities.includes(value)) {
      setIsCustom(true);
    }
  }, [value, cities]);

  return (
    <div style={{ width: '100%' }}>
      {label !== null && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem', gap: '0.5rem' }}>
          <label className="form-label" style={{ margin: 0, fontSize: compact ? '0.78rem' : undefined }}>{label}</label>
          <button
            type="button"
            onClick={() => {
              const next = !isCustom;
              setIsCustom(next);
              if (!next && value && !cities.includes(value)) {
                onChange('');
              }
            }}
            style={{ background: 'transparent', border: 'none', color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', padding: 0, whiteSpace: 'nowrap' }}
          >
            {isCustom ? '← Select from list' : 'Type custom city'}
          </button>
        </div>
      )}

      {isCustom ? (
        <div>
          <div style={{ position: 'relative' }}>
            {showIcon && (
              <MapPin size={15} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
            )}
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: showIcon ? '2.35rem' : undefined, ...selectStyle }}
              placeholder={placeholder}
              value={value}
              onChange={(e) => onChange(e.target.value)}
            />
          </div>
          {label === null && (
            <button
              type="button"
              onClick={() => { setIsCustom(false); onChange(''); }}
              style={{ background: 'transparent', border: 'none', color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', padding: '0.2rem 0 0' }}
            >
              ← Choose from list
            </button>
          )}
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          {showIcon && (
            <MapPin size={15} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
          )}
          <select
            className="form-select"
            style={{ paddingLeft: showIcon ? '2.35rem' : undefined, ...selectStyle }}
            value={value}
            onChange={(e) => {
              if (e.target.value === '__custom__') {
                setIsCustom(true);
                onChange('');
              } else {
                onChange(e.target.value);
              }
            }}
          >
            <option value="">{emptyLabel}</option>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="__custom__">Custom / Other City (Type Your Own)...</option>
          </select>
        </div>
      )}
    </div>
  );
}
