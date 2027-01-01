// GoArts AI - Tells the person that a demo payment went through
import { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { CheckCircle } from 'lucide-react';
import { formatINR } from '../lib/utils';
import { showReceipt } from './PaymentReceipt';

function PaymentDone({ amount, description, isBooking, paymentId, onClose }) {
  const button = useRef(null);
  useEffect(() => {
    button.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 10050, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <div role="dialog" aria-modal="true" aria-labelledby="payment-done-title" style={{ background: 'var(--color-card)', color: 'var(--text-primary)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '380px', padding: '1.75rem 1.5rem', textAlign: 'center' }}>
        <CheckCircle size={44} color="var(--color-success)" style={{ margin: '0 auto 0.75rem' }} />
        <h3 id="payment-done-title" style={{ margin: 0, fontSize: '1.3rem' }}>Payment done</h3>
        <div style={{ fontSize: '1.8rem', fontWeight: 700, margin: '0.5rem 0 0.25rem' }}>{formatINR(amount)}</div>
        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{description}</p>
        {isBooking && <p style={{ margin: '0.5rem 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>The artist can see it in their account now.</p>}
        <p style={{ margin: '0.9rem 0 1.25rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-warning)' }}>Demo payment, no real money was charged.</p>
        <button ref={button} type="button" className="btn btn-primary btn-full" onClick={onClose}>Done</button>
        {paymentId && <button type="button" className="btn btn-secondary btn-full" style={{ marginTop: '0.6rem' }} onClick={() => { onClose(); showReceipt(paymentId); }}>View receipt</button>}
      </div>
    </div>
  );
}

export function showPaymentDone(amount, description, isBooking, paymentId) {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const close = () => { root.unmount(); host.remove(); };
  root.render(<PaymentDone amount={amount} description={description} isBooking={isBooking} paymentId={paymentId} onClose={close} />);
}
