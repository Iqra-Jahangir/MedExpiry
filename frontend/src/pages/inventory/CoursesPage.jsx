import { useState } from 'react';
import { Link } from 'react-router-dom';
import { courseApi, householdApi, medicineApi } from '../../api';
import SafetyWarningDialog, { safetyWarningsFrom } from '../../components/SafetyWarnings';
import { Alert, Button, Card, ConfirmDialog, EmptyState, Input, Modal, PageHeader, Select, SkeletonList } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import useFetch from '../../hooks/useFetch';
import { errorMessage, formatDate, isRealDate, todayIso } from '../../utils/format';

const addDays = (iso, n) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

function CreateCourseModal({ onClose, onDone }) {
  const toast = useToast();
  const { user } = useAuth();
  const meds = useFetch(() => medicineApi.list({}));
  const members = useFetch(() => householdApi.members());
  const [form, setForm] = useState({
    medicineId: '', personId: user.id, doseAmount: '1', timesPerDay: '3',
    startDate: todayIso(), endDate: addDays(todayIso(), 6), notes: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const go = async () => {
    if (!form.medicineId) return setError('Choose a medicine');
    if (!/^[1-9]\d*$/.test(form.doseAmount)) return setError('Dose amount must be a whole number of 1 or more');
    if (!isRealDate(form.startDate) || !isRealDate(form.endDate)) return setError('Enter real start and end dates');
    if (form.endDate < form.startDate) return setError('The end date cannot be before the start date');
    setBusy(true); setError('');
    try {
      await courseApi.create({
        medicineId: form.medicineId, personId: form.personId,
        doseAmount: Number(form.doseAmount), timesPerDay: Number(form.timesPerDay),
        startDate: form.startDate, endDate: form.endDate, notes: form.notes.trim() || null,
      });
      toast.success('Course started');
      onDone(); onClose();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Modal title="Start a dose course" onClose={onClose}>
      {error && <Alert type="error">{error}</Alert>}
      <Select label="Medicine" value={form.medicineId} onChange={set('medicineId')}>
        <option value="">Choose a medicine…</option>
        {(meds.data || []).map((m) => <option key={m.id} value={m.id}>{m.name} ({m.quantity} {m.unit} left)</option>)}
      </Select>
      <Select label="Who is taking it?" value={form.personId} onChange={set('personId')}>
        {(members.data || [{ id: user.id, name: user.name }]).map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === user.id ? ' (me)' : ''}</option>)}
      </Select>
      <div className="form-grid">
        <Input label="Dose amount each time" inputMode="numeric" value={form.doseAmount} onChange={set('doseAmount')} />
        <Select label="Times per day" value={form.timesPerDay} onChange={set('timesPerDay')}>
          {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}× a day</option>)}
        </Select>
        <Input label="Start date" type="date" value={form.startDate} onChange={set('startDate')} />
        <Input label="End date (last day)" type="date" value={form.endDate} onChange={set('endDate')} hint="e.g. 7 days of amoxicillin, 3 times a day" />
      </div>
      <Input label="Note (optional)" value={form.notes} onChange={set('notes')} maxLength={300} placeholder="e.g. Take after food" />
      <div className="modal-actions">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={busy} onClick={go}>Start course</Button>
      </div>
    </Modal>
  );
}

