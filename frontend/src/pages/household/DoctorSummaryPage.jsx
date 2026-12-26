import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { householdApi, medicineApi, peopleApi } from '../../api';
import { Alert, Button, Card, EmptyState, PageHeader, Select, SkeletonList } from '../../components/ui';
import useFetch from '../../hooks/useFetch';
import { STORAGE, formatDate } from '../../utils/format';

/**
 * Printable one-page summary of current medicines, doses/notes, and allergies to show a doctor.
 * Uses browser Print / Save as PDF with dedicated @media print styles.
 */
export default function DoctorSummaryPage() {
  const meds = useFetch(() => medicineApi.list({ sort: 'name' }));
  const household = useFetch(() => householdApi.me());
  const members = useFetch(() => householdApi.members());
  const family = useFetch(() => peopleApi.list());
  const [person, setPerson] = useState('ALL');
  const [includeExpired, setIncludeExpired] = useState(false);

  const loading = (meds.loading && !meds.data) || (household.loading && !household.data) || (members.loading && !members.data) || (family.loading && !family.data);
  const error = meds.error || household.error || members.error || family.error;

  const peopleOptions = useMemo(() => {
    const names = new Set();
    (meds.data || []).forEach((m) => { if (m.forWhom) names.add(m.forWhom); });
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [meds.data]);

  const currentMeds = useMemo(() => {
    return (meds.data || []).filter((m) => {
      if (!includeExpired && m.isExpired) return false;
      if (m.quantity <= 0 && !includeExpired) return false;
      if (person !== 'ALL' && (m.forWhom || '').toLowerCase() !== person.toLowerCase()) return false;
      return true;
    });
  }, [meds.data, person, includeExpired]);

  const allergyMeds = useMemo(
    () => currentMeds.filter((m) => (m.category?.name || '').toLowerCase() === 'allergy'),
    [currentMeds],
  );

  const recordedAllergies = useMemo(() => {
    const profiles = (family.data || []).map((p) => ({ ...p, allergies: p.allergies.join(', ') }));
    return [...(members.data || []), ...profiles]
      .filter((u) => u.allergies && u.allergies.trim())
      .map((u) => ({ id: u.id, name: u.name, allergies: u.allergies.trim() }));
  }, [members.data, family.data]);

  if (loading) return <SkeletonList n={4} />;
  if (error) return <Alert type="error">{error}</Alert>;

  return (
    <div className="print-sheet">
      <div className="no-print">
        <PageHeader title="Doctor-visit summary" subtitle="One printable page of current medicines, doses and allergies">
          <Link to="/profile" className="btn btn-secondary">Edit my allergies</Link>
          <Button onClick={() => window.print()}>🖨 Print / Save PDF</Button>
        </PageHeader>
        <Card>
          <div className="row between">
            <div style={{ minWidth: 220, flex: '0 1 280px' }}>
              <Select label="Filter by person" value={person} onChange={(e) => setPerson(e.target.value)}>
                <option value="ALL">All household members</option>
                {peopleOptions.map((p) => <option key={p} value={p}>{p}</option>)}
              </Select>
            </div>
            <label className="row" style={{ fontWeight: 600, marginTop: 12 }}>
              <input type="checkbox" style={{ width: 20, height: 20 }} checked={includeExpired} onChange={(e) => setIncludeExpired(e.target.checked)} />
              Include expired or empty items
            </label>
          </div>
        </Card>
      </div>

      <section className="print-header">
        <div>
          <h1 style={{ margin: 0 }}>Doctor-Visit Medicine Summary</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            Household: <b>{household.data?.name || '–'}</b>
            {person !== 'ALL' ? <> · Filter: <b>{person}</b></> : null}
          </p>
        </div>
        <div className="small muted" style={{ textAlign: 'right' }}>
          Generated on {formatDate(new Date().toISOString().slice(0, 10))}
        </div>
      </section>

      <Card title="Known allergies">
        {recordedAllergies.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No allergies recorded yet. <span className="no-print">Add yours on <Link to="/profile">My profile</Link>.</span>
          </p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {recordedAllergies.map((a) => (
              <li key={a.id} style={{ marginBottom: 4 }}><b>{a.name}:</b> {a.allergies}</li>
            ))}
          </ul>
        )}
        {allergyMeds.length > 0 && (
          <p className="small muted" style={{ marginTop: 10, marginBottom: 0 }}>
            <b>Allergy relief medicines in list:</b> {allergyMeds.map((m) => m.name).join(', ')}
          </p>
        )}
      </Card>

      <Card title={`Current medicines (${currentMeds.length})`}>
        {currentMeds.length === 0 ? (
          <EmptyState icon="💊" title="No medicines to show">Try adjusting the filter or add medicines to your cabinet.</EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table print-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Stock</th>
                  <th>Dose / Notes</th>
                  <th>For</th>
                  <th>Effective expiry</th>
                  <th>Storage</th>
                </tr>
              </thead>
              <tbody>
                {currentMeds.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <b>{m.name}</b>
                      <div className="small muted">{m.category?.name || 'Uncategorised'}{m.isExpired ? ' · EXPIRED' : ''}</div>
                    </td>
                    <td>{m.quantity} {m.unit}</td>
                    <td>{m.notes || '–'}</td>
                    <td>{m.forWhom || '–'}</td>
                    <td>
                      {formatDate(m.effectiveExpiryDate || m.expiryDate)}
                      {m.openedOn && <div className="small muted">Opened {formatDate(m.openedOn)}{m.useWithinDays ? ` (${m.useWithinDays}d)` : ''}</div>}
                    </td>
                    <td>{STORAGE[m.storage]?.label || m.storage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="small muted print-note">
        Generated by MedExpiry for discussion with a doctor or pharmacist. Always verify dosages and allergies directly with the patient.
      </p>
    </div>
  );
}
