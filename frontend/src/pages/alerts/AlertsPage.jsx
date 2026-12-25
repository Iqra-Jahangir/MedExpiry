import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { alertsApi, notificationApi } from '../../api';
import { Alert, Button, Card, EmptyState, PageHeader, SkeletonList, StatusBadge, Tabs } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import useFetch from '../../hooks/useFetch';
import { daysText, errorMessage, formatDate, timeAgo } from '../../utils/format';

const TABS = [
  { id: 'expiring', label: '⏳ Expiring soon' }, { id: 'expired', label: '⛔ Expired' }, { id: 'low', label: '⬇ Low stock' },
  { id: 'shopping', label: '🛒 Shopping list' }, { id: 'notifications', label: '🔔 Notifications' },
];
const EMPTY = {
  expiring: ['✅', 'Nothing is about to expire', 'Great - you will be warned here when something gets close.'],
  expired: ['🎉', 'No expired medicines', 'Your cabinet is clean.'],
  low: ['✅', 'Nothing is running low', 'Stock levels look fine.'],
};

function MedList({ type }) {
  const { data, loading, error, reload } = useFetch(() => alertsApi.list(type), [type]);
  if (loading && !data) return <SkeletonList n={3} />;
  if (error) return <Alert type="error">{error} <Button variant="link" onClick={reload}>Try again</Button></Alert>;
  if (!data.length) return <EmptyState icon={EMPTY[type][0]} title={EMPTY[type][1]}>{EMPTY[type][2]}</EmptyState>;
  return (
    <>
      {type === 'expired' && <Alert type="warning">Do not use expired medicines. Ask a pharmacist about safe disposal, then delete them here or replace them.</Alert>}
      {data.map((m) => (
        <div className="list-item" key={m.id}>
          <div className="grow"><Link to={`/medicines/${m.id}`}><b>{m.name}</b></Link><div className="small muted">{type === 'low' ? `${m.quantity} ${m.unit} left (warning at ${m.lowStockThreshold})` : `${daysText(m.daysLeft)} · ${formatDate(m.effectiveExpiryDate || m.expiryDate)}${m.expiredDueToOpening ? ' (after opening)' : ''}`}</div></div>
          <StatusBadge status={m.status} /><Link className="btn btn-sm btn-secondary" to={`/medicines/${m.id}`}>{type === 'low' ? 'Refill' : 'Open'}</Link>
        </div>))}
    </>
  );
}

function ShoppingList() {
  const toast = useToast();
  const { data, loading, error } = useFetch(() => alertsApi.shoppingList());
  if (loading && !data) return <SkeletonList n={3} />;
  if (error) return <Alert type="error">{error}</Alert>;
  if (!data.length) return <EmptyState icon="🛒" title="Nothing to buy">No medicine needs replacing or refilling right now.</EmptyState>;
  const copy = async () => {
    const text = 'Medicines to buy:\n' + data.map((i) => `- ${i.name} (${i.reason === 'EXPIRED' ? 'replace expired' : `refill, ${i.quantity} ${i.unit} left`})`).join('\n');
    try { await navigator.clipboard.writeText(text); toast.success('List copied - paste it into a message'); } catch { toast.error('Could not copy. Use the print button instead.'); }
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 8 }}><Button variant="secondary" size="sm" onClick={copy}>📋 Copy list</Button><Button variant="secondary" size="sm" onClick={() => window.print()}>🖨 Print</Button></div>
      {data.map((i) => <div className="list-item" key={i.id}><span className="ico" aria-hidden>{i.reason === 'EXPIRED' ? '🔁' : '➕'}</span><div className="grow"><b>{i.name}</b><div className="small muted">{i.hint}</div></div><span className={`badge ${i.reason === 'EXPIRED' ? 'expired' : 'low'}`}>{i.reason === 'EXPIRED' ? 'Replace' : 'Refill'}</span></div>)}
    </>
  );
}

function Notifications() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => notificationApi.list(false));
  const markAll = async () => { try { await notificationApi.markRead(); reload(); } catch (e) { toast.error(errorMessage(e)); } };
  const icon = { EXPIRED: '⛔', EXPIRING: '⏳', LOW_STOCK: '⬇' };
  if (loading && !data) return <SkeletonList n={3} />;
  if (error) return <Alert type="error">{error}</Alert>;
  if (!data.length) return <EmptyState icon="🔔" title="No notifications yet">You'll be told here when a medicine is about to expire or run out.</EmptyState>;
  const unread = data.filter((n) => !n.isRead).length;
  return (
    <>
      <div className="row between" style={{ marginBottom: 8 }}><span className="muted">{unread} unread</span><Button size="sm" variant="secondary" disabled={!unread} onClick={markAll}>✔ Mark all as read</Button></div>
      {data.map((n) => (
        <div key={n.id} className={`list-item${n.isRead ? '' : ' unread'}`}>
          <span className="ico" aria-hidden>{icon[n.type]}</span>
          <div className="grow">{n.medicineId ? <Link to={`/medicines/${n.medicineId}`}>{n.message}</Link> : n.message}<div className="small muted">{timeAgo(n.createdAt)}</div></div>
        </div>))}
    </>
  );
}

export default function AlertsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'expiring';
  return (
    <>
      <PageHeader title="Alerts" subtitle="What needs your attention" />
      <Tabs tabs={TABS} value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} />
      <Card>{tab === 'shopping' ? <ShoppingList /> : tab === 'notifications' ? <Notifications /> : <MedList key={tab} type={tab} />}</Card>
    </>
  );
}
