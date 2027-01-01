// Admin: everything about one submission on one screen, and the decision
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, ExternalLink, Trash2, X } from 'lucide-react';
import { adminAPI } from '../../lib/api';
import StatusPill from './StatusPill';
import { formatWhen } from './status';
import './verification.css';

const QUICK_REASONS = [
  'The photo is blurred or cut off. Please send a clear photo of the whole ID.',
  'The name you typed is different from the name on the ID.',
  'The number you typed is different from the number on the ID.',
  'The ID has expired. Please send a valid one.',
  'Please send a photo of your ID.',
];

/** Only real web addresses become links. Anything else an artist typed is shown as plain text. */
function SafeLink({ value, handleBase }) {
  const raw = String(value || '').trim();
  let href = null;
  if (/^https?:\/\//i.test(raw)) href = raw;
  else if (handleBase && /^@?[\w.]+$/.test(raw) && !/\.(com|in|org|net)$/i.test(raw)) href = handleBase + raw.replace('@', '');
  else if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(raw)) href = `https://${raw}`;
  return href ? <a href={href} target="_blank" rel="noopener noreferrer">{raw} <ExternalLink size={12} /></a> : <span>{raw}</span>;
}

function IdDocument({ item }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!item.hasDocument) return undefined;
    let url;
    let gone = false;
    adminAPI.verificationDocument(item.id)
      .then(({ data }) => {
        if (gone) return;
        url = URL.createObjectURL(data);
        setFile({ url, isImage: data.type.startsWith('image/') });
      })
      .catch(() => { if (!gone) setError('The ID file could not be opened. Please close this and try again.'); });
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [item.id, item.hasDocument]);

  if (!item.hasDocument) {
    return (
      <div className="vf-document vf-document--empty">
        <p><strong>No ID photo on file.</strong> Ask for changes so they can add one. You can approve after that.</p>
        {item.idProofLink && <SafeLink value={item.idProofLink} />}
      </div>
    );
  }
  if (error) return <div className="vf-document vf-document--empty" role="alert">{error}</div>;
  if (!file) return <div className="vf-document vf-document--empty">Opening the ID…</div>;
  return (
    <div className="vf-document">
      {file.isImage ? <img src={file.url} alt={`ID sent by ${item.legalName}`} /> : <iframe src={file.url} title={`ID sent by ${item.legalName}`} />}
      <a className="btn btn-secondary btn-sm" href={file.url} target="_blank" rel="noopener noreferrer">Open full size <ExternalLink size={13} /></a>
    </div>
  );
}

