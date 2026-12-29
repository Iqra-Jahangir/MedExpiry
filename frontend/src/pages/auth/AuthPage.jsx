import { useState } from 'react';
import Icon from '../../components/icons';
import { Alert, Button, Input } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { errorMessage } from '../../utils/format';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthPage() {
  const { login, register } = useAuth();
  const [tab, setTab] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', mode: 'create', householdName: '', inviteCode: '' });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const validate = () => {
    const e = {};
    if (tab === 'register' && form.name.trim().length < 2) e.name = 'Please enter your name';
    if (!EMAIL.test(form.email)) e.email = 'Enter a valid email address, like name@example.com';
    if (tab === 'register' && !/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(form.password)) e.password = 'Use at least 8 characters with a letter and a number';
    if (tab === 'login' && !form.password) e.password = 'Enter your password';
    if (tab === 'register' && form.mode === 'create' && form.householdName.trim().length < 2) e.householdName = 'Give your household a name, e.g. "The Khan Family"';
    if (tab === 'register' && form.mode === 'join' && form.inviteCode.trim().length < 6) e.inviteCode = 'Enter the 6-character code from your household admin';
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    setApiError('');
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (tab === 'login') await login({ email: form.email, password: form.password });
      else await register({ name: form.name, email: form.email, password: form.password, mode: form.mode, ...(form.mode === 'create' ? { householdName: form.householdName } : { inviteCode: form.inviteCode }) });
    } catch (err) { setApiError(errorMessage(err)); } finally { setBusy(false); }
  };

  const fill = (email, password) => setForm({ ...form, email, password });

  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <div className="brand"><div className="mark" aria-hidden><Icon name="mark" size={34} /></div><h1>MedExpiry</h1><p className="muted">Know what's in your medicine cabinet before it expires.</p></div>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'login'} className={`tab${tab === 'login' ? ' on' : ''}`} onClick={() => { setTab('login'); setErrors({}); setApiError(''); }}>Log in</button>
          <button role="tab" aria-selected={tab === 'register'} className={`tab${tab === 'register' ? ' on' : ''}`} onClick={() => { setTab('register'); setErrors({}); setApiError(''); }}>Create account</button>
        </div>
        {apiError && <Alert type="error">{apiError}</Alert>}
        <form onSubmit={submit} noValidate>
          {tab === 'register' && <Input label="Your name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />}
          <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
          <Input label="Password" type="password" autoComplete={tab === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={set('password')} error={errors.password} hint={tab === 'register' ? 'At least 8 characters, with a letter and a number' : undefined} />
          {tab === 'register' && (
            <>
              <div className="radio-cards" role="radiogroup" aria-label="Household">
                <label className={form.mode === 'create' ? 'on' : ''}><input type="radio" name="mode" checked={form.mode === 'create'} onChange={() => setForm({ ...form, mode: 'create' })} />Start a new household</label>
                <label className={form.mode === 'join' ? 'on' : ''}><input type="radio" name="mode" checked={form.mode === 'join'} onChange={() => setForm({ ...form, mode: 'join' })} />Join with a code</label>
              </div>
              {form.mode === 'create'
                ? <Input label="Household name" value={form.householdName} onChange={set('householdName')} error={errors.householdName} hint="You'll be the admin and can invite family later." />
                : <Input label="Invite code" value={form.inviteCode} onChange={(e) => setForm({ ...form, inviteCode: e.target.value.toUpperCase() })} maxLength={8} error={errors.inviteCode} />}
            </>
          )}
          <Button type="submit" loading={busy} style={{ width: '100%' }}>{tab === 'login' ? 'Log in' : 'Create my account'}</Button>
        </form>
        {tab === 'login' && (
          <div className="demo-box">
            <b>Demo accounts</b> (after running the seed script):<br />
            <button type="button" className="btn btn-link btn-sm" onClick={() => fill('demoadmin@medexpiry.com', 'Admin@123')}>Use admin</button>
            <button type="button" className="btn btn-link btn-sm" onClick={() => fill('demomember@medexpiry.com', 'Member@123')}>Use member</button>
          </div>
        )}
      </div>
    </div>
  );
}
