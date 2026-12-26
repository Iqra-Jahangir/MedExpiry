import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { notificationApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { timeAgo } from '../utils/format';

const NAV = [
  { to: '/', icon: '🏠', label: 'Home', end: true },
  { to: '/medicines', icon: '💊', label: 'Medicines' },
  { to: '/alerts', icon: '🔔', label: 'Alerts' },
  { to: '/insights', icon: '📊', label: 'Insights' },
  { to: '/household', icon: '👨‍👩‍👧', label: 'Household' },
];

function NotificationBell() {
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const { pathname } = useLocation();

  useEffect(() => {
    const load = () => notificationApi.unreadCount().then((r) => setCount(r.count)).catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [pathname]);

  const toggle = async () => {
    if (!open) setItems((await notificationApi.list(true).catch(() => [])).slice(0, 5));
    setOpen(!open);
  };
  return (
    <div className="dropdown-wrap">
      <button className="btn-nav" onClick={toggle} aria-label={`Notifications, ${count} unread`} aria-expanded={open}>🔔{count > 0 && <span className="bubble">{count > 99 ? '99+' : count}</span>}</button>
      {open && (
        <div className="dropdown">
          {items.length === 0 && <div style={{ padding: 14 }} className="muted">You're all caught up 🎉</div>}
          {items.map((n) => <Link key={n.id} to="/alerts?tab=notifications" onClick={() => setOpen(false)}><span className="small muted">{timeAgo(n.createdAt)}</span><br />{n.message}</Link>)}
          <Link to="/alerts?tab=notifications" onClick={() => setOpen(false)}><b>See all notifications →</b></Link>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  return (
    <div className="dropdown-wrap">
      <button className="btn-nav" onClick={() => setOpen(!open)} aria-expanded={open}>👤 <span className="hide-mobile">{user.name.split(' ')[0]}</span></button>
      {open && (
        <div className="dropdown" onClick={() => setOpen(false)}>
          <div style={{ padding: '10px 14px' }}><b>{user.name}</b><br /><span className="small muted">{user.email} · {isAdmin ? 'Admin' : 'Member'}</span></div>
          <Link to="/profile">My profile</Link>
          <Link to="/doctor-summary">Doctor summary</Link>
          {isAdmin && <Link to="/activity">Activity log</Link>}
          <button onClick={() => { logout(); nav('/login'); }}>Log out</button>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { isAdmin } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const family = { to: '/family', icon: '🧒', label: 'Family' };
  const sideNav = [...NAV, family, { to: '/courses', icon: '⏰', label: 'Dose courses' }, { to: '/doctor-summary', icon: '🩺', label: 'Doctor visit' }];
  const items = isAdmin ? [...sideNav, { to: '/activity', icon: '📜', label: 'Activity' }] : sideNav;
  const link = (n) => <NavLink key={n.to} to={n.to} end={n.end}><span className="ico" aria-hidden>{n.icon}</span>{n.label}</NavLink>;
  return (
    <div className="shell">
      <header className="navbar">
        <Link to="/" className="logo">💊 MedExpiry</Link>
        <form className="hide-mobile" role="search" onSubmit={(e) => { e.preventDefault(); nav(`/medicines?search=${encodeURIComponent(q)}`); }}>
          <input className="input" style={{ minHeight: 38, width: 220 }} aria-label="Search medicines" placeholder="Search medicines…" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <Link to="/medicines/new" className="btn-nav" style={{ textDecoration: 'none' }}>＋ <span className="hide-mobile">Add medicine</span></Link>
        <NotificationBell />
        <UserMenu />
      </header>
      <nav className="sidebar" aria-label="Main">{items.map(link)}</nav>
      <main className="main" id="main"><Outlet /></main>
      <footer className="footer">MedExpiry helps you keep track of medicines. It is not medical advice - always follow your doctor's or pharmacist's instructions.</footer>
      <nav className="bottom-nav" aria-label="Main (mobile)">{[...NAV, family].map(link)}</nav>
    </div>
  );
}
