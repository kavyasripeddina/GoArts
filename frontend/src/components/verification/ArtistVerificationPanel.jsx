// Artist account: current status, what the admin said, and one form for both tiers
import { useState } from 'react';
import toast from 'react-hot-toast';
import { artistsAPI } from '../../lib/api';
import IdFields from './IdFields';
import StatusPill from './StatusPill';
import { formatWhen } from './status';
import './verification.css';

const lines = (value) => value.split('\n').map((s) => s.trim()).filter(Boolean);

const LINKS = [
  ['instagram', 'Instagram', '@yourname or link'],
  ['youtube', 'YouTube', 'youtube.com/@channel'],
  ['spotify', 'Spotify or other music page', 'Link'],
  ['website', 'Website or Wikipedia', 'Link'],
];

function ArtistForm({ artist, user, isUpgrade, onSent, onCancel }) {
  const record = artist.verificationRecord;
  const links = { ...(artist.socialLinks || {}), ...(record?.officialLinks || {}) };
  const keepsId = isUpgrade && record?.hasDocument;
  const onFile = record?.hasDocument ? { idType: record.idProofType, number: record.idProofNumber, fileName: record.idProofDocName || 'id' } : null;
  // Filled in once. The dashboard refreshes every few seconds and must not overwrite what is being typed.
  const [tier, setTier] = useState(isUpgrade ? 'established' : record?.tierRequested || artist.artistTier || 'emerging');
  const [id, setId] = useState({ idType: record?.idProofType || 'Aadhaar (UIDAI)', idNumber: '', legalName: record?.legalName || user?.name || '', file: null });
  const [form, setForm] = useState({
    instagram: links.instagram || '', youtube: links.youtube || '', spotify: links.spotify || '', website: links.website || '',
    achievements: record?.achievements || '',
    performanceReels: (record?.performanceReels || []).join('\n'),
    pressArticles: (record?.pressArticles || []).join('\n'),
    taxOrUtilityProof: record?.taxOrUtilityProof || '',
    managementContact: record?.managementContact || '',
  });
  const [agreed, setAgreed] = useState(false);
  const [sending, setSending] = useState(false);
  const field = (name) => ({ value: form[name], onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })) });
  const established = tier === 'established';

  const submit = async (e) => {
    e.preventDefault();
    if (!keepsId && !id.file && onFile?.idType !== id.idType) return toast.error('Please add a photo or PDF of your ID.');
    if (established && !LINKS.some(([k]) => form[k].trim()) && !form.pressArticles.trim() && !form.performanceReels.trim()) {
      return toast.error('Add at least one official link, press article or performance video.');
    }
    setSending(true);
    try {
      const { data } = await artistsAPI.submitVerification({
        tierRequested: tier,
        ...(keepsId ? {} : {
          legalName: id.legalName, idProofType: id.idType, idProofNumber: id.idNumber, idProofDoc: id.file?.dataUrl, idProofDocName: id.file?.name,
        }),
        officialLinks: Object.fromEntries(LINKS.map(([k]) => [k, form[k].trim()])),
        achievements: form.achievements,
        performanceReels: lines(form.performanceReels),
        pressArticles: lines(form.pressArticles),
        taxOrUtilityProof: form.taxOrUtilityProof,
        managementContact: form.managementContact,
        statementOfAuthenticity: `Confirmed they are ${artist.displayName} or act for them.`,
      });
      toast.success(data.message);
      onSent(data.artist);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Your application could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <form className="vf-form" onSubmit={submit}>
      {!isUpgrade && (
        <fieldset className="vf-choices">
          <legend className="form-label">How should you be listed?</legend>
          {[
            ['emerging', 'Emerging talent', 'New and growing artists. We check your ID.'],
            ['established', 'Established artist', 'Well-known artists. We check your ID and your public work.'],
          ].map(([value, title, hint]) => (
            <label key={value} className={`vf-choice ${tier === value ? 'is-on' : ''}`}>
              <input type="radio" name="tier" value={value} checked={tier === value} onChange={() => setTier(value)} />
              <span><strong>{title}</strong><small>{hint}</small></span>
            </label>
          ))}
        </fieldset>
      )}

      {keepsId
        ? <p className="vf-message">Your ID is already verified ({record.idProofNumber}), so you only need to add proof of your public work.</p>
        : <IdFields value={id} onChange={(patch) => setId((v) => ({ ...v, ...patch }))} onFile={onFile} />}

      <h4 className="vf-subhead">{established ? 'Your official pages (at least one)' : 'Your pages (optional)'}</h4>
      <div className="vf-fields">
        {LINKS.map(([key, label, hint]) => (
          <label key={key} className="form-group">
            <span className="form-label">{label}</span>
            <input className="form-input" placeholder={hint} autoCapitalize="none" {...field(key)} />
          </label>
        ))}
        <label className="form-group vf-wide">
          <span className="form-label">{established ? 'Major shows, releases and awards' : 'Your experience so far'}</span>
          <textarea className="form-textarea" rows={3} required {...field('achievements')} />
        </label>
        <label className="form-group vf-wide">
          <span className="form-label">Performance videos, one link per line (optional)</span>
          <textarea className="form-textarea" rows={2} autoCapitalize="none" {...field('performanceReels')} />
        </label>
        {established && (
          <>
            <label className="form-group vf-wide">
              <span className="form-label">Press articles, one link per line</span>
              <textarea className="form-textarea" rows={2} autoCapitalize="none" {...field('pressArticles')} />
            </label>
            <label className="form-group">
              <span className="form-label">GSTIN or business record (optional)</span>
              <input className="form-input" {...field('taxOrUtilityProof')} />
            </label>
          </>
        )}
        <label className="form-group">
          <span className="form-label">Manager or agency contact (optional)</span>
          <input className="form-input" {...field('managementContact')} />
        </label>
      </div>

      <label className="vf-agree">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required />
        <span>I am {artist.displayName}, or I am authorised to act for them. I understand that pretending to be someone else means a permanent ban.</span>
      </label>

      <div className="vf-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={sending}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={sending}>{sending ? 'Sending…' : 'Send for review'}</button>
      </div>
    </form>
  );
}

