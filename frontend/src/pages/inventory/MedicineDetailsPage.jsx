import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { householdApi, medicineApi, peopleApi } from '../../api';
import { Alert, Button, Card, ConfirmDialog, EmptyState, Input, Modal, PageHeader, Select, SkeletonList, StatusBadge, Table, Tabs } from '../../components/ui';
import SafetyWarningDialog, { safetyWarningsFrom } from '../../components/SafetyWarnings';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import useFetch from '../../hooks/useFetch';
import { ACTION_LABEL, STORAGE, computeEffectiveExpiry, daysText, errorMessage, formatDate, formatDateTime, isRealDate, todayIso } from '../../utils/format';

/** Turns an audit entry into a short readable sentence for the history tab. */
export function describeEntry(e) {
  const d = e.details || {};
  switch (e.action) {
    case 'MEDICINE_USE': return `Used ${d.amount} (${d.before} → ${d.after})${d.personName ? ` · for ${d.personName}` : ''}${d.courseId ? ' · course dose' : ''}${d.safetyWarningsConfirmed?.length ? ` · ⚠ confirmed after warning (${d.safetyWarningsConfirmed.map((w) => w.type).join(', ')})` : ''}${d.note ? ` · "${d.note}"` : ''}`;
    case 'MEDICINE_REFILL': return `Added ${d.amount} (${d.before} → ${d.after})${d.newExpiryDate ? ` · new expiry ${formatDate(d.newExpiryDate)}` : ''}`;
    case 'MEDICINE_OPEN': return `Opened on ${formatDate(d.openedOn)}${d.useWithinDays ? ` · use within ${d.useWithinDays} days` : ''}${d.effectiveExpiryDate ? ` · effective expiry ${formatDate(d.effectiveExpiryDate)}` : ''}`;
    case 'MEDICINE_CREATE': return `Started with ${d.quantity}, expires ${formatDate(d.expiryDate)}`;
    case 'MEDICINE_UPDATE': return Object.entries(d.changes || {}).filter(([k]) => k !== 'forPersonId').map(([k, v]) => `${k}: ${v.from ?? '–'} → ${v.to ?? '–'}`).join('; ');
    case 'MEDICINE_DELETE': return d.wasExpired ? 'Discarded (expired)' : 'Deleted';
    default: return '';
  }
}

function DoseModal({ med, onClose, onDone }) {
  const toast = useToast();
  const { user } = useAuth();
  const members = useFetch(() => householdApi.members());
  const family = useFetch(() => peopleApi.list());
  const [amount, setAmount] = useState('1');
  const [note, setNote] = useState('');
  const [personId, setPersonId] = useState(med.forPersonId || user.id);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [safety, setSafety] = useState(null);
  const go = async (allowExpired = false, confirmWarnings = false) => {
    if (!/^[1-9]\d*$/.test(amount)) return setError('Enter a whole number of 1 or more');
    setBusy(true); setError('');
    try {
      const r = await medicineApi.use(med.id, { amount: Number(amount), note: note.trim() || undefined, allowExpired, personId, confirmWarnings });
      setSafety(null);
      toast.success(`Recorded. ${r.after} ${r.unit} left.`);
      if (r.lowStockAlert) toast.info('Running low - everyone in the household was notified.');
      onDone(); onClose();
    } catch (e) {
      const payload = safetyWarningsFrom(e);
      if (payload) setSafety(payload); else setError(errorMessage(e));
    } finally { setBusy(false); }
  };
  return (
    <Modal title={`Use ${med.name}`} onClose={onClose}>
      {med.isExpired && <Alert type="warning">This medicine expired {Math.abs(med.daysLeft)} day(s) ago. It is safer to discard it.</Alert>}
      {error && <Alert type="error">{error}</Alert>}
      <Select label="Who is taking it?" value={personId} onChange={(e) => setPersonId(e.target.value)}>
        {(members.data || [{ id: user.id, name: user.name }]).map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === user.id ? ' (me)' : ''}</option>)}
        {(family.data || []).map((p) => <option key={p.id} value={p.id}>{p.name} (age {p.age})</option>)}
      </Select>
      <Input label={`How many ${med.unit}?`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} hint={`${med.quantity} ${med.unit} left`} />
      <Input label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. headache" />
      <p className="small muted">
        {med.activeIngredient
          ? <>Before recording, we check {med.activeIngredient} against the person's recorded allergies, anything with the same ingredient taken in the last 24 hours, and known interactions (data source: openFDA drug labels). This is a reminder only, not medical advice.</>
          : <>No active ingredient is recorded for this medicine, so allergy and interaction checks cannot run for it. Add it via Edit to enable the checks. This is a reminder only, not medical advice.</>}
      </p>
      <div className="modal-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button>
        {med.isExpired ? <Button variant="danger" loading={busy} onClick={() => go(true)}>Use anyway</Button> : <Button loading={busy} onClick={() => go()}>Record use</Button>}</div>
      {safety && <SafetyWarningDialog payload={safety} busy={busy} onCancel={() => setSafety(null)} onConfirm={() => go(med.isExpired, true)} />}
    </Modal>
  );
}

