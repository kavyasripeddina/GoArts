// GoArts AI - The banner at the top of each account's overview
export default function DashHero({ title, text, actions, stats = [], children }) {
  return (
    <section className="dash-hero">
      <div className="dash-hero__top">
        <div>
          <h1>{title}</h1>
          {text && <p>{text}</p>}
        </div>
        {actions && <div className="dash-hero__actions">{actions}</div>}
      </div>
      {children}
      {stats.length > 0 && (
        <dl className="dash-hero__stats">
          {stats.map(({ label, value, note, onClick }) => (
            <div key={label}>
              <dt>{onClick ? <button type="button" onClick={onClick}>{label}</button> : label}</dt>
              <dd>{value}</dd>
              {note && <dd className="dash-hero__note">{note}</dd>}
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
