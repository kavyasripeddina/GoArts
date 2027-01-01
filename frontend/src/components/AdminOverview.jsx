// GoArts AI - The figures on the admin overview: the chart, where money comes from, bookings, artists and ID checks
import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import ArtistPhoto from './ArtistPhoto';
import DataQualityNote from './DataQualityNote';
import { formatINR } from '../lib/utils';

const METRICS = [
  { id: 'both', label: 'Both' },
  { id: 'gmv', label: 'Booked value' },
  { id: 'revenue', label: 'Commission' },
];
const count = (n, one, many = `${one}s`) => `${n || 0} ${n === 1 ? one : many}`;
const compact = (value) => `₹${new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(value)}`;

/** Drawn at the width it is shown, so its text stays readable on a phone. */
function LineChart({ months, metric, picked, onPick }) {
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const height = width < 500 ? 210 : 270;
  const [left, right, top, bottom] = [56, 22, 14, 32];
  const lines = [['gmv', 'var(--accent)'], ['revenue', 'var(--coral)']].filter(([key]) => metric === 'both' || metric === key);
  // Both lines share one scale, so their heights can be compared.
  const max = Math.max(1000, ...months.flatMap((m) => lines.map(([key]) => m[key] || 0)));
  const step = (width - left - right) / Math.max(1, months.length - 1);
  const x = (i) => left + i * step;
  const y = (value) => height - bottom - ((value || 0) / max) * (height - top - bottom);

  return (
    <div ref={box} className="money-chart">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`${months.map((m) => `${m.month}: booked ${formatINR(m.gmv)}, commission ${formatINR(m.revenue)}`).join('. ')}`}>
          {[0, 0.5, 1].map((part) => (
            <g key={part}>
              <line x1={left} x2={width - right} y1={y(max * part)} y2={y(max * part)} stroke="var(--color-border)" />
              <text x={left - 10} y={y(max * part) + 4} textAnchor="end">{compact(max * part)}</text>
            </g>
          ))}
          <line x1={x(months.indexOf(picked))} x2={x(months.indexOf(picked))} y1={top} y2={height - bottom} stroke="var(--text-muted)" strokeDasharray="3 4" />
          {lines.map(([key, color]) => (
            <g key={key}>
              <polyline points={months.map((m, i) => `${x(i)},${y(m[key])}`).join(' ')} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
              {months.map((m, i) => <circle key={m.month} cx={x(i)} cy={y(m[key])} r={m === picked ? 6 : 4} fill={color} stroke="var(--color-card)" strokeWidth="2" />)}
            </g>
          ))}
          {months.map((m, i) => (
            <g key={m.month}>
              <text x={x(i)} y={height - 8} textAnchor="middle" className={m === picked ? 'is-picked' : ''}>{width < 500 ? m.month.split(' ')[0] : m.month}</text>
              <rect x={x(i) - step / 2} y={0} width={step} height={height} fill="transparent" onMouseEnter={() => onPick(m)} onClick={() => onPick(m)} />
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

function MoneyChart({ months }) {
  const [metric, setMetric] = useState('both');
  const [month, setMonth] = useState('');
  const picked = months.find((m) => m.month === month) || months[months.length - 1];
  const isEmpty = !months.some((m) => m.gmv || m.revenue);

  return (
    <section className="panel admin-wide">
      <div className="panel__head">
        <div>
          <h2>Booked value and commission</h2>
          <p>Last 6 months. {isEmpty ? '' : 'Point at or tap a month to see its figures.'}</p>
        </div>
        {!isEmpty && (
          <div className="seg" role="group" aria-label="What the chart shows">
            {METRICS.map((m) => <button key={m.id} id={`chart-metric-${m.id}`} type="button" aria-pressed={metric === m.id} onClick={() => setMetric(m.id)}>{m.label}</button>)}
          </div>
        )}
      </div>
      {isEmpty ? <p className="panel__empty">The chart appears after the first paid booking.</p> : (
        <>
          <dl className="chart-month">
            <div><dt>Month</dt><dd>{picked.month}</dd></div>
            <div><dt><i style={{ background: 'var(--accent)' }} />Booked value</dt><dd>{formatINR(picked.gmv)}</dd></div>
            <div><dt><i style={{ background: 'var(--coral)' }} />Commission</dt><dd>{formatINR(picked.revenue)}</dd></div>
            <div><dt>Shows completed</dt><dd>{picked.completed} of {picked.bookings} requested</dd></div>
          </dl>
          <LineChart months={months} metric={metric} picked={picked} onPick={(m) => setMonth(m.month)} />
          <p className="panel__foot">Booked value counts from the first payment. Commission counts once a booking is fully paid.</p>
        </>
      )}
    </section>
  );
}

const Rows = ({ items }) => (
  <ul className="rows">
    {items.map(([label, value, note]) => <li key={label}><span>{label}{note && <small>{note}</small>}</span><strong>{value}</strong></li>)}
  </ul>
);

const Meters = ({ items }) => (
  <ul className="meters">
    {items.map(([label, value, pct]) => (
      <li key={label}>
        <p><span>{label}</span><strong>{value}</strong></p>
        <div className="meter"><span style={{ width: `${Math.min(100, pct)}%` }} /></div>
      </li>
    ))}
  </ul>
);

export default function AdminOverview({ overview, onSeeArtists }) {
  const money = overview.revenueStreams;
  const held = overview.moneyBalances || {};
  const { inquiries = 0, quoted = 0, confirmed = 0, completed = 0 } = overview.funnel || {};
  const part = (value, total) => (total > 0 ? Math.round((value / total) * 100) : 0);
  const categories = Object.entries(overview.categoryDist || {}).sort((a, b) => b[1] - a[1]);
  const artists = overview.approvedArtists ?? categories.reduce((sum, [, n]) => sum + n, 0);
  const cities = Object.entries(overview.cityDist || {}).sort((a, b) => b[1] - a[1]);
  const top = overview.topTalent || [];

  return (
    <div className="admin-grid">
      {overview.monthlyTrends?.length > 0 && <MoneyChart months={overview.monthlyTrends} />}

      {money && (
        <section className="panel">
          <h2>Where the money comes from</h2>
          <p>Earned in this period. Bank transfers, ads and sponsorships count once an admin confirms them.</p>
          <Rows items={[
            ['Booking commission', formatINR(money.bookingCommissionRevenue || 0), count(money.settledBookingsCount, 'finished, fully paid booking')],
            ['Plans', formatINR(money.subscriptionRevenue || 0), count(money.activeMembershipsCount, 'active plan')],
            ['Advertising', formatINR(money.advertisingRevenue || 0), count(money.activeAdsCount, 'approved campaign')],
            ['Sponsorships', formatINR(money.sponsorshipRevenue || 0), count(money.activeSponsorshipsCount, 'approved sponsorship')],
            ['Total earned', formatINR(money.totalEcosystemRevenue || 0)],
          ]} />
        </section>
      )}

      <section className="panel">
        <h2>Customer payments</h2>
        <p>Customers pay 50% once the artist has quoted, and the rest after the show.</p>
        <Rows items={[
          ['Advances received', formatINR(overview.totalEscrowAdvanceCollected ?? 0), 'In this period, after refunds'],
          ['Balances received', formatINR(overview.totalEscrowBalanceSettled ?? 0), 'In this period, after refunds'],
          ['Held now for unfinished bookings', formatINR(held.held || 0)],
          ['Waiting for a refund decision', formatINR(held.refundsDue || 0)],
          ['Owed to artists for finished shows', formatINR(held.artistEarningsDue || 0), 'Includes amounts you already sent, as payouts are not recorded here'],
          ['Kept from cancelled bookings', formatINR(held.keptAfterCancellation || 0)],
        ]} />
      </section>

      {overview.excluded && <div className="admin-wide admin-note"><DataQualityNote excluded={overview.excluded} paymentsMode={overview.paymentsMode} /></div>}

      <section className="panel">
        <h2>From request to show</h2>
        {inquiries === 0 ? <p className="panel__empty">No booking requests in this period.</p> : (
          <>
            <Meters items={[
              ['Requested', inquiries, 100],
              ['Quoted', `${quoted} (${part(quoted, inquiries)}%)`, part(quoted, inquiries)],
              ['Confirmed', `${confirmed} (${part(confirmed, inquiries)}%)`, part(confirmed, inquiries)],
              ['Completed', `${completed} (${part(completed, inquiries)}%)`, part(completed, inquiries)],
            ]} />
            {quoted > 0 && <p className="panel__foot">{confirmed} of {quoted} quoted bookings were confirmed ({part(confirmed, quoted)}%).</p>}
          </>
        )}
      </section>

      <section className="panel">
        <h2>Artists by type</h2>
        {categories.length === 0 ? <p className="panel__empty">No approved artists yet.</p> : (
          <Meters items={categories.map(([name, n]) => [name, `${n} (${part(n, artists)}%)`, part(n, artists)])} />
        )}
        {cities.length > 0 && <p className="panel__foot"><b>Cities:</b> {cities.map(([city, n]) => `${city} ${n}`).join(', ')}</p>}
      </section>

      <section className="panel">
        <div className="panel__head">
          <div><h2>Top artists</h2><p>All time, by booked value.</p></div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onSeeArtists}>All artists <ArrowRight size={14} /></button>
        </div>
        {top.length === 0 ? <p className="panel__empty">No artist has a paid or completed booking yet.</p> : (
          <ol className="top-artists">
            {top.map((artist) => (
              <li key={artist.id}>
                <span className="top-artists__photo"><ArtistPhoto src={artist.image} name={artist.displayName} /></span>
                <div>
                  <strong>{artist.displayName}</strong>
                  <small>{[artist.category, artist.city, artist.reviewCount > 0 ? `${artist.rating} stars (${artist.reviewCount})` : 'No reviews'].filter(Boolean).join(', ')}</small>
                </div>
                <div><strong>{formatINR(artist.gmv || 0)}</strong><small>{formatINR(artist.platformContribution || 0)} commission</small></div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="panel">
        <h2>ID checks</h2>
        <p>One Aadhaar can be used for one customer account and one artist account.</p>
        <Rows items={[
          ['Artists with an approved ID', `${overview.verifiedArtistsCount ?? 0} of ${overview.totalArtists ?? 0}`],
          ['Customers with an approved ID', `${overview.verifiedCustomersCount ?? 0} of ${overview.totalCustomers ?? 0}`],
        ]} />
      </section>
    </div>
  );
}
