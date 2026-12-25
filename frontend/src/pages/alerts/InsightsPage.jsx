import { useState } from 'react';
import { Link } from 'react-router-dom';
import { alertsApi, reminderApi } from '../../api';
import { Alert, Button, Card, PageHeader, SkeletonList } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import useFetch from '../../hooks/useFetch';
import { errorMessage } from '../../utils/format';

function Reminders() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => reminderApi.get());
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState('');
  if (loading && !data) return <SkeletonList n={2} />;
  if (error) return <Alert type="error">{error}</Alert>;
  const s = draft ?? data;
  const save = async () => {
    setBusy('save');
    try { await reminderApi.update({ expiryLeadDays: Number(s.expiryLeadDays), refillAlertsOn: s.refillAlertsOn }); toast.success('Reminder settings saved'); setDraft(null); reload(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(''); }
  };
  const run = async () => {
    setBusy('run');
    try { const r = await alertsApi.runCheck(); toast.info(r.created ? `${r.created} new notification(s) created` : 'Checked - nothing new to report'); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(''); }
  };
  return (
    <Card title="Reminders">
      <p className="muted">MedExpiry checks every morning at 7:00 and notifies everyone in the household.</p>
      <div className="field"><label htmlFor="lead">Warn me this many days before a medicine expires</label>
        <select id="lead" className="input" disabled={!isAdmin} value={s.expiryLeadDays} onChange={(e) => setDraft({ ...s, expiryLeadDays: Number(e.target.value) })}>
          {[7, 14, 30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>{d} days</option>)}
          {![7, 14, 30, 60, 90, 180, 365].includes(s.expiryLeadDays) && <option value={s.expiryLeadDays}>{s.expiryLeadDays} days</option>}
        </select></div>
      <label className="row" style={{ marginBottom: 16, fontWeight: 600 }}>
        <input type="checkbox" style={{ width: 22, height: 22 }} disabled={!isAdmin} checked={s.refillAlertsOn} onChange={(e) => setDraft({ ...s, refillAlertsOn: e.target.checked })} /> Tell me when a medicine is running low
      </label>
      {isAdmin ? <div className="row"><Button loading={busy === 'save'} disabled={!draft} onClick={save}>Save settings</Button><Button variant="secondary" loading={busy === 'run'} onClick={run}>Check now</Button></div>
        : <p className="muted small">Only household admins can change reminder settings.</p>}
    </Card>
  );
}

const Bars = ({ rows, color }) => {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return <div className="bars">{rows.map((r) => <div className="bar-row" key={r.name}><span>{r.name}</span><div className="bar-track"><div className={`bar-fill ${color || ''}`} style={{ width: `${(r.count / max) * 100}%` }} /></div><b>{r.count}</b></div>)}</div>;
};

function Insights() {
  const { data, loading, error } = useFetch(() => alertsApi.analytics());
  if (loading && !data) return <SkeletonList />;
  if (error) return <Alert type="error">{error}</Alert>;
  if (data.totals.medicines === 0) return <Card><p className="muted">Add some medicines and your insights will appear here.</p></Card>;
  const t = data.expiryTimeline;
  const timeline = [{ name: 'Already expired', count: t.expired, color: 'red' }, ...t.months.map((m) => ({ name: m.label, count: m.count })), { name: 'Later', count: t.later }];
  const maxDose = Math.max(1, ...data.usage.map((u) => u.doses));
  const totalDoses = data.usage.reduce((s, u) => s + u.doses, 0);
  return (
    <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
      <Card title="By category"><Bars rows={data.byCategory} /></Card>
      <Card title="When things expire">
        <div className="bars">{timeline.map((r) => { const max = Math.max(1, ...timeline.map((x) => x.count)); return <div className="bar-row" key={r.name}><span>{r.name}</span><div className="bar-track"><div className={`bar-fill ${r.color || ''}`} style={{ width: `${(r.count / max) * 100}%` }} /></div><b>{r.count}</b></div>; })}</div>
      </Card>
      <Card title="Doses taken - last 14 days">
        <p className="muted" style={{ margin: 0 }}>{totalDoses === 0 ? 'No doses recorded yet. Use "Use 1" on a medicine to track it.' : `${totalDoses} dose${totalDoses === 1 ? '' : 's'} recorded across the household.`}</p>
        <div className="columns" role="img" aria-label="Doses per day for the last 14 days">{data.usage.map((u) => <div className="col" key={u.date}>{u.doses > 0 && <b>{u.doses}</b>}<div className="stick" style={{ height: `${(u.doses / maxDose) * 100}%` }} /><span>{u.date.slice(8)}</span></div>)}</div>
      </Card>
      <Card title="Waste check">
        <p style={{ fontSize: '1.1rem' }}><b>{data.waste.discardedExpired}</b> medicine{data.waste.discardedExpired === 1 ? '' : 's'} thrown away expired</p>
        <p className="muted">{data.totals.expired > 0 ? `${data.totals.expired} more expired medicine${data.totals.expired === 1 ? ' is' : 's are'} still in your cabinet.` : 'Nothing expired in your cabinet right now. 👏'}</p>
        <p className="muted small">Tip: a shorter reminder window means fewer surprises. Check "Expiring soon" every month.</p>
      </Card>
      <Card title="Stock forecasting (last 30 days)">
        {(!data.forecast || data.forecast.length === 0) ? (
          <p className="muted">Record doses over a few days to see when medicines will run out or expire unused.</p>
        ) : (
          <>
            {data.forecastSummary?.expiringBeforeUsedCount > 0 && (
              <Alert type="warning">
                <b>{data.forecastSummary.expiringBeforeUsedCount}</b> medicine{data.forecastSummary.expiringBeforeUsedCount === 1 ? '' : 's'} will expire before remaining stock is used up at the current pace.
              </Alert>
            )}
            {data.forecast.map((f) => (
              <div className="list-item" key={f.id}>
                <div className="grow">
                  <Link to={`/medicines/${f.id}`}><b>{f.name}</b></Link>
                  <div className="small muted">
                    {f.dailyUsage} {f.unit}/day · runs out in about <b>{f.daysUntilRunOut}</b> day{f.daysUntilRunOut === 1 ? '' : 's'}
                    {f.willExpireBeforeUsed ? ` · expires in ${f.daysLeft} day${f.daysLeft === 1 ? '' : 's'} (~${f.estimatedWasteUnits} ${f.unit} unused)` : ''}
                  </div>
                </div>
                {f.willExpireBeforeUsed
                  ? <span className="badge expiring">Expires first</span>
                  : <span className="badge good">On track</span>}
              </div>
            ))}
          </>
        )}
      </Card>
    </div>
  );
}

export default function InsightsPage() {
  return (
    <>
      <PageHeader title="Insights & reminders" subtitle="How your cabinet is doing, and when you'll be warned" />
      <Reminders />
      <h2 style={{ margin: '24px 0 12px' }}>Insights</h2>
      <Insights />
    </>
  );
}
