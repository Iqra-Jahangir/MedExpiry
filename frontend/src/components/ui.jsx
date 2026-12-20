import { useEffect, useId } from 'react';
import { STATUS } from '../utils/format';

/* Shared UI kit - every page is built from these so the whole app looks like one product. */

export function Button({ variant = 'primary', size, loading, children, className = '', ...rest }) {
  const cls = ['btn', variant !== 'primary' && `btn-${variant}`, size === 'sm' && 'btn-sm', className].filter(Boolean).join(' ');
  return <button className={cls} disabled={loading || rest.disabled} {...rest}>{loading ? <span className="spinner" style={{ width: 18, height: 18, borderWidth: 3 }} aria-hidden /> : null}{children}</button>;
}

function FieldShell({ id, label, error, hint, children }) {
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      {label && <label htmlFor={id}>{label}</label>}
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="err" id={`${id}-err`} role="alert">{error}</span>}
    </div>
  );
}
export function Input({ label, error, hint, ...rest }) {
  const id = useId();
  return <FieldShell {...{ id, label, error, hint }}><input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} {...rest} /></FieldShell>;
}
export function Select({ label, error, hint, children, ...rest }) {
  const id = useId();
  return <FieldShell {...{ id, label, error, hint }}><select id={id} aria-invalid={!!error} {...rest}>{children}</select></FieldShell>;
}
export function Textarea({ label, error, hint, ...rest }) {
  const id = useId();
  return <FieldShell {...{ id, label, error, hint }}><textarea id={id} rows={3} aria-invalid={!!error} {...rest} /></FieldShell>;
}

export const Card = ({ title, actions, children, className = '' }) => (
  <section className={`card ${className}`}>
    {(title || actions) && <div className="row between card-title"><h2 style={{ margin: 0 }}>{title}</h2><div className="row">{actions}</div></div>}
    {children}
  </section>
);

/** Responsive table: columns = [{ key, header, render?(row), className? }]. Collapses into cards on phones. */
export function Table({ columns, rows, rowKey = 'id' }) {
  return (
    <div className="table-wrap">
      <table className="table stack">
        <thead><tr>{columns.map((c) => <th key={c.key}>{c.header}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r[rowKey]}>{columns.map((c) => <td key={c.key} data-label={c.header} className={c.className}>{c.render ? c.render(r) : r[c.key]}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmText = 'Confirm', danger, loading, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p>{message}</p>
      <div className="modal-actions">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>{confirmText}</Button>
      </div>
    </Modal>
  );
}

export const Alert = ({ type = 'info', children }) => (
  <div className={`alert alert-${type}`} role={type === 'error' ? 'alert' : 'status'}>
    <span aria-hidden>{{ error: '⚠', success: '✔', warning: '⚠', info: 'ℹ' }[type]}</span><div>{children}</div>
  </div>
);

export const Spinner = ({ text = 'Loading…' }) => <div className="loading" role="status"><span className="spinner" aria-hidden />{text}</div>;
export const SkeletonList = ({ n = 4 }) => <div aria-busy="true" aria-label="Loading">{Array.from({ length: n }, (_, i) => <div key={i} className="skeleton" />)}</div>;

export const EmptyState = ({ icon = '📭', title, children, action }) => (
  <div className="empty"><div className="big" aria-hidden>{icon}</div><h3>{title}</h3><p>{children}</p>{action}</div>
);

export const StatusBadge = ({ status }) => {
  const s = STATUS[status] || STATUS.GOOD;
  return <span className={`badge ${s.className}`}><span aria-hidden>{s.icon}</span>{s.label}</span>;
};

export const PageHeader = ({ title, subtitle, children }) => (
  <div className="page-head"><div><h1>{title}</h1>{subtitle && <p className="muted" style={{ margin: 0 }}>{subtitle}</p>}</div><div className="row">{children}</div></div>
);

export const Tabs = ({ tabs, value, onChange }) => (
  <div className="tabs" role="tablist">{tabs.map((t) => <button key={t.id} role="tab" aria-selected={value === t.id} className={`tab${value === t.id ? ' on' : ''}`} onClick={() => onChange(t.id)}>{t.label}</button>)}</div>
);
