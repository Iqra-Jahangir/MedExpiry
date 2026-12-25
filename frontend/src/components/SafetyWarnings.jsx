import { Alert, Button, Modal } from './ui';

/** Extracts the structured safety-warning payload from a 409 response, if present. */
export function safetyWarningsFrom(err) {
  const data = err?.response?.data;
  return data?.code === 'SAFETY_WARNINGS' && Array.isArray(data.warnings) ? data : null;
}

const TITLES = {
  ALLERGY: '⚠ Allergy warning',
  DUPLICATE_INGREDIENT: '⚠ Same ingredient already taken',
  INTERACTION: '⚠ Possible interaction',
  CHECK_UNAVAILABLE: '⚠ Interaction check could not run',
};

/**
 * Shown before a dose is recorded when the backend safety checks found
 * something. The person can cancel, or confirm anyway - that confirmation is
 * written to the audit log by the backend.
 */
export default function SafetyWarningDialog({ payload, busy, onCancel, onConfirm }) {
  if (!payload) return null;
  return (
    <Modal title="Check before taking this dose" onClose={onCancel}>
      {payload.warnings.map((w, i) => (
        <Alert key={i} type="warning">
          <b>{TITLES[w.type] || '⚠ Warning'}</b>
          <div>{w.message}</div>
          {w.detail && <div className="small" style={{ marginTop: 4 }}>{w.detail}</div>}
        </Alert>
      ))}
      <p className="small muted">
        {payload.disclaimer || 'These checks are a reminder only and are not medical advice.'}
        {payload.source ? <> Interaction data source: {payload.source}.</> : null}
      </p>
      <div className="modal-actions">
        <Button variant="secondary" onClick={onCancel}>Cancel - do not record</Button>
        <Button variant="danger" loading={busy} onClick={onConfirm}>Confirm anyway</Button>
      </div>
    </Modal>
  );
}
