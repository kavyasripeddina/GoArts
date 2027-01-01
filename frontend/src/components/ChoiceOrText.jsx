// GoArts AI - A dropdown of common choices that also accepts a typed answer
import { useEffect, useId, useState } from 'react';

const OTHER = '__other__';

export default function ChoiceOrText({ label, value, options, anyLabel, placeholder, onChange }) {
  const id = useId();
  const [typing, setTyping] = useState(Boolean(value) && !options.includes(value));

  // Follows filters cleared or chosen elsewhere on the page
  useEffect(() => {
    if (value) setTyping((current) => current || !options.includes(value));
  }, [value, options]);

  const choose = (next) => {
    setTyping(next === OTHER);
    onChange(next === OTHER ? '' : next);
  };

  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      <select id={id} className="form-select" value={typing ? OTHER : value} onChange={(e) => choose(e.target.value)}>
        <option value="">{anyLabel}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
        <option value={OTHER}>Other (type it)</option>
      </select>
      {typing && (
        <input className="form-input" type="text" aria-label={`${label}, typed`} placeholder={placeholder} value={value} autoFocus onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}
