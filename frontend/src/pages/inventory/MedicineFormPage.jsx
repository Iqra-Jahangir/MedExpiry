import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { categoryApi, medicineApi, peopleApi } from '../../api';
import { Alert, Button, Card, Input, PageHeader, Select, Spinner, Textarea } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import useFetch from '../../hooks/useFetch';
import ScanBox from '../../components/ScanBox';
import { STORAGE, computeEffectiveExpiry, errorMessage, formatDate, isRealDate, todayIso } from '../../utils/format';

const EMPTY = { name: '', activeIngredient: '', quantity: '', unit: 'tablets', lowStockThreshold: '5', expiryDate: '', openedOn: '', useWithinDays: '', categoryId: '', storage: 'ROOM_TEMPERATURE', forPersonId: '', forWhom: '', notes: '' };
const UNITS = ['tablets', 'capsules', 'ml', 'bottle', 'tube', 'sachets', 'drops', 'patches', 'pieces'];

/** One form used for BOTH "Add medicine" and "Edit medicine" (edit when the URL has an :id). */
export default function MedicineFormPage() {
  const { id } = useParams();
  const editing = !!id;
  const nav = useNavigate();
  const toast = useToast();
  const cats = useFetch(() => categoryApi.list());
  const people = useFetch(() => peopleApi.list());
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [scanned, setScanned] = useState({}); // fields pre-filled from a photo, flagged for review

  useEffect(() => {
    if (!editing) return;
    medicineApi.get(id).then((m) => setForm({ name: m.name, activeIngredient: m.activeIngredient || '', quantity: String(m.quantity), unit: m.unit, lowStockThreshold: String(m.lowStockThreshold), expiryDate: m.expiryDate, openedOn: m.openedOn || '', useWithinDays: m.useWithinDays != null ? String(m.useWithinDays) : '', categoryId: m.categoryId || '', storage: m.storage, forPersonId: m.forPersonId || (m.forWhom ? 'other' : ''), forWhom: m.forWhom || '', notes: m.notes || '' }))
      .catch((e) => setApiError(errorMessage(e))).finally(() => setLoading(false));
  }, [id, editing]);

  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setScanned((s) => ({ ...s, [k]: false })); };
  const applyScan = (r) => {
    const next = {};
    for (const k of ['name', 'activeIngredient', 'expiryDate', 'unit']) if (r[k]) next[k] = r[k];
    if (r.quantity != null) next.quantity = String(r.quantity);
    setForm((f) => ({ ...f, ...next }));
    setScanned((s) => ({ ...s, ...Object.fromEntries(Object.keys(next).map((k) => [k, true])) }));
    setErrors({});
  };
  const chk = (k, hint) => (scanned[k] ? '✔ Scanned: please double-check' : hint);
  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Please enter the medicine name';
    if (!/^\d+$/.test(form.quantity)) e.quantity = 'Enter how many you have (a whole number, 0 or more)';
    if (!/^\d+$/.test(form.lowStockThreshold)) e.lowStockThreshold = 'Enter a whole number, 0 or more';
    if (!isRealDate(form.expiryDate)) e.expiryDate = 'Pick the expiry date printed on the pack';
    if (form.openedOn) {
      if (!isRealDate(form.openedOn)) e.openedOn = 'Enter a valid opened-on date';
      else if (form.openedOn > todayIso()) e.openedOn = 'Opened date cannot be in the future';
    }
    if (form.useWithinDays) {
      if (!/^[1-9]\d*$/.test(form.useWithinDays) || Number(form.useWithinDays) > 3650) e.useWithinDays = 'Enter a whole number between 1 and 3650 days';
    }
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e); setApiError('');
    if (Object.keys(e).length) return;
    const personId = form.forPersonId && form.forPersonId !== 'other' ? form.forPersonId : null;
    const body = {
      name: form.name.trim(), activeIngredient: form.activeIngredient.trim() || null, quantity: Number(form.quantity), unit: form.unit,
      lowStockThreshold: Number(form.lowStockThreshold), expiryDate: form.expiryDate,
      openedOn: form.openedOn || null,
      useWithinDays: form.useWithinDays ? Number(form.useWithinDays) : null,
      storage: form.storage, categoryId: form.categoryId || null,
      forPersonId: personId, ...(personId ? {} : { forWhom: (form.forPersonId === 'other' && form.forWhom.trim()) || null }), notes: form.notes.trim() || null,
    };
    setBusy(true);
    try {
      const saved = editing ? await medicineApi.update(id, body) : await medicineApi.create(body);
      toast.success(editing ? 'Changes saved' : `${saved.name} added to your cabinet`);
      nav(`/medicines/${saved.id}`);
    } catch (err) { setApiError(errorMessage(err)); } finally { setBusy(false); }
  };

  if (loading) return <Spinner />;
  const preview = computeEffectiveExpiry(form.expiryDate, form.openedOn, form.useWithinDays);
  return (
    <>
      <PageHeader title={editing ? 'Edit medicine' : 'Add a medicine'} subtitle="Only name, amount and expiry date are required." />
      {!editing && <ScanBox onResult={applyScan} />}
      <Card>
        {apiError && <Alert type="error">{apiError}</Alert>}
        <form onSubmit={submit} noValidate>
          <div className="form-grid">
            <Input label="Medicine name *" value={form.name} onChange={set('name')} error={errors.name} hint={chk('name')} maxLength={100} placeholder="e.g. Paracetamol 500mg" />
            <Input label="Active ingredient (optional)" value={form.activeIngredient} onChange={set('activeIngredient')} hint={chk('activeIngredient', 'Generic name, e.g. paracetamol - used for allergy & interaction warnings')} maxLength={100} placeholder="e.g. paracetamol" />
            <Input label="Expiry date *" type="date" value={form.expiryDate} onChange={set('expiryDate')} error={errors.expiryDate} hint={chk('expiryDate', 'Printed on the box or bottle')} />
            <Input label="How many do you have? *" inputMode="numeric" value={form.quantity} onChange={set('quantity')} error={errors.quantity} hint={chk('quantity')} />
            <Select label="Unit" value={form.unit} onChange={set('unit')} hint={chk('unit')}>{UNITS.map((u) => <option key={u}>{u}</option>)}</Select>
            <Input label="Warn me when only this many are left" inputMode="numeric" value={form.lowStockThreshold} onChange={set('lowStockThreshold')} error={errors.lowStockThreshold} />
            <Select label="Category" value={form.categoryId} onChange={set('categoryId')}><option value="">No category</option>{(cats.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            <Select label="Where is it stored?" value={form.storage} onChange={set('storage')}>{Object.entries(STORAGE).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}</Select>
            <Select label="Who is it for? (optional)" value={form.forPersonId} onChange={set('forPersonId')} error={people.error} hint={<Link to="/family">Manage family members</Link>}>
              <option value="">Not specified</option>
              {(people.data || []).map((p) => <option key={p.id} value={p.id}>{p.name} (age {p.age})</option>)}
              <option value="other">Someone else / a group…</option>
            </Select>
            {form.forPersonId === 'other' && <Input label="Name or group" value={form.forWhom} onChange={set('forWhom')} maxLength={60} placeholder="e.g. Everyone, Adults" />}
            <Input label="Opened on (optional)" type="date" max={todayIso()} value={form.openedOn} onChange={set('openedOn')} error={errors.openedOn} hint="Leave blank if still sealed" />
            <Input label="Use within days after opening (optional)" inputMode="numeric" value={form.useWithinDays} onChange={set('useWithinDays')} error={errors.useWithinDays} hint="e.g. 28 for eye drops or syrups" />
          </div>
          {preview.expiredDueToOpening && (
            <Alert type="warning">
              Effective expiry will be <b>{formatDate(preview.effectiveExpiryDate)}</b> ({form.useWithinDays} days after opening), which is earlier than the printed date{isRealDate(form.expiryDate) ? ` (${formatDate(form.expiryDate)})` : ''}.
            </Alert>
          )}
          <Textarea label="Notes (optional)" value={form.notes} onChange={set('notes')} maxLength={500} placeholder="e.g. Take after meals" />
          <div className="row"><Button type="submit" loading={busy}>{editing ? 'Save changes' : 'Add medicine'}</Button><Link to={editing ? `/medicines/${id}` : '/medicines'} className="btn btn-secondary">Cancel</Link></div>
        </form>
      </Card>
    </>
  );
}
