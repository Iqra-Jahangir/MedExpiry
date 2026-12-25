import { useState } from 'react';
import { authApi } from '../../api';
import { Alert, Button, Card, Input, PageHeader, Textarea } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage } from '../../utils/format';

export default function ProfilePage() {
  const { user, setUser, isAdmin } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [allergies, setAllergies] = useState(user.allergies || '');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [emailOn, setEmailOn] = useState(user.emailReminders !== false);
  const [large, setLarge] = useState(document.body.classList.contains('large-text'));

  const saveName = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return setErrors({ name: 'Name must be at least 2 characters' });
    setErrors({}); setBusy('name');
    try { setUser(await authApi.updateProfile({ name: name.trim() })); toast.success('Name updated'); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
  };
  const saveAllergies = async (e) => {
    e.preventDefault();
    setBusy('allergies');
    try {
      const u = await authApi.updateProfile({ allergies: allergies.trim() || null });
      setUser(u); setAllergies(u.allergies || '');
      toast.success('Allergies saved for your doctor-visit summary');
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
  };
  const savePw = async (e) => {
    e.preventDefault();
    const er = {};
    if (!pw.currentPassword) er.currentPassword = 'Enter your current password';
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(pw.newPassword)) er.newPassword = 'Use at least 8 characters with a letter and a number';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy('pw');
    try { await authApi.changePassword(pw); toast.success('Password changed'); setPw({ currentPassword: '', newPassword: '' }); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
  };
  const toggleEmail = async () => {
    setBusy('email');
    try {
      const u = await authApi.updateProfile({ emailReminders: !emailOn });
      setUser(u); setEmailOn(u.emailReminders);
      toast.success(u.emailReminders ? 'Daily email reminders are on' : 'Daily email reminders are off');
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
  };
  const sendTest = async () => {
    setBusy('test');
    try {
      const r = await authApi.sendTestEmail();
      if (r.sent) toast.success(`Test email sent to ${r.to}. Check your inbox (and the spam folder).`);
      else toast.info('Email is not set up on the server yet, so the message was printed in the server log instead.');
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(''); }
  };
  const toggleLarge = () => {
    const next = !large;
    document.body.classList.toggle('large-text', next);
    try { localStorage.setItem('medexpiry_large_text', next ? '1' : '0'); } catch { /* ignore */ }
    setLarge(next);
  };

  return (
    <>
      <PageHeader title="My profile" subtitle={`${user.email} · ${isAdmin ? 'Household admin' : 'Household member'}`} />
      <Card title="Your name"><form onSubmit={saveName} noValidate><Input label="Name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} /><Button type="submit" loading={busy === 'name'}>Save name</Button></form></Card>
      <Card title="Known allergies">
        <p className="muted">Shown on the printable Doctor-visit summary so you don't forget anything at appointments.</p>
        <form onSubmit={saveAllergies} noValidate>
          <Textarea label="Medicine or other allergies (optional)" value={allergies} onChange={(e) => setAllergies(e.target.value)} maxLength={500} placeholder="e.g. Penicillin, sulfa drugs, ibuprofen" />
          <Button type="submit" loading={busy === 'allergies'}>Save allergies</Button>
        </form>
      </Card>
      <Card title="Email reminders">
        <p className="muted">A short morning email with your new alerts: expired, expiring soon and running low. It goes to <strong>{user.email}</strong>, and nothing is sent on days with nothing new.</p>
        <div className="row">
          <Button variant={emailOn ? 'primary' : 'secondary'} onClick={toggleEmail} loading={busy === 'email'} aria-pressed={emailOn}>{emailOn ? '✔ Daily email reminders are on' : 'Turn on daily email reminders'}</Button>
          <Button variant="secondary" onClick={sendTest} loading={busy === 'test'}>Send me a test email</Button>
        </div>
      </Card>
      <Card title="Reading comfort">
        <p className="muted">Make all text larger across the app.</p>
        <Button variant={large ? 'primary' : 'secondary'} onClick={toggleLarge} aria-pressed={large}>{large ? '✔ Large text is on' : 'Turn on large text'}</Button>
      </Card>
      <Card title="Change password">
        <form onSubmit={savePw} noValidate>
          <Input label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} error={errors.currentPassword} />
          <Input label="New password" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} error={errors.newPassword} hint="At least 8 characters, with a letter and a number" />
          <Button type="submit" loading={busy === 'pw'}>Change password</Button>
        </form>
      </Card>
      {!isAdmin && <Alert type="info">You are a member of this household. Admins can manage members, categories and reminders.</Alert>}
    </>
  );
}
