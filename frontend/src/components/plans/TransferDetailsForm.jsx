// GoArts AI - Admin enters the UPI ID and bank account that members may pay into
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { adminAPI, paymentsAPI } from '../../lib/api';
import DemoPaymentSwitch from './DemoPaymentSwitch';

const EMPTY = { upiId: '', accountName: '', accountNumber: '', ifsc: '' };
const FIELDS = [
  ['accountName', 'Account holder name', 'Shown to members'],
  ['upiId', 'UPI ID', 'name@bank'],
  ['accountNumber', 'Bank account number', '9 to 18 digits'],
  ['ifsc', 'IFSC', 'ABCD0123456'],
];

export default function TransferDetailsForm() {
  const [form, setForm] = useState(EMPTY);
  const [isOn, setIsOn] = useState(null);
  const [online, setOnline] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadMode = () => paymentsAPI.config().then(({ data }) => setOnline(data)).catch(() => {});

  useEffect(() => {
    adminAPI.transferDetails()
      .then(({ data }) => { setForm({ ...EMPTY, ...data.details }); setIsOn(Boolean(data.details)); })
      .catch(() => toast.error('Failed to load payment details.'));
    loadMode();
  }, []);

  const save = async (values) => {
    setBusy(true);
    try {
      const { data } = await adminAPI.saveTransferDetails(values);
      setForm({ ...EMPTY, ...data.details });
      setIsOn(Boolean(data.details));
      toast.success(data.details ? 'Saved. Members can now pay by transfer.' : 'Transfers are off. Members see no account details.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not save the details.');
    } finally {
      setBusy(false);
    }
  };

  if (isOn === null) return null;
  const onlineText = {
    razorpay: online?.testMode ? 'Online payments: on, with test keys. No real money is collected.' : 'Online payments: on.',
    simulated: 'Online payments: demo mode. No real money is collected.',
    unavailable: 'Online payments: off. Add the Razorpay keys on your server to turn them on.',
  }[online?.mode];

  return (
    <section aria-label="Payment setup" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '1.1rem 1.25rem', marginBottom: '1.5rem' }}>
      <h3 style={{ margin: '0 0 0.35rem', fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>Payment setup</h3>
      <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
        {onlineText && <>{onlineText}<br /></>}
        UPI and bank transfers for plans: {isOn ? 'on. Members see the details below.' : 'off. Add a UPI ID, a bank account or both to turn them on.'}
      </p>
      <form onSubmit={(e) => { e.preventDefault(); save(form); }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '0.75rem', marginBottom: '0.9rem' }}>
          {FIELDS.map(([name, label, hint]) => (
            <div key={name}>
              <label className="form-label" htmlFor={`transfer-${name}`}>{label}</label>
              <input id={`transfer-${name}`} className="form-input" autoComplete="off" placeholder={hint} value={form[name]} onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))} />
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Saving...' : 'Save details'}</button>
          {isOn && <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => save(EMPTY)}>Remove and turn off transfers</button>}
        </div>
      </form>
      <DemoPaymentSwitch onChange={loadMode} />
    </section>
  );
}
