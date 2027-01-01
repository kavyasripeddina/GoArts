// GoArts AI - Practice payment window for presentations. Asks for no card or UPI details.
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { formatINR } from '../lib/utils';

const METHODS = ['UPI', 'Card', 'Net banking'];

function DemoCheckout({ amount, description, onDone }) {
  const [method, setMethod] = useState(METHODS[0]);
  const box = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onDone(false);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, [onDone]);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 10050, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="demo-pay-title" style={{ outline: 'none', background: 'var(--color-card)', color: 'var(--text-primary)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '400px', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ background: 'var(--color-warning)', color: '#fff', fontWeight: 700, fontSize: '0.85rem', padding: '0.6rem 1.25rem' }}>Demo payment. No real money is charged.</div>
        <div style={{ padding: '1.25rem' }}>
          <h3 id="demo-pay-title" style={{ margin: 0, fontSize: '1.1rem' }}>GoArts</h3>
          <p style={{ margin: '0.2rem 0 0.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{description}</p>
          <div style={{ fontSize: '1.8rem', fontWeight: 700, marginBottom: '1rem' }}>{formatINR(amount)}</div>
          <fieldset style={{ border: 0, padding: 0, margin: '0 0 1.25rem', display: 'grid', gap: '0.5rem' }}>
            <legend className="form-label">Pay with</legend>
            {METHODS.map((m) => (
              <label key={m} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.7rem 0.9rem', border: `1px solid ${method === m ? 'var(--accent)' : 'var(--color-border)'}`, borderRadius: 'var(--radius-md)', cursor: 'pointer', fontSize: '0.9rem' }}>
                <input type="radio" name="demo-method" checked={method === m} onChange={() => setMethod(m)} /> {m}
              </label>
            ))}
          </fieldset>
          <button type="button" className="btn btn-primary btn-full" onClick={() => onDone(true)}>Complete demo payment</button>
          <button type="button" className="btn btn-secondary btn-full" style={{ marginTop: '0.6rem' }} onClick={() => onDone(false)}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

/** Resolves true when the person completes the practice payment, false when they cancel. */
export function openDemoCheckout(amount, description) {
  return new Promise((resolve) => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    const done = (paid) => { root.unmount(); host.remove(); resolve(paid); };
    root.render(<DemoCheckout amount={amount} description={description} onDone={done} />);
  });
}
