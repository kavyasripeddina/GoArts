// Admin: the list of IDs to check, for customers or for artists
import { useCallback, useEffect, useRef, useState } from 'react';
import ArtistPhoto from '../ArtistPhoto';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { adminAPI } from '../../lib/api';
import ReviewDialog from './ReviewDialog';
import StatusPill from './StatusPill';
import { formatWhen } from './status';
import './verification.css';

const FILTERS = [
  ['pending', 'To review', 'pending'],
  ['needs_info', 'Changes needed', 'needs_info'],
  ['approved', 'Approved', 'approved'],
  ['rejected', 'Not approved', 'rejected'],
  ['all', 'All', 'total'],
];

export default function VerificationQueue({ track, onChanged, onDelete }) {
  const isArtists = track === 'artists';
  const [filter, setFilter] = useState('pending');
  const [tier, setTier] = useState('all');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    try {
      const res = await adminAPI.verifications({ track, ...(filter === 'all' ? {} : { status: filter }), ...(tier === 'all' ? {} : { tier }) });
      // A slow earlier answer must not replace the newest one
      if (request !== latest.current) return;
      setData(res.data);
      setError('');
    } catch {
      if (request === latest.current) setError('The list could not be loaded.');
    }
  }, [track, filter, tier]);

  useEffect(() => {
    load();
    const timer = setInterval(() => { if (!document.hidden) load(); }, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const refresh = () => { setSelected(null); load(); onChanged(); };
  const items = data?.verifications || [];
  const counts = data?.counts || {};

  return (
    <div>
      <div className="vf-card__head">
        <div>
          <h2>{isArtists ? 'Artist verification' : 'Customer verification'}</h2>
          <p>{isArtists ? 'Artists can be booked, pitch for gigs, buy plans and use the AI tools only after you approve their ID.' : 'Customers can book, post gigs, buy plans and use the AI tools only after you approve their ID.'}</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>

      <div className="vf-filters" role="group" aria-label="Status">
        {FILTERS.map(([key, label, count]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} ({counts[count] ?? 0})</button>
        ))}
      </div>
      {isArtists && (
        <label className="vf-tier">
          <span>Show</span>
          <select className="form-select" value={tier} onChange={(e) => setTier(e.target.value)}>
            <option value="all">All artists</option>
            <option value="established">Established artists</option>
            <option value="emerging">Emerging talent</option>
          </select>
        </label>
      )}

      {isArtists && data?.notSubmitted?.length > 0 && (
        <p className="vf-message">
          Hidden from customers until they send their ID: {data.notSubmitted.map((a) => a.displayName).join(', ')}.
        </p>
      )}
      {data?.paidWaiting?.length > 0 && (
        <p className="vf-message vf-message--bad">
          <strong>Paid for a plan but cannot use it until you approve their ID:</strong>{' '}
          {data.paidWaiting.map((p) => `${p.name} (${p.planName} until ${new Date(p.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${p.idStatus === 'under_review' ? 'ready to review' : 'ID not sent or needs changes'})`).join(', ')}.
        </p>
      )}
      {error && <p className="vf-message vf-message--bad" role="alert">{error}</p>}
      {!data && !error && <p className="vf-empty">Loading…</p>}
      {data && items.length === 0 && <p className="vf-empty">{filter === 'pending' ? 'Nothing to review right now.' : 'Nothing here.'}</p>}

      <ul className="vf-list">
        {items.map((v) => (
          <li key={v.id}>
            <ArtistPhoto src={v.artistImage} name={v.artistDisplayName} />
            <div className="vf-list__main">
              <strong>{v.artistDisplayName}</strong>
              <span>{v.legalName} · {v.idProofType} {v.idProofNumber}</span>
              <span>
                {!v.isCustomer && `${v.isUpgrade ? 'Asks to become' : 'Applies as'} ${v.tierRequested === 'established' ? 'established artist' : 'emerging talent'} · `}
                Sent {formatWhen(v.submittedAt || v.createdAt)}
              </span>
              {(!v.hasDocument || v.securityChecks?.suspiciousFlags?.length > 0) && (
                <span className="vf-warn"><AlertTriangle size={13} /> {v.hasDocument ? (v.securityChecks.suspiciousFlags.length === 1 ? '1 thing to check' : `${v.securityChecks.suspiciousFlags.length} things to check`) : 'No ID photo on file'}</span>
              )}
            </div>
            <StatusPill status={v.status} label={v.status === 'under_review' ? 'To review' : undefined} />
            <button type="button" className={`btn btn-sm ${v.status === 'under_review' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSelected(v)}>
              {v.status === 'under_review' ? 'Review' : 'Open'}
            </button>
          </li>
        ))}
      </ul>

      {selected && (
        <ReviewDialog
          key={selected.id}
          item={selected}
          onClose={() => setSelected(null)}
          onDecided={refresh}
          onDelete={async (item) => { if (await onDelete(item)) refresh(); }}
        />
      )}
    </div>
  );
}
