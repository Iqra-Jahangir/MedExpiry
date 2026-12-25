import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { categoryApi, medicineApi } from '../../api';
import { Alert, Button, Card, ConfirmDialog, EmptyState, Input, Modal, PageHeader, Select, SkeletonList, StatusBadge, Table } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import useDebounce from '../../hooks/useDebounce';
import useFetch from '../../hooks/useFetch';
import SafetyWarningDialog, { safetyWarningsFrom } from '../../components/SafetyWarnings';
import { STORAGE, daysText, errorMessage, formatDate } from '../../utils/format';

function CategoriesModal({ onClose, onChanged }) {
  const toast = useToast();
  const cats = useFetch(() => categoryApi.list());
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn, ok) => { setBusy(true); try { await fn(); toast.success(ok); setName(''); cats.reload(); onChanged(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); } };
  return (
    <Modal title="Categories" onClose={onClose}>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) run(() => categoryApi.create(name.trim()), 'Category added'); }}>
        <div className="grow"><Input label="New category" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></div>
        <Button type="submit" loading={busy} style={{ marginTop: 6 }}>Add</Button>
      </form>
      {cats.loading && !cats.data ? <SkeletonList n={3} /> : (cats.data || []).map((c) => (
        <div className="list-item" key={c.id}><span className="grow">{c.name} <span className="muted small">· {c.medicineCount} medicine{c.medicineCount === 1 ? '' : 's'}</span></span>
          <Button variant="danger" size="sm" disabled={busy} aria-label={`Delete ${c.name}`} onClick={() => run(() => categoryApi.remove(c.id), `"${c.name}" deleted`)}>Delete</Button></div>
      ))}
      <div className="modal-actions"><Button variant="secondary" onClick={onClose}>Done</Button></div>
    </Modal>
  );
}

export default function InventoryPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || '');
  const [filters, setFilters] = useState({ categoryId: '', status: params.get('status') || '', storage: '', sort: 'expiry' });
  const [showCats, setShowCats] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [safety, setSafety] = useState(null); // { med, payload } awaiting confirmation
  const q = useDebounce(search);
  const cats = useFetch(() => categoryApi.list());
  const meds = useFetch(() => medicineApi.list({ search: q || undefined, categoryId: filters.categoryId || undefined, status: filters.status || undefined, storage: filters.storage || undefined, sort: filters.sort }), [q, filters.categoryId, filters.status, filters.storage, filters.sort]);
  const setF = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); params.delete('search'); params.delete('status'); setParams(params, { replace: true }); };
  const filtering = q || filters.categoryId || filters.status || filters.storage;

  const useOne = async (m, confirmWarnings = false) => {
    setBusyId(m.id);
    try {
      const r = await medicineApi.use(m.id, { amount: 1, confirmWarnings });
      setSafety(null);
      toast.success(`Used 1 ${m.unit.replace(/s$/, '')} of ${m.name}. ${r.after} left.`);
      if (r.lowStockAlert) toast.info(`${m.name} is running low - added to your alerts.`);
      meds.reload();
    } catch (e) {
      const payload = safetyWarningsFrom(e);
      if (payload) setSafety({ med: m, payload }); else toast.error(errorMessage(e));
    } finally { setBusyId(null); }
  };
  const exportCsv = async () => {
    try {
      const blob = await medicineApi.exportCsv();
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'my-medicines.csv' });
      a.click(); URL.revokeObjectURL(a.href);
    } catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <>
      <PageHeader title="Medicines" subtitle="Everything in your household's cabinet">
        <Link to="/courses" className="btn btn-secondary">⏰ Dose courses</Link>
        <Link to="/doctor-summary" className="btn btn-secondary">🩺 Doctor summary</Link>
        <Button variant="secondary" onClick={exportCsv}>⬇ Export</Button>
        {isAdmin && <Button variant="secondary" onClick={() => setShowCats(true)}>Categories</Button>}
        <Link to="/medicines/new" className="btn">＋ Add medicine</Link>
      </PageHeader>
      <div className="filters" role="search">
        <Input label="Search" placeholder="Name, person or note…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select label="Category" value={filters.categoryId} onChange={setF('categoryId')}><option value="">All categories</option>{(cats.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
        <Select label="Status" value={filters.status} onChange={setF('status')}><option value="">Any status</option><option value="EXPIRED">Expired</option><option value="EXPIRING">Expiring soon</option><option value="LOW">Low stock</option><option value="GOOD">Good</option></Select>
        <Select label="Sort by" value={filters.sort} onChange={setF('sort')}><option value="expiry">Expiry date</option><option value="name">Name</option><option value="quantity">Quantity</option></Select>
      </div>
      {meds.error && <Alert type="error">{meds.error} <Button variant="link" onClick={meds.reload}>Try again</Button></Alert>}
      {meds.loading && !meds.data ? <SkeletonList /> : meds.data && (
        meds.data.length === 0 ? (
          <Card>{filtering
            ? <EmptyState icon="🔍" title="No medicines match" action={<Button variant="secondary" onClick={() => { setSearch(''); setFilters({ categoryId: '', status: '', storage: '', sort: 'expiry' }); }}>Clear filters</Button>}>Try a different search or clear the filters.</EmptyState>
            : <EmptyState icon="💊" title="Your cabinet is empty" action={<Link to="/medicines/new" className="btn">Add your first medicine</Link>}>Add what you have at home and MedExpiry will warn you before anything expires.</EmptyState>}</Card>
        ) : (
          <Card><div style={{ opacity: meds.loading ? 0.6 : 1 }}><Table rows={meds.data} columns={[
            { key: 'name', header: 'Medicine', render: (m) => <><Link to={`/medicines/${m.id}`}><b>{m.name}</b></Link><div className="small muted">{m.category?.name || 'Uncategorised'}{m.activeIngredient ? ` · ${m.activeIngredient}` : ''}{m.forWhom ? ` · for ${m.forWhom}` : ''}</div></> },
            { key: 'status', header: 'Status', render: (m) => <StatusBadge status={m.status} /> },
            { key: 'expiry', header: 'Expires', render: (m) => <>{formatDate(m.effectiveExpiryDate || m.expiryDate)}{m.expiredDueToOpening && <span className="small muted"> (opened)</span>}<div className="small muted">{daysText(m.daysLeft)}</div></> },
            { key: 'qty', header: 'Left', render: (m) => <b>{m.quantity} <span className="muted" style={{ fontWeight: 400 }}>{m.unit}</span></b> },
            { key: 'storage', header: 'Store', render: (m) => <span title={STORAGE[m.storage]?.label}>{STORAGE[m.storage]?.icon} <span className="small">{STORAGE[m.storage]?.label}</span></span> },
            { key: 'act', header: '', className: 'actions', render: (m) => <div className="row"><Button size="sm" variant="secondary" loading={busyId === m.id} disabled={m.quantity === 0 || m.isExpired} onClick={() => useOne(m)} aria-label={`Use one dose of ${m.name}`}>Use 1</Button><Link to={`/medicines/${m.id}`} className="btn btn-sm btn-secondary">Details</Link></div> },
          ]} /></div></Card>
        )
      )}
      {safety && <SafetyWarningDialog payload={safety.payload} busy={busyId === safety.med.id} onCancel={() => setSafety(null)} onConfirm={() => useOne(safety.med, true)} />}
      {showCats && <CategoriesModal onClose={() => setShowCats(false)} onChanged={() => { cats.reload(); meds.reload(); }} />}
    </>
  );
}
