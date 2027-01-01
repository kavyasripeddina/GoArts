// GoArts AI - Pay for a plan by UPI or bank transfer, to the details an admin has entered
import { useState } from 'react';
import { formatINR } from '../../lib/utils';

const METHODS = { UPI: 'UPI', NetBanking: 'Bank transfer' };

export default function TransferForm({ details, price, submitting, onSubmit }) {
  const methods = [details.upiId && 'UPI', details.accountNumber && 'NetBanking'].filter(Boolean);
  const [paymentMethod, setPaymentMethod] = useState(methods[0]);
  const [transactionRef, setTransactionRef] = useState('');
  const [note, setNote] = useState('');

  const rows = paymentMethod === 'UPI'
    ? [['UPI ID', details.upiId], ['Name', details.accountName]]
    : [['Name', details.accountName], ['Account number', details.accountNumber], ['IFSC', details.ifsc]];

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSubmit({ paymentMethod, transactionRef: transactionRef.trim(), note: note.trim() }); }}
      style={{ display: 'grid', gap: '1rem', marginTop: '1rem' }}
    >
      {methods.length > 1 && (
        <div>
          <label className="form-label" htmlFor="transfer-method">How are you paying?</label>
          <select id="transfer-method" className="form-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
            {methods.map((m) => <option key={m} value={m}>{METHODS[m]}</option>)}
          </select>
        </div>
      )}
      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '0.9rem 1rem', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6, overflowWrap: 'anywhere' }}>
        <strong style={{ color: 'var(--text-primary)' }}>1. Send {formatINR(price)} to</strong>
        {rows.map(([label, value]) => <div key={label}>{label}: <strong style={{ color: 'var(--text-primary)' }}>{value}</strong></div>)}
      </div>
      <div>
        <label className="form-label" htmlFor="transfer-ref">2. Enter the reference (UTR) from your payment app</label>
        <input id="transfer-ref" className="form-input" required maxLength={100} value={transactionRef} onChange={(e) => setTransactionRef(e.target.value)} />
      </div>
      <div>
        <label className="form-label" htmlFor="transfer-note">Note (optional)</label>
        <input id="transfer-note" className="form-input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>3. GoArts checks the payment, then your plan starts. You will get a notification.</p>
      <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>{submitting ? 'Sending...' : 'I have sent the money'}</button>
    </form>
  );
}
