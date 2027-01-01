// GoArts AI - Saved artists side by side (Pro and Elite customers)
import { Link } from 'react-router-dom';
import { formatINR } from '../../lib/utils';

const ROWS = [
  ['Starting price', (a) => formatINR(a.startingPrice)],
  ['Rating', (a) => (a.reviewCount ? `${Number(a.rating).toFixed(1)} (${a.reviewCount} review${a.reviewCount === 1 ? '' : 's'})` : 'No reviews yet')],
  ['Talent score', (a) => `${a.talentScore ?? 0}/100`],
  ['Completed shows', (a) => a.completedBookings ?? 0],
  ['Category', (a) => a.category],
  ['City', (a) => a.city],
  ['Languages', (a) => (a.languages || []).join(', ') || 'Not listed'],
];
const cell = { padding: '0.6rem 0.75rem', textAlign: 'left', borderTop: '1px solid var(--color-border)', minWidth: '130px', verticalAlign: 'top' };

export default function CompareArtists({ artists, allowed }) {
  if (artists.length < 2) return null;
  if (!allowed) {
    return (
      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
        Pro and Elite members can compare saved artists side by side. <Link to="/premium">See plans</Link>
      </p>
    );
  }
  return (
    <div style={{ overflowX: 'auto', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', marginBottom: '1.5rem' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
        <thead>
          <tr>
            <th scope="col" style={{ ...cell, borderTop: 'none', minWidth: '110px' }}>Compare</th>
            {artists.map((a) => <th scope="col" key={a.id} style={{ ...cell, borderTop: 'none' }}><Link to={`/artists/${a.id}`}>{a.displayName}</Link></th>)}
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([label, read]) => (
            <tr key={label}>
              <th scope="row" style={{ ...cell, minWidth: '110px', fontWeight: 600, color: 'var(--text-muted)' }}>{label}</th>
              {artists.map((a) => <td key={a.id} style={cell}>{read(a)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
