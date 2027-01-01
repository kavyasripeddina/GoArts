// Tells the payer how checkout works in the current payment mode.
import { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle } from 'lucide-react';
import { paymentsAPI } from '../lib/api';
import { loadCheckoutScript } from '../lib/checkout';

export function usePaymentConfig() {
  const [config, setConfig] = useState(null);
  useEffect(() => {
    let live = true;
    const load = () => !document.hidden && paymentsAPI.config()
      .then(({ data }) => {
        if (!live) return;
        setConfig(data);
        if (data.mode === 'razorpay') loadCheckoutScript().catch(() => {});
      })
      .catch(() => live && setConfig((c) => c || { mode: 'error' }));
    load();
    // Payments can open or close while this page is already on screen.
    const timer = setInterval(load, 10000);
    document.addEventListener('visibilitychange', load);
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', load); };
  }, []);
  return config;
}

export const canPayOnline = (config) => ['razorpay', 'simulated'].includes(config?.mode);

export function CheckoutNotice({ config, canTransfer = false }) {
  if (!config) return null;
  const ready = config.mode === 'razorpay';
  const text = {
    razorpay: 'Pay by UPI, card, net banking or wallet in a secure Razorpay window. GoArts never sees your card or UPI details.',
    simulated: 'Demo mode: pressing Pay completes a practice payment straight away. No real money is charged.',
    unavailable: canTransfer
      ? 'Online card and UPI checkout is not open yet. You can pay for a plan by transfer, using the details shown when you choose one.'
      : 'Online payments are not open yet, so nothing can be charged. You will be able to pay here once they open. Please do not send money to anyone for this outside GoArts.',
    error: 'Payment options could not be loaded. Close this and try again.',
  }[config.mode];
  const color = ready ? 'var(--color-success)' : 'var(--color-warning)';
  const Icon = ready ? ShieldCheck : AlertTriangle;
  return (
    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', background: 'var(--color-surface)', border: `1px solid ${color}`, borderRadius: 'var(--radius-md)', padding: '0.85rem 1rem', fontSize: '0.82rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
      <Icon size={18} color={color} style={{ flexShrink: 0, marginTop: '1px' }} />
      <span>{text}{ready && config.testMode ? ' Test mode: no real money will be charged.' : ''}</span>
    </div>
  );
}
