import { Link } from 'react-router-dom';
import { alertsApi } from '../../api';
import { Alert, Button, Card, EmptyState, PageHeader, SkeletonList, StatusBadge } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import useFetch from '../../hooks/useFetch';
import { ACTION_LABEL, daysText, timeAgo } from '../../utils/format';

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => alertsApi.dashboard());
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  if (loading && !data) return <SkeletonList />;
  if (error) return <Alert type="error">{error} <Button variant="link" onClick={reload}>Try again</Button></Alert>;
  const c = data.counts;
  const allClear = c.total > 0 && c.expired === 0 && c.expiring === 0 && c.low === 0;

  return (
    <>
      <PageHeader title={`${greet}, ${user.name.split(' ')[0]}`} subtitle={c.total === 0 ? 'Let\'s set up your medicine cabinet.' : allClear ? 'Everything is in date and well stocked. 🎉' : 'Here is what needs your attention today.'}>
        <Link to="/medicines/new" className="btn">＋ Add medicine</Link>
      </PageHeader>
      <div className="stat-grid">
        <Link to="/medicines" className="stat total"><div className="num">{c.total}</div><div className="lbl">💊 Medicines</div></Link>
        <Link to="/alerts?tab=expired" className="stat expired"><div className="num">{c.expired}</div><div className="lbl">⛔ Expired</div></Link>
        <Link to="/alerts?tab=expiring" className="stat expiring"><div className="num">{c.expiring}</div><div className="lbl">⏳ Expiring in {data.expiryLeadDays} days</div></Link>
        <Link to="/alerts?tab=low" className="stat low"><div className="num">{c.low}</div><div className="lbl">⬇ Running low</div></Link>
      </div>
      {data.unreadNotifications > 0 && <Alert type="info">You have {data.unreadNotifications} unread notification{data.unreadNotifications === 1 ? '' : 's'}. <Link to="/alerts?tab=notifications">Read them</Link></Alert>}
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <Card title="Needs attention" actions={<Link to="/alerts">See all</Link>}>
          {c.total === 0 ? <EmptyState icon="💊" title="No medicines yet" action={<Link to="/medicines/new" className="btn">Add your first medicine</Link>}>Add what you have at home. It takes about a minute.</EmptyState>
            : data.needsAttention.length === 0 ? <EmptyState icon="✅" title="All clear">Nothing is expired, expiring or running low.</EmptyState>
            : data.needsAttention.map((m) => (
              <Link key={m.id} to={`/medicines/${m.id}`} className="list-item" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className="grow"><b>{m.name}</b><div className="small muted">{daysText(m.daysLeft)} · {m.quantity} {m.unit} left</div></div><StatusBadge status={m.status} />
              </Link>))}
        </Card>
        <Card title="Recent activity">
          {data.recentActivity.length === 0 ? <p className="muted">Nothing yet.</p> : data.recentActivity.map((a) => (
            <div className="list-item" key={a.id}><div className="grow"><b>{a.actorName}</b> · {ACTION_LABEL[a.action] || a.action}{a.entityLabel ? <>: <span className="muted">{a.entityLabel}</span></> : null}</div><span className="small muted">{timeAgo(a.createdAt)}</span></div>))}
        </Card>
      </div>
    </>
  );
}
