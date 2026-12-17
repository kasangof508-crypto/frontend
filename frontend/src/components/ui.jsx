import { useEffect } from 'react';

export const Badge = ({ v, children }) => <span className={`badge b-${v}`}>{children ?? String(v).replace('_', ' ')}</span>;

export function Stat({ label, value, tone, sub }) {
  return <div className={`stat ${tone ?? ''}`}><div className="muted">{label}</div><div className="v">{value ?? '-'}</div>{sub && <div className="muted">{sub}</div>}</div>;
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export const Msg = ({ error, ok }) => (error ? <div className="err">{error}</div> : ok ? <div className="okmsg">{ok}</div> : null);

export function PageSkeleton({ title }) {
  return (
    <section className="page-skeleton" role="status" aria-busy="true" aria-label={`Loading ${title}`}>
      <span className="sr-only">Loading {title}...</span>
      <div className="head"><div><h1>{title}</h1><div className="skeleton-line skeleton-subtitle" /></div></div>
      <div className="grid g4" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => <div className="skeleton-block skeleton-stat" key={i} />)}
      </div>
      <div className="card skeleton-table" aria-hidden="true">
        <div className="skeleton-line skeleton-heading" />
        {Array.from({ length: 6 }, (_, i) => <div className="skeleton-line skeleton-row" key={i} />)}
      </div>
    </section>
  );
}

export const Progress = ({ value, max, warnAt = 0.9 }) => {
  const p = Math.max(0, Math.min(1, value / max));
  return <div className={`bar ${p >= 1 ? 'crit' : p >= warnAt ? 'warn' : ''}`}><i style={{ width: `${p * 100}%` }} /></div>;
};