export default function ArtistVerificationPanel({ artist, user, onUpdated }) {
  const [open, setOpen] = useState(false);
  if (!artist) return null;
  const record = artist.verificationRecord;
  const status = artist.verificationStatus;
  const verified = ['verified', 'celebrity_verified'].includes(status);
  const canUpgrade = verified && artist.artistTier !== 'established';
  const upgradeStatus = canUpgrade && record?.isUpgrade ? record.status : null;

  const summary = {
    verified: 'Your ID is verified. Customers can book you.',
    celebrity_verified: 'Your ID and public work are verified. Customers can book you as an established artist.',
    under_review: 'An admin is checking what you sent. You will get a notification when it is done. Until then customers cannot book you.',
    needs_info: 'An admin needs something more before approving you.',
    rejected: 'Your application was not approved. You can fix it and send it again.',
    unverified: artist.status === 'pending'
      ? 'Send your ID and proof of your public work. Your profile becomes public once an admin approves it.'
      : 'Send your ID. Customers can book you once an admin approves it.',
  }[status];
  const action = { under_review: 'Change what I sent', needs_info: 'Fix and send again', rejected: 'Fix and send again', unverified: 'Verify ID' }[status];

  return (
    <section className="vf-card">
      <div className="vf-card__head">
        <div>
          <h2>ID verification</h2>
          <p>Listed as {artist.artistTier === 'established' ? 'an established artist' : 'emerging talent'}</p>
        </div>
        <StatusPill status={status} />
      </div>
      <p className="vf-summary">{summary}</p>
      {['needs_info', 'rejected'].includes(status) && artist.adminVerificationNotes && (
        <p className="vf-message vf-message--bad"><strong>What to fix:</strong> {artist.adminVerificationNotes}</p>
      )}
      {upgradeStatus === 'under_review' && <p className="vf-message">Your request to be listed as an established artist is being reviewed.</p>}
      {['needs_info', 'rejected'].includes(upgradeStatus) && (
        <p className="vf-message vf-message--bad"><strong>Established artist request:</strong> {record.adminNotes}</p>
      )}
      {record && (
        <dl className="vf-facts">
          <div><dt>Name on ID</dt><dd>{record.legalName}</dd></div>
          <div><dt>ID</dt><dd>{record.idProofType} {record.idProofNumber}</dd></div>
          {record.submittedAt && <div><dt>Sent</dt><dd>{formatWhen(record.submittedAt)}</dd></div>}
        </dl>
      )}
      {!open && (!verified || (canUpgrade && upgradeStatus !== 'under_review')) && (
        <button type="button" className={`btn btn-sm ${verified || status === 'under_review' ? 'btn-secondary' : 'btn-primary'}`} onClick={() => setOpen(true)}>
          {verified ? 'Apply as an established artist' : action}
        </button>
      )}
      {open && (
        <ArtistForm
          artist={artist}
          user={user}
          isUpgrade={verified}
          onCancel={() => setOpen(false)}
          onSent={(updated) => { setOpen(false); onUpdated(updated); }}
        />
      )}
    </section>
  );
}
