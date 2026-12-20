import { useState } from 'react';
import { Link } from 'react-router-dom';
import { auditApi, householdApi } from '../../api';
import { Alert, Button, Card, EmptyState, PageHeader, Select, SkeletonList, Table, Input } from '../../components/ui';
import useFetch from '../../hooks/useFetch';
import { ACTION_LABEL, formatDateTime } from '../../utils/format';
import { describeEntry } from '../inventory/MedicineDetailsPage';

/** Admin-only screen: who did what, to which record, and when. */
export default function AuditLogPage() {
  const [f, setF] = useState({ action: '', userId: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const members = useFetch(() => householdApi.members());
  const log = useFetch(() => auditApi.list({ page, limit: 15, action: f.action || undefined, userId: f.userId || undefined, from: f.from || undefined, to: f.to || undefined }), [page, f.action, f.userId, f.from, f.to]);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setPage(1); };
  const pages = log.data ? Math.max(1, Math.ceil(log.data.total / log.data.limit)) : 1;

  return (
    <>
      <PageHeader title="Activity log" subtitle="A permanent record of every change made in your household" />
      <div className="filters" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <Select label="What happened" value={f.action} onChange={set('action')}><option value="">Everything</option>{Object.entries(ACTION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select label="Who" value={f.userId} onChange={set('userId')}><option value="">Everyone</option>{(members.data || []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>
        <Input label="From" type="date" value={f.from} onChange={set('from')} />
        <Input label="To" type="date" value={f.to} onChange={set('to')} />
      </div>
      {log.error && <Alert type="error">{log.error}</Alert>}
      {log.loading && !log.data ? <SkeletonList /> : log.data && (
        <Card>{log.data.items.length === 0 ? <EmptyState icon="📜" title="Nothing here">No activity matches these filters.</EmptyState> : (
          <>
            <Table rows={log.data.items} columns={[
              { key: 'when', header: 'When', render: (e) => formatDateTime(e.createdAt) },
              { key: 'who', header: 'Who', render: (e) => <b>{e.actorName}</b> },
              { key: 'action', header: 'Action', render: (e) => ACTION_LABEL[e.action] || e.action },
              { key: 'rec', header: 'Record', render: (e) => e.entityType === 'Medicine' && e.action !== 'MEDICINE_DELETE' && e.entityId ? <Link to={`/medicines/${e.entityId}`}>{e.entityLabel}</Link> : e.entityLabel || '–' },
              { key: 'det', header: 'Details', render: (e) => <span className="muted small">{describeEntry(e)}</span> },
            ]} />
            <div className="row between" style={{ marginTop: 12 }}>
              <span className="muted small">{log.data.total} entr{log.data.total === 1 ? 'y' : 'ies'} · page {page} of {pages}</span>
              <div className="row"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Newer</Button><Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Older →</Button></div>
            </div>
          </>
        )}</Card>
      )}
    </>
  );
}
