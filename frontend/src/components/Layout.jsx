import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { notificationApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { timeAgo } from '../utils/format';
import { initials } from '../utils/person';
import Icon from './icons';

const SECTIONS = [
  { label: 'Main menu', items: [
    { to: '/', icon: 'home', label: 'Dashboard', end: true },
    { to: '/medicines', icon: 'pill', label: 'Medicines' },
    { to: '/alerts', icon: 'bell', label: 'Alerts' },
    { to: '/family', icon: 'users', label: 'Family' },
  ] },
  { label: 'Care', items: [
    { to: '/courses', icon: 'clock', label: 'Dose courses' },
    { to: '/doctor-summary', icon: 'clipboard', label: 'Doctor visit' },
  ] },
  { label: 'Reports', items: [
    { to: '/insights', icon: 'chart', label: 'Insights' },
    { to: '/activity', icon: 'activity', label: 'Activity log', admin: true },
  ] },
  { label: 'Manage', items: [
    { to: '/household', icon: 'building', label: 'Household' },
    { to: '/profile', icon: 'user', label: 'My profile' },
  ] },
];
const MOBILE_NAV = [
  { to: '/', icon: 'home', label: 'Home', end: true },
  { to: '/medicines', icon: 'pill', label: 'Medicines' },
  { to: '/alerts', icon: 'bell', label: 'Alerts' },
  { to: '/family', icon: 'users', label: 'Family' },
  { to: '/insights', icon: 'chart', label: 'Insights' },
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
      <button className="pill-btn" onClick={toggle} aria-label={`Notifications, ${count} unread`} aria-expanded={open}>
        <Icon name="bell" />{count > 0 && <span className="bubble">{count > 99 ? '99+' : count}</span>}
      </button>
      {open && (
        <div className="dropdown">
          {items.length === 0 && <div style={{ padding: 16 }} className="muted">You're all caught up 🎉</div>}
          {items.map((n) => <Link key={n.id} to="/alerts?tab=notifications" onClick={() => setOpen(false)}><span><span className="small muted">{timeAgo(n.createdAt)}</span><br />{n.message}</span></Link>)}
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
      <button className="userchip" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Account menu">
        <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
        <span className="who hide-mobile"><b>{user.name}</b><span>{isAdmin ? 'Admin' : 'Member'}</span></span>
      </button>
      {open && (
        <div className="dropdown" onClick={() => setOpen(false)}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}><b>{user.name}</b><br /><span className="small muted">{user.email}</span></div>
          <Link to="/profile"><Icon name="user" size={18} /> My profile</Link>
          <Link to="/household"><Icon name="building" size={18} /> Household</Link>
          <Link to="/doctor-summary"><Icon name="clipboard" size={18} /> Doctor summary</Link>
          {isAdmin && <Link to="/activity"><Icon name="activity" size={18} /> Activity log</Link>}
          <button onClick={() => { logout(); nav('/login'); }}><Icon name="logout" size={18} /> Log out</button>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { isAdmin } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [q, setQ] = useState('');
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <Link to="/" className="brand-logo"><span className="mark"><Icon name="mark" size={24} /></span>MedExpiry</Link>
        {SECTIONS.map((s) => {
          const items = s.items.filter((n) => !n.admin || isAdmin);
          return (
            <div key={s.label}>
              <div className="nav-label">{s.label}</div>
              {items.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className="navlink"><span className="nav-ico"><Icon name={n.icon} size={19} /></span>{n.label}</NavLink>)}
            </div>
          );
        })}
      </nav>
      <div className="content">
        <header className="topbar">
          <Link to="/" className="logo-mobile"><span className="mark"><Icon name="mark" size={20} /></span>MedExpiry</Link>
          <form className="searchpill hide-mobile" role="search" onSubmit={(e) => { e.preventDefault(); nav(`/medicines?search=${encodeURIComponent(q)}`); }}>
            <Icon name="search" size={19} />
            <input aria-label="Search medicines" placeholder="Search medicines…" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <div className="topbar-actions">
            {!pathname.startsWith('/medicines') && <Link to="/medicines/new" className="btn" aria-label="Add medicine"><Icon name="plus" size={19} /><span className="hide-mobile">Add medicine</span></Link>}
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <main className="main" id="main"><Outlet /></main>
        <footer className="footer">MedExpiry helps you keep track of medicines. It is not medical advice - always follow your doctor's or pharmacist's instructions.</footer>
      </div>
      <nav className="bottom-nav" aria-label="Main (mobile)">{MOBILE_NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end}><Icon name={n.icon} size={22} />{n.label}</NavLink>)}</nav>
    </div>
  );
}
