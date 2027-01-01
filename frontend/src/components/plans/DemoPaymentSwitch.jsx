// GoArts AI - Admin turns practice payments on for a presentation
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { adminAPI } from '../../lib/api';

export default function DemoPaymentSwitch({ onChange }) {
  const [demo, setDemo] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    adminAPI.demoPayments().then(({ data }) => setDemo(data)).catch(() => toast.error('Failed to load the demo payment setting.'));
  }, []);
  if (!demo) return null;

  const change = async () => {
    setBusy(true);
    try {
      const { data } = await adminAPI.setDemoPayments(!demo.on);
      setDemo(data);
      onChange?.();
      toast.success(data.on ? 'Demo payments are on.' : 'Demo payments are off.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not change demo payments.');
    } finally {
      setBusy(false);
    }
  };

  const text = !demo.available
    ? 'Not available here, because Razorpay or a test setup is already handling payments.'
    : demo.on
      ? `On until ${new Date(demo.until).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}, then off by itself. Everyone who uses the site can make practice payments until then.`
      : `Off. For presentations: people can practise paying for bookings and plans, and no real money moves. It turns off by itself after ${demo.hours} hours.`;

  return (
    <div style={{ borderTop: '1px solid var(--color-border)', marginTop: '1.1rem', paddingTop: '1rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ flex: '1 1 240px', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
        <strong style={{ color: 'var(--text-primary)' }}>Demo payments</strong><br />{text}
      </div>
      {demo.available && (
        <button type="button" className={`btn btn-sm ${demo.on ? 'btn-secondary' : 'btn-primary'}`} disabled={busy} onClick={change}>
          {demo.on ? 'Turn off demo payments' : 'Turn on demo payments'}
        </button>
      )}
    </div>
  );
}