export default function ReviewDialog({ item, onClose, onDecided, onDelete }) {
  const [decision, setDecision] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const flags = item.securityChecks?.suspiciousFlags || [];
  const needsReason = ['needs_info', 'rejected'].includes(decision);

  const choices = item.isCustomer
    ? [['approved', 'Approve', 'They can book artists and post gigs.']]
    : [
        ['approved:emerging', 'Approve as emerging talent', item.isUpgrade ? 'Keeps them verified at their current level.' : 'Customers can book them.'],
        ['approved:established', 'Approve as established artist', 'Customers can book them, and they are listed with famous artists.'],
      ];
  choices.push(['needs_info', 'Ask for changes', 'They see your reason and can send it again.']);
  choices.push(['rejected', 'Do not approve', item.isUpgrade ? 'Turns down the established listing. Their ID stays verified.' : 'They see your reason. They cannot book or be booked.']);

  const submit = async (e) => {
    e.preventDefault();
    const [status, tier] = decision.split(':');
    if (!status) return toast.error('Please choose a decision.');
    if (needsReason && !notes.trim()) return toast.error('Please write a reason for them.');
    setSaving(true);
    try {
      await adminAPI.reviewVerification(item.id, { status, artistTier: tier, adminNotes: notes.trim(), submittedAt: item.submittedAt || undefined });
      toast.success(status === 'approved' ? `${item.artistDisplayName} is approved.` : status === 'needs_info' ? 'They were asked for changes.' : 'They were told it was not approved.');
      onDecided();
    } catch (err) {
      toast.error(err.response?.data?.error || 'The decision was not saved. Please try again.');
      if (err.response?.data?.code === 'VERIFICATION_CHANGED') onDecided();
    } finally {
      setSaving(false);
    }
  };

  const links = Object.entries(item.officialLinks || {}).filter(([, v]) => v);
  return createPortal(
    <div className="modal-overlay vf-overlay">
      <form className="modal vf-dialog vf-dialog--wide" role="dialog" aria-modal="true" aria-labelledby="vf-review-title" onSubmit={submit}>
        <header className="vf-dialog__head">
          <div>
            <h3 id="vf-review-title">{item.artistDisplayName}</h3>
            <p>{item.isCustomer ? 'Customer' : `Artist, ${item.artistCategory}. Asked to be listed as ${item.tierRequested === 'established' ? 'an established artist' : 'emerging talent'}`}</p>
          </div>
          <StatusPill status={item.status} />
          <button type="button" className="vf-close" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </header>

        <div className="vf-dialog__body">
          {flags.length > 0 && (
            <div className="vf-message vf-message--bad">
              <strong><AlertTriangle size={14} /> Check these first</strong>
              <ul>{flags.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          )}

          <div className="vf-review">
            <IdDocument key={item.id + item.submittedAt} item={item} />
            <div>
              <h4 className="vf-subhead">Compare with the ID</h4>
              <dl className="vf-facts vf-facts--stack">
                <div><dt>Name they typed</dt><dd>{item.legalName || 'Not given'}</dd></div>
                <div><dt>ID type</dt><dd>{item.idProofType}</dd></div>
                <div><dt>Number ends with</dt><dd>{item.idProofNumber || 'Not given'}</dd></div>
                <div><dt>Account name</dt><dd>{item.isCustomer ? item.accountName : item.artistDisplayName}</dd></div>
                <div><dt>Email</dt><dd>{item.userEmail}</dd></div>
                <div><dt>Phone</dt><dd>{item.userPhone || 'Not given'}</dd></div>
                <div><dt>City</dt><dd>{item.userCity || 'Not given'}</dd></div>
                <div><dt>Joined</dt><dd>{formatWhen(item.accountCreatedAt)}</dd></div>
              </dl>
            </div>
          </div>

          {!item.isCustomer && (
            <>
              <h4 className="vf-subhead">Proof of their work</h4>
              <dl className="vf-facts vf-facts--stack">
                <div><dt>Experience</dt><dd className="vf-pre">{item.achievements || 'Not given'}</dd></div>
                {links.map(([k, v]) => <div key={k}><dt>{k[0].toUpperCase() + k.slice(1)}</dt><dd><SafeLink value={v} handleBase={k === 'instagram' ? 'https://instagram.com/' : null} /></dd></div>)}
                {item.performanceReels.map((v) => <div key={v}><dt>Video</dt><dd><SafeLink value={v} /></dd></div>)}
                {item.pressArticles.map((v) => <div key={v}><dt>Press</dt><dd><SafeLink value={v} /></dd></div>)}
                {item.taxOrUtilityProof && <div><dt>Business record</dt><dd>{item.taxOrUtilityProof}</dd></div>}
                {item.managementContact && <div><dt>Manager</dt><dd>{item.managementContact}</dd></div>}
              </dl>
            </>
          )}

          {item.auditTrail.length > 0 && (
            <details className="vf-history">
              <summary>History ({item.auditTrail.length})</summary>
              <ol>{item.auditTrail.map((h, i) => <li key={i}>{formatWhen(h.timestamp)}: {String(h.action).replace('_', ' ')} by {h.by}{h.notes ? `. ${h.notes}` : ''}</li>)}</ol>
            </details>
          )}

          <fieldset className="vf-choices">
            <legend className="form-label">Your decision</legend>
            {choices.map(([value, title, hint]) => {
              const blocked = value.startsWith('approved') && !item.hasDocument;
              return (
                <label key={value} className={`vf-choice ${decision === value ? 'is-on' : ''} ${blocked ? 'is-off' : ''}`}>
                  <input type="radio" name="decision" value={value} checked={decision === value} disabled={blocked} onChange={() => setDecision(value)} />
                  <span><strong>{title}</strong><small>{blocked ? 'Needs an ID photo first.' : hint}</small></span>
                </label>
              );
            })}
          </fieldset>

          {decision && (
            <label className="form-group">
              <span className="form-label">{needsReason ? 'Reason (they will see this)' : 'Note (optional)'}</span>
              {needsReason && (
                <span className="vf-quick">
                  {QUICK_REASONS.map((r) => <button key={r} type="button" onClick={() => setNotes(r)}>{r.split('.')[0]}</button>)}
                </span>
              )}
              <textarea className="form-textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} required={needsReason} />
            </label>
          )}
        </div>

        <footer className="vf-dialog__foot">
          <button type="button" className="btn btn-secondary vf-delete" onClick={() => onDelete(item)} disabled={saving}><Trash2 size={14} /> Delete account</button>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving || !decision}>{saving ? 'Saving…' : 'Save decision'}</button>
        </footer>
      </form>
    </div>,
    document.body
  );
}
