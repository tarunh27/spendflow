export function StatCard({ label, value, icon: Icon, tone = 'teal', footnote }) {
  return (
    <article className={`dashboard-stat-card tone-${tone}`}>
      <div className="dashboard-stat-top">
        <span>{label}</span>
        {Icon && <span className="dashboard-stat-icon"><Icon size={17} aria-hidden="true" /></span>}
      </div>
      <strong className="dashboard-stat-value">{value}</strong>
      {footnote && <span className="dashboard-stat-footnote">{footnote}</span>}
    </article>
  );
}

export function MiniBarChart({ title, description, data, formatValue = (value) => value, emptyMessage }) {
  const maxValue = Math.max(0, ...data.map((item) => Number(item.value) || 0));
  const hasValues = data.some((item) => Number(item.value) > 0);

  return (
    <section className="dashboard-chart-card">
      <div className="dashboard-chart-heading">
        <div>
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
      </div>
      {!data.length || !hasValues ? (
        <p className="dashboard-chart-empty">{emptyMessage || 'No activity to display yet.'}</p>
      ) : (
        <div className="dashboard-bar-list" role="list" aria-label={title}>
          {data.map((item) => {
            const value = Number(item.value) || 0;
            const width = maxValue > 0 ? Math.max(value > 0 ? 3 : 0, (value / maxValue) * 100) : 0;
            return (
              <div className="dashboard-bar-row" key={item.label} role="listitem">
                <span className="dashboard-bar-label" title={item.label}>{item.label}</span>
                <span className="dashboard-bar-track">
                  <span className="dashboard-bar-fill" style={{ width: `${width}%` }} />
                </span>
                <strong className="dashboard-bar-value">{formatValue(value)}</strong>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function DashboardEmptyState({ title, description }) {
  return (
    <div className="dashboard-empty-state">
      <strong>{title}</strong>
      {description && <p>{description}</p>}
    </div>
  );
}

export function DashboardLoading({ label = 'Loading dashboard...' }) {
  return (
    <div className="dashboard-loading" role="status" aria-live="polite">
      <span className="dashboard-spinner" aria-hidden="true" />
      {label}
    </div>
  );
}