function CourseCard({ course, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [safety, setSafety] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const a = course.adherence;

  const taken = async (confirmWarnings = false) => {
    setBusy(true);
    try {
      const r = await courseApi.taken(course.id, { confirmWarnings });
      setSafety(null);
      toast.success(`Dose recorded for ${course.person.name}. ${r.after} ${r.unit} left.`);
      if (r.lowStockAlert) toast.info(`${course.medicine.name} is running low - everyone in the household was notified.`);
      onChanged();
    } catch (e) {
      const payload = safetyWarningsFrom(e);
      if (payload) setSafety(payload); else toast.error(errorMessage(e));
    } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await courseApi.remove(course.id); toast.success('Course deleted'); onChanged(); }
    catch (e) { toast.error(errorMessage(e)); setBusy(false); setConfirmDelete(false); }
  };

  const pct = a.adherencePct;
  return (
    <Card>
      <div className="row between">
        <div>
          <Link to={`/medicines/${course.medicineId}`}><b>{course.medicine.name}</b></Link>
          <span className="muted"> · for {course.person.name}</span>
          <div className="small muted">
            {course.doseAmount} {course.medicine.unit} · {course.timesPerDay}× a day · {formatDate(course.startDate)} – {formatDate(course.endDate)}
            {course.notes ? ` · ${course.notes}` : ''}
          </div>
        </div>
        <span className={`badge ${a.status === 'ACTIVE' ? 'good' : a.status === 'ENDED' ? 'low' : 'expiring'}`}>
          {a.status === 'ACTIVE' ? 'In progress' : a.status === 'ENDED' ? 'Ended' : 'Starts soon'}
        </span>
      </div>

      <div style={{ margin: '10px 0 4px' }}>
        <div className="row between small">
          <span><b>{a.takenSlots}</b> of {a.totalSlots} doses taken{a.dueSlots ? ` · ${a.takenSlots > a.dueSlots ? a.dueSlots : a.takenSlots}/${a.dueSlots} due so far` : ''}</span>
          <span>{pct == null ? 'Nothing due yet' : `${pct}% adherence`}</span>
        </div>
        <div role="progressbar" aria-valuenow={pct ?? 0} aria-valuemin="0" aria-valuemax="100" aria-label="Adherence"
          style={{ height: 10, borderRadius: 999, background: 'var(--border)', overflow: 'hidden', marginTop: 4 }}>
          <div style={{ height: '100%', width: `${pct ?? 0}%`, background: pct != null && pct < 70 ? '#d97706' : '#16a34a' }} />
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>
          🔥 Current streak: <b>{a.currentStreakDays} day{a.currentStreakDays === 1 ? '' : 's'}</b>
          {' · '}Longest: {a.longestStreakDays} day{a.longestStreakDays === 1 ? '' : 's'}
          {' · '}Missed: <b>{a.missedSlots}</b>
          {a.nextSlot && a.status !== 'ENDED' ? <> · Next dose: {formatDate(a.nextSlot.date)} {a.nextSlot.time}</> : null}
        </div>
      </div>

      {a.missedSlots > 0 && a.status !== 'ENDED' && (
        <Alert type="warning">
          {a.missedSlots} dose{a.missedSlots === 1 ? '' : 's'} missed so far
          {a.missed.length ? <> (latest {formatDate(a.missed[a.missed.length - 1].date)} {a.missed[a.missed.length - 1].time})</> : null}.
          Do not double up to catch up unless your doctor or pharmacist says so.
        </Alert>
      )}
      {a.leftoverNote && <Alert type="info">{a.leftoverNote}</Alert>}

      <div className="row" style={{ marginTop: 8 }}>
        {a.status === 'ACTIVE' && (
          <Button loading={busy} disabled={course.medicine.quantity === 0} onClick={() => taken()}>
            ✔ Taken ({course.doseAmount} {course.medicine.unit})
          </Button>
        )}
        <Button variant="danger" size="sm" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete course</Button>
      </div>

      {safety && <SafetyWarningDialog payload={safety} busy={busy} onCancel={() => setSafety(null)} onConfirm={() => taken(true)} />}
      {confirmDelete && (
        <ConfirmDialog danger title="Delete this course?" message="The course and its schedule are removed. Doses already recorded stay in the medicine history and activity log."
          confirmText="Delete" loading={busy} onClose={() => setConfirmDelete(false)} onConfirm={remove} />
      )}
    </Card>
  );
}

export default function CoursesPage() {
  const courses = useFetch(() => courseApi.list());
  const [showCreate, setShowCreate] = useState(false);
  return (
    <>
      <PageHeader title="Dose courses" subtitle="Schedules, Taken button, missed doses and adherence streaks">
        <Button onClick={() => setShowCreate(true)}>＋ Start a course</Button>
      </PageHeader>
      <p className="small muted">
        A course turns storage into a daily tool - e.g. amoxicillin 3 times a day for 7 days.
        The Taken button records the dose through the same safety checks as Use a dose
        (allergy, duplicate ingredient, interactions from openFDA drug labels). This is a reminder only, not medical advice.
      </p>
      {courses.error && <Alert type="error">{courses.error} <Button variant="link" onClick={courses.reload}>Try again</Button></Alert>}
      {courses.loading && !courses.data ? <SkeletonList /> : courses.data?.length === 0 ? (
        <Card><EmptyState icon="⏰" title="No dose courses yet"
          action={<Button onClick={() => setShowCreate(true)}>Start your first course</Button>}>
          Pick a medicine, who is taking it, how many times a day, and the start and end dates.
        </EmptyState></Card>
      ) : (
        <div style={{ display: 'grid', gap: 'var(--s2)' }}>
          {(courses.data || []).map((c) => <CourseCard key={c.id} course={c} onChanged={courses.reload} />)}
        </div>
      )}
      {showCreate && <CreateCourseModal onClose={() => setShowCreate(false)} onDone={courses.reload} />}
    </>
  );
}
