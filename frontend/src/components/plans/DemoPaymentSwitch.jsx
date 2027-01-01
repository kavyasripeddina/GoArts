// GoArts AI - Admin turns practice payments on for a presentation, and sees when figures include them
import { useState } from 'react';
import toast from 'react-hot-toast';
import { adminAPI } from '../../lib/api';
import { formatINR } from '../../lib/utils';

export default function DemoPaymentSwitch({ demo, included, onChange }) {
  const [busy, setBusy] = useState(false);

  const change = async () => {
    setBusy(true);
    try {
      const { data } = await adminAPI.setDemoPayments(!demo.on);
      onChange(data);
      toast.success(data.on ? 'Demo payments are on.' : 'Demo payments are off.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not change demo payments.');
    } finally {
      setBusy(false);
    }
  };

  const until = demo.on && new Date(demo.until).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const text = demo.on
    ? `${included
      ? `The figures here include ${included.payments} demo payment${included.payments === 1 ? '' : 's'} worth ${formatINR(included.amount)}. They leave when you turn this off.`
      : 'Demo payments will show in these figures as they happen.'} Anyone using the site can pay this way until ${until}.`
    : `Customers can press Pay and it goes through with no real money, so you can show how booking works. Turns off by itself after ${demo.hours} hours.`;

  return (
    <section className="demo-switch" aria-label="Demo payments" style={{ background: 'var(--color-card)', border: `1px solid ${demo.on ? 'var(--color-warning)' : 'var(--color-border)'}`, borderRadius: 'var(--radius-lg)', padding: '0.9rem 1.25rem', marginBottom: '1.25rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ flex: '1 1 240px', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
        <strong style={{ color: 'var(--text-primary)' }}>Demo payments are {demo.on ? 'on' : 'off'}</strong><br />{text}
      </div>
      <button type="button" className={`btn btn-sm ${demo.on ? 'btn-secondary' : 'btn-primary'}`} disabled={busy} onClick={change}>
        {demo.on ? 'Turn off demo payments' : 'Turn on demo payments'}
      </button>
    </section>
  );
}
