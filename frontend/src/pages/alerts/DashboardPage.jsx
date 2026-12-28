import { Link } from 'react-router-dom';
import { alertsApi } from '../../api';
import { DonutChart, MiniBars, MiniMeter, PillBars } from '../../components/charts';
import Icon from '../../components/icons';
import { Alert, Button, Card, EmptyState, PageHeader, SkeletonList, StatusBadge } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import useFetch from '../../hooks/useFetch';
import { ACTION_LABEL, daysText, timeAgo } from '../../utils/format';

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => alertsApi.dashboard());
  // charts are a bonus: if analytics or the family list fail, the rest of the dashboard still works
  const analytics = useFetch(() => alertsApi.analytics().catch(() => null));
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  if (loading && !data) return <SkeletonList />;
  if (error) return <Alert type="error">{error} <Button variant="link" onClick={reload}>Try again</Button></Alert>;
  const c = data.counts;
  const a = analytics.data;
  const good = Math.max(0, c.total - c.expired - c.expiring - c.low);
  const share = (n) => (c.total > 0 ? n / c.total : 0);
  const allClear = c.total > 0 && c.expired === 0 && c.expiring === 0 && c.low === 0;

  return (
    <>
      <PageHeader title={`${greet}, ${user.name.split(' ')[0]}!`} subtitle={c.total === 0 ? "Let's set up your medicine cabinet." : allClear ? 'Everything is in date and well stocked.' : 'Here is what needs your attention today.'} />

      <section className="panel" aria-label="Cabinet overview">
        <div className="panel-head"><h2>Cabinet overview</h2><Link to="/medicines" className="btn btn-secondary btn-sm">View all medicines</Link></div>
        <div className="stat-grid">
          <Link to="/medicines" className="stat total">
            <div className="stat-top"><span className="stat-ico"><Icon name="pill" size={19} /></span>Medicines</div>
            <div><div className="num">{c.total}</div><div className="lbl">{a ? `across ${a.byCategory.length} categor${a.byCategory.length === 1 ? 'y' : 'ies'}` : 'in your cabinet'}</div></div>
            {a ? <MiniBars values={a.byCategory.map((x) => x.count)} /> : <MiniMeter share={c.total ? 1 : 0} />}
          </Link>
          <Link to="/alerts?tab=expiring" className="stat expiring">
            <div className="stat-top"><span className="stat-ico"><Icon name="clock" size={19} /></span>Expiring soon</div>
            <div><div className="num">{c.expiring}</div><div className="lbl">within {data.expiryLeadDays} days</div></div>
            {a ? <MiniBars values={a.expiryTimeline.months.map((m) => m.count)} /> : <MiniMeter share={share(c.expiring)} />}
          </Link>
          <Link to="/alerts?tab=expired" className="stat expired">
            <div className="stat-top"><span className="stat-ico"><Icon name="warn" size={19} /></span>Expired</div>
            <div><div className="num">{c.expired}</div><div className="lbl">{c.expired ? 'dispose of safely' : 'nothing expired'}</div></div>
            <MiniMeter share={share(c.expired)} />
          </Link>
          <Link to="/alerts?tab=low" className="stat low">
            <div className="stat-top"><span className="stat-ico"><Icon name="chart" size={19} /></span>Running low</div>
            <div><div className="num">{c.low}</div><div className="lbl">{c.low ? 'time to restock' : 'well stocked'}</div></div>
            <MiniMeter share={share(c.low)} />
          </Link>
        </div>
      </section>

      {data.unreadNotifications > 0 && <Alert type="info">You have {data.unreadNotifications} unread notification{data.unreadNotifications === 1 ? '' : 's'}. <Link to="/alerts?tab=notifications">Read them</Link></Alert>}

      {c.total > 0 && (
        <div className="grid-2">
          <section className="panel" style={{ marginBottom: 0 }} aria-label="Cabinet health">
            <div className="panel-head"><h2>Cabinet health</h2></div>
            <DonutChart centerLabel="Total" centerValue={c.total} segments={[
              { label: 'In date', value: good, color: '#cfe6a0' },
              { label: 'Expiring soon', value: c.expiring, color: '#f3d58b' },
              { label: 'Expired', value: c.expired, color: '#f0b9b4' },
              { label: 'Running low', value: c.low, color: '#c5c9f0' },
            ]} />
          </section>
          <section className="panel" style={{ marginBottom: 0 }} aria-label="Doses taken">
            <div className="panel-head"><h2>Doses taken, last 14 days</h2><Link to="/insights" className="btn btn-secondary btn-sm">More insights</Link></div>
            {a ? (a.usage.some((u) => u.doses > 0)
              ? <PillBars data={a.usage.map((u) => ({ date: u.date, value: u.doses }))} />
              : <EmptyState icon="💧" title="No doses recorded yet">When someone uses a dose, it shows up here.</EmptyState>)
              : <p className="muted">The usage chart is not available right now.</p>}
          </section>
        </div>
      )}

      <div className="grid-2 even" style={{ marginTop: 18 }}>
        <Card title="Needs attention" actions={<Link to="/alerts">See all</Link>}>
          {c.total === 0 ? <EmptyState icon="💊" title="No medicines yet" action={<Link to="/medicines/new" className="btn">Add your first medicine</Link>}>Add what you have at home. It takes about a minute.</EmptyState>
            : data.needsAttention.length === 0 ? <EmptyState icon="✅" title="All clear">Nothing is expired, expiring or running low.</EmptyState>
            : data.needsAttention.map((m) => (
              <Link key={m.id} to={`/medicines/${m.id}`} className="list-item" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className="grow"><b>{m.name}</b><div className="small muted">{daysText(m.daysLeft)} · {m.quantity} {m.unit} left</div></div><StatusBadge status={m.status} />
              </Link>))}
        </Card>
        <Card title="Recent activity">
          {data.recentActivity.length === 0 ? <p className="muted">Nothing yet.</p> : data.recentActivity.map((x) => (
            <div className="list-item" key={x.id}><div className="grow"><b>{x.actorName}</b> · {ACTION_LABEL[x.action] || x.action}{x.entityLabel ? <>: <span className="muted">{x.entityLabel}</span></> : null}</div><span className="small muted">{timeAgo(x.createdAt)}</span></div>))}
        </Card>
      </div>
    </>
  );
}
