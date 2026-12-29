// GoArts AI - Design System KPI Metric Card
export default function KpiCard({ title, value, subtitle, icon: Icon, accent = '#4285F4', badge = null, loading = false }) {
  return (
    <div
      style={{
        background: 'var(--color-card)',
        border: '1px solid var(--color-border)',
        borderRadius: '16px',
        padding: '1.25rem',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
        transition: 'transform 0.18s ease, box-shadow 0.18s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
          {title}
        </span>
        {Icon && (
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              background: `${accent}18`,
              color: accent,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon size={17} />
          </div>
        )}
      </div>

      {loading ? (
        <div style={{ height: '30px', width: '60%', borderRadius: '8px', background: 'var(--color-deep)', opacity: 0.6 }} />
      ) : (
        <div style={{ fontSize: '1.65rem', fontWeight: 900, color: 'var(--text-primary)', lineHeight: 1.1 }}>
          {value}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
        {subtitle && <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{subtitle}</span>}
        {badge && (
          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: accent, background: `${accent}14`, padding: '0.15rem 0.5rem', borderRadius: '999px' }}>
            {badge}
          </span>
        )}
      </div>
    </div>
  );
}
