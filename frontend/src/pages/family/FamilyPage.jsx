import { useState } from 'react';
import { peopleApi } from '../../api';
import Icon from '../../components/icons';
import { Alert, Button, ConfirmDialog, EmptyState, Input, Modal, PageHeader, SkeletonList, Textarea } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import useFetch from '../../hooks/useFetch';
import { errorMessage } from '../../utils/format';
import { AGE_GROUP_LABEL, ageGroupOf, ageLabel, initials } from '../../utils/person';

/** One dialog for both adding and editing a family member. */
function PersonDialog({ person, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: person.name || '', birthYear: person.birthYear ? String(person.birthYear) : '', allergies: (person.allergies || []).join(', ') });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (ev) => {
    ev.preventDefault();
    const thisYear = new Date().getFullYear();
    const year = Number(form.birthYear);
    const allergies = form.allergies.split(/[,\n]/).map((a) => a.trim()).filter(Boolean);
    const e = {};
    if (!form.name.trim()) e.name = 'Please enter a name';
    if (!/^\d{4}$/.test(form.birthYear) || year < 1900 || year > thisYear) e.birthYear = `Enter a year from 1900 to ${thisYear}`;
    if (allergies.length > 30 || allergies.some((a) => a.length > 60)) e.allergies = 'Up to 30 allergies, 60 characters each';
    setErrors(e); setApiError('');
    if (Object.keys(e).length) return;
    const body = { name: form.name.trim(), birthYear: year, allergies };
    setBusy(true);
    try {
      await (person.id ? peopleApi.update(person.id, body) : peopleApi.create(body));
      toast.success(person.id ? 'Changes saved' : `${body.name} added`);
      onSaved();
    } catch (err) { setApiError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <Modal title={person.id ? `Edit ${person.name}` : 'Add a family member'} onClose={onClose}>
      {apiError && <Alert type="error">{apiError}</Alert>}
      <form onSubmit={submit} noValidate>
        <Input label="Name *" value={form.name} onChange={set('name')} error={errors.name} maxLength={60} placeholder="e.g. Grandma" />
        <Input label="Birth year *" inputMode="numeric" value={form.birthYear} onChange={set('birthYear')} error={errors.birthYear} maxLength={4} placeholder="e.g. 1952" />
        <Textarea label="Allergies (optional)" value={form.allergies} onChange={set('allergies')} error={errors.allergies} hint="Separate with commas" placeholder="e.g. Penicillin, Peanuts" />
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function FamilyPage() {
  const toast = useToast();
  const people = useFetch(() => peopleApi.list());
  const [editing, setEditing] = useState(null); // {} = new person
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try { await peopleApi.remove(toDelete.id); toast.success(`${toDelete.name} was deleted`); people.reload(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); setToDelete(null); }
  };
  const add = <Button onClick={() => setEditing({})}><Icon name="plus" size={18} />Add family member</Button>;

  return (
    <>
      <PageHeader title="Family members" subtitle="Profiles for children and relatives who don't have their own account.">{add}</PageHeader>
      {people.error && <Alert type="error">{people.error}</Alert>}
      {people.loading && !people.data ? <SkeletonList n={3} /> : people.data && (
        people.data.length === 0 ? (
          <section className="card"><EmptyState icon="👨‍👩‍👧" title="No family members yet" action={add}>Add someone to record their age and allergies. MedExpiry uses them to warn you before a dose.</EmptyState></section>
        ) : (
          <div className="family-grid">
            {people.data.map((p) => {
              const group = ageGroupOf(p.age);
              return (
                <article key={p.id} className={`person-card ${group || ''}`}>
                  <div className="top">
                    <span className="avatar lg" aria-hidden="true">{initials(p.name)}</span>
                    <div className="grow"><div className="name-row"><h3>{p.name}</h3>{group && <span className="chip group">{AGE_GROUP_LABEL[group]}</span>}</div><div className="small muted">{ageLabel(p.age)} · born {p.birthYear}</div></div>
                  </div>
                  <div>
                    <div className="small muted" style={{ marginBottom: 6 }}>Allergies</div>
                    {p.allergies.length ? <div className="chips">{p.allergies.map((a) => <span key={a} className="chip allergy"><Icon name="warn" size={13} />{a}</span>)}</div> : <span className="muted">None recorded</span>}
                  </div>
                  <div className="row" style={{ marginTop: 'auto' }}>
                    <Button variant="secondary" size="sm" onClick={() => setEditing(p)}><Icon name="edit" size={16} />Edit</Button>
                    <Button variant="secondary" size="sm" onClick={() => setToDelete(p)} aria-label={`Delete ${p.name}`}><Icon name="trash" size={16} />Delete</Button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}
      {editing && <PersonDialog person={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); people.reload(); }} />}
      {toDelete && <ConfirmDialog danger title={`Delete ${toDelete.name}?`} message="Their age and allergies will be removed. Medicines stay, with the name kept as plain text." confirmText="Delete" loading={busy} onClose={() => setToDelete(null)} onConfirm={remove} />}
    </>
  );
}