function RefillModal({ med, onClose, onDone }) {
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!/^[1-9]\d*$/.test(amount)) return setError('Enter how many you added (1 or more)');
    if (expiry && !isRealDate(expiry)) return setError('Enter a valid expiry date');
    setBusy(true); setError('');
    try { const r = await medicineApi.refill(med.id, { amount: Number(amount), ...(expiry ? { expiryDate: expiry } : {}) }); toast.success(`Refilled. You now have ${r.after} ${med.unit}.`); onDone(); onClose(); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Refill ${med.name}`} onClose={onClose}>
      {error && <Alert type="error">{error}</Alert>}
      <Input label={`How many ${med.unit} did you add?`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <Input label="New expiry date (if different)" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} hint={`Currently ${formatDate(med.expiryDate)}`} />
      <div className="modal-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={go}>Save refill</Button></div>
    </Modal>
  );
}

function MarkOpenedModal({ med, onClose, onDone }) {
  const toast = useToast();
  const [openedOn, setOpenedOn] = useState(med.openedOn || todayIso());
  const [useWithinDays, setUseWithinDays] = useState(med.useWithinDays != null ? String(med.useWithinDays) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const preview = computeEffectiveExpiry(med.expiryDate, openedOn, useWithinDays);
  const go = async () => {
    if (!isRealDate(openedOn)) return setError('Enter a valid opened-on date');
    if (openedOn > todayIso()) return setError('Opened date cannot be in the future');
    if (useWithinDays && (!/^[1-9]\d*$/.test(useWithinDays) || Number(useWithinDays) > 3650)) {
      return setError('Enter a whole number of days between 1 and 3650');
    }
    setBusy(true); setError('');
    try {
      const r = await medicineApi.markOpened(med.id, {
        openedOn,
        useWithinDays: useWithinDays ? Number(useWithinDays) : null,
      });
      toast.success(`Marked as opened. Effective expiry is ${formatDate(r.effectiveExpiryDate)}.`);
      onDone(); onClose();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={med.openedOn ? `Update opened date · ${med.name}` : `Mark ${med.name} as opened`} onClose={onClose}>
      {error && <Alert type="error">{error}</Alert>}
      <Input label="Opened on" type="date" max={todayIso()} value={openedOn} onChange={(e) => setOpenedOn(e.target.value)} />
      <Input label="Use within days after opening (optional)" inputMode="numeric" value={useWithinDays} onChange={(e) => setUseWithinDays(e.target.value)} hint="Syrups & eye drops: often 28 days. Creams: often 30–90 days." />
      {preview.expiredDueToOpening && (
        <Alert type="warning">New effective expiry: <b>{formatDate(preview.effectiveExpiryDate)}</b> (earlier than printed date {formatDate(med.expiryDate)}).</Alert>
      )}
      <div className="modal-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={go}>Save opened date</Button></div>
    </Modal>
  );
}

export default function MedicineDetailsPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { isAdmin } = useAuth();
  const med = useFetch(() => medicineApi.get(id), [id]);
  const history = useFetch(() => medicineApi.history(id), [id]);
  const [tab, setTab] = useState('info');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => { med.reload(); history.reload(); };

  const remove = async () => {
    setBusy(true);
    try { await medicineApi.remove(id); toast.success('Medicine deleted'); nav('/medicines'); } catch (e) { toast.error(errorMessage(e)); setBusy(false); setModal(null); }
  };

  if (med.loading && !med.data) return <SkeletonList n={3} />;
  if (med.error) return <><Alert type="error">{med.error}</Alert><Link to="/medicines" className="btn btn-secondary">← Back to medicines</Link></>;
  const m = med.data;

  return (
    <>
      <PageHeader title={m.name} subtitle={<><StatusBadge status={m.status} /> <span style={{ marginLeft: 8 }}>{daysText(m.daysLeft)}{m.expiredDueToOpening ? ' (after opening)' : ''}</span></>}>
        <Button onClick={() => setModal('use')} disabled={m.quantity === 0}>Use a dose</Button>
        <Button variant="secondary" onClick={() => setModal('refill')}>Refill</Button>
        <Button variant="secondary" onClick={() => setModal('open')}>{m.openedOn ? 'Opened date' : 'Mark as opened'}</Button>
        <Link to={`/medicines/${id}/edit`} className="btn btn-secondary">Edit</Link>
        {isAdmin && <Button variant="danger" onClick={() => setModal('delete')}>Delete</Button>}
      </PageHeader>
      {m.isLow && !m.isExpired && <Alert type="info">Running low - only {m.quantity} {m.unit} left (warning at {m.lowStockThreshold}).</Alert>}
      {m.isExpired && <Alert type="error">This medicine has expired{m.expiredDueToOpening ? ` (opened shelf life ended ${formatDate(m.effectiveExpiryDate)})` : ''}. Dispose of it safely (ask your pharmacist about take-back options) and replace it if needed.</Alert>}
      {m.forecast?.willExpireBeforeUsed && (
        <Alert type="warning">
          Stock forecast: at {m.forecast.dailyUsage} {m.unit}/day, this will run out in about <b>{m.forecast.daysUntilRunOut} days</b> — after it expires ({daysText(m.daysLeft)}). About <b>{m.forecast.estimatedWasteUnits} {m.unit}</b> may go unused.
        </Alert>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'info', label: 'Details' }, { id: 'history', label: `History${history.data ? ` (${history.data.length})` : ''}` }]} />
      {tab === 'info' ? (
        <Card><dl className="kv">
          <div><dt>Quantity left</dt><dd>{m.quantity} {m.unit}</dd></div>
          <div><dt>Effective expiry</dt><dd>{formatDate(m.effectiveExpiryDate || m.expiryDate)}{m.expiredDueToOpening && <span className="small muted"> (after opening)</span>}</dd></div>
          <div><dt>Printed expiry</dt><dd>{formatDate(m.expiryDate)}</dd></div>
          <div><dt>Opened on</dt><dd>{m.openedOn ? formatDate(m.openedOn) : 'Unopened'}</dd></div>
          {(m.useWithinDays != null || m.openedOn) && (
            <div><dt>Shelf life after opening</dt><dd>{m.useWithinDays != null ? `${m.useWithinDays} days` : 'Not set'}</dd></div>
          )}
          <div><dt>Stock forecast (last 30 days)</dt><dd>
            {m.quantity === 0 ? 'Out of stock' : m.forecast?.daysUntilRunOut != null ? (
              <>Runs out in about {m.forecast.daysUntilRunOut} day{m.forecast.daysUntilRunOut === 1 ? '' : 's'}
                <div className="small muted" style={{ fontWeight: 400 }}>{m.forecast.dailyUsage} {m.unit}/day · est. {formatDate(m.forecast.runOutDate)}</div></>
            ) : <span className="muted" style={{ fontWeight: 400 }}>Not enough usage history yet</span>}
          </dd></div>
          <div><dt>Active ingredient</dt><dd>{m.activeIngredient || <span className="muted" style={{ fontWeight: 400 }}>Not recorded - safety checks cannot run</span>}</dd></div>
          <div><dt>Category</dt><dd>{m.category?.name || 'None'}</dd></div>
          <div><dt>Storage</dt><dd>{STORAGE[m.storage]?.icon} {STORAGE[m.storage]?.label}</dd></div>
          <div><dt>For</dt><dd>{m.forWhom || '–'}</dd></div>
          <div><dt>Low-stock warning</dt><dd>at {m.lowStockThreshold} {m.unit}</dd></div>
          <div><dt>Added by</dt><dd>{m.createdBy?.name || 'Former member'} on {formatDate(m.createdAt)}</dd></div>
          {m.lastRefilledAt && <div><dt>Last refilled</dt><dd>{formatDate(m.lastRefilledAt)}</dd></div>}
          {m.notes && <div style={{ gridColumn: '1 / -1' }}><dt>Notes</dt><dd style={{ fontWeight: 400 }}>{m.notes}</dd></div>}
        </dl></Card>
      ) : (
        <Card>{history.loading && !history.data ? <SkeletonList n={3} /> : history.data?.length === 0 ? <EmptyState icon="📜" title="No history yet">Changes to this medicine will show up here.</EmptyState> : (
          <Table rows={history.data || []} columns={[
            { key: 'when', header: 'When', render: (e) => formatDateTime(e.createdAt) },
            { key: 'who', header: 'Who', render: (e) => e.actorName },
            { key: 'what', header: 'What', render: (e) => <b>{ACTION_LABEL[e.action] || e.action}</b> },
            { key: 'det', header: 'Details', render: (e) => <span className="muted">{describeEntry(e)}</span> },
          ]} />)}</Card>
      )}
      {modal === 'use' && <DoseModal med={m} onClose={() => setModal(null)} onDone={refresh} />}
      {modal === 'refill' && <RefillModal med={m} onClose={() => setModal(null)} onDone={refresh} />}
      {modal === 'open' && <MarkOpenedModal med={m} onClose={() => setModal(null)} onDone={refresh} />}
      {modal === 'delete' && <ConfirmDialog danger title={`Delete ${m.name}?`} message="This removes it from your cabinet. The action is recorded in the activity log." confirmText="Delete" loading={busy} onClose={() => setModal(null)} onConfirm={remove} />}
    </>
  );
}
