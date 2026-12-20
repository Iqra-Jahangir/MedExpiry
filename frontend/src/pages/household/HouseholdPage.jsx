import { useState } from 'react';
import { householdApi } from '../../api';
import { Alert, Button, Card, ConfirmDialog, Input, PageHeader, SkeletonList, Table } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import useFetch from '../../hooks/useFetch';
import { errorMessage, formatDate } from '../../utils/format';

export default function HouseholdPage() {
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const hh = useFetch(() => householdApi.me());
  const members = useFetch(() => householdApi.members());
  const [name, setName] = useState(null);
  const [toRemove, setToRemove] = useState(null);
  const [busy, setBusy] = useState(false);

  const act = async (fn, ok) => {
    setBusy(true);
    try { await fn(); toast.success(ok); hh.reload(); members.reload(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); setToRemove(null); }
  };
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast.success('Copied!'); } catch { toast.info(`Your code: ${text}`); } };

  if (hh.loading && !hh.data) return <SkeletonList />;
  if (hh.error) return <Alert type="error">{hh.error}</Alert>;
  const h = hh.data;

  return (
    <>
      <PageHeader title={h.name} subtitle={`${h.memberCount} member${h.memberCount === 1 ? '' : 's'} sharing one medicine cabinet`} />
      {isAdmin && (
        <>
          <Card title="Invite family">
            <p className="muted">Share this code. Anyone who signs up with it joins your household as a member.</p>
            <div className="row"><span className="code-box" aria-label={`Invite code ${h.inviteCode}`}>{h.inviteCode}</span>
              <Button variant="secondary" onClick={() => copy(h.inviteCode)}>Copy</Button>
              <Button variant="secondary" loading={busy} onClick={() => act(householdApi.regenerateCode, 'New invite code created. The old one no longer works.')}>Make a new code</Button></div>
          </Card>
          <Card title="Household name">
            <form className="row" onSubmit={(e) => { e.preventDefault(); if ((name ?? h.name).trim().length >= 2) act(() => householdApi.rename(name.trim()), 'Household renamed'); }}>
              <div className="grow"><Input label="Name" value={name ?? h.name} onChange={(e) => setName(e.target.value)} maxLength={60} /></div>
              <Button type="submit" loading={busy} disabled={name === null || name.trim() === h.name} style={{ marginTop: 6 }}>Save</Button>
            </form>
          </Card>
        </>
      )}
      <Card title="Members">
        {members.loading && !members.data ? <SkeletonList n={2} /> : (
          <Table rows={members.data || []} columns={[
            { key: 'name', header: 'Name', render: (m) => <b>{m.name}{m.id === user.id ? ' (you)' : ''}</b> },
            { key: 'email', header: 'Email' },
            { key: 'joined', header: 'Joined', render: (m) => formatDate(m.createdAt) },
            { key: 'role', header: 'Role', render: (m) => isAdmin && m.id !== user.id
              ? <select className="input" aria-label={`Role for ${m.name}`} value={m.role} onChange={(e) => act(() => householdApi.setRole(m.id, e.target.value), `${m.name} is now ${e.target.value === 'ADMIN' ? 'an admin' : 'a member'}`)}><option value="MEMBER">Member</option><option value="ADMIN">Admin</option></select>
              : <span className={`badge ${m.role === 'ADMIN' ? 'low' : 'good'}`}>{m.role === 'ADMIN' ? 'Admin' : 'Member'}</span> },
            ...(isAdmin ? [{ key: 'x', header: '', className: 'actions', render: (m) => m.id !== user.id && <Button variant="danger" size="sm" onClick={() => setToRemove(m)}>Remove</Button> }] : []),
          ]} />
        )}
        {!isAdmin && <p className="muted small" style={{ marginTop: 12 }}>Only household admins can invite or remove people.</p>}
      </Card>
      {toRemove && <ConfirmDialog danger title={`Remove ${toRemove.name}?`} message="They will lose access to this household's medicines right away. Their past activity stays in the log." confirmText="Remove" loading={busy} onClose={() => setToRemove(null)} onConfirm={() => act(() => householdApi.removeMember(toRemove.id), `${toRemove.name} was removed`)} />}
    </>
  );
}
