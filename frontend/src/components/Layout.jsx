import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth, ROLES as R } from '../auth.jsx';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { Modal } from './ui.jsx';
import AttendanceClock from './AttendanceClock.jsx';

const NAV = [
  ['/', 'Dashboard', [R.ADMIN, R.VET, R.OPERATOR, R.SYSADMIN], true],
  ['/my-tasks', 'My tasks', [R.WORKER]],
  ['/production', 'Production', [R.ADMIN, R.WORKER, R.SYSADMIN]],
  ['/payroll', 'Payroll', [R.SYSADMIN]],
  ['/my-payslips', 'My payslips', [R.ADMIN, R.WORKER, R.VET, R.OPERATOR]],
  ['/workforce', 'Workforce', [R.ADMIN, R.SYSADMIN]],
  ['/livestock', 'Livestock', [R.ADMIN, R.VET, R.SYSADMIN]],
  ['/machinery', 'Machinery', [R.ADMIN, R.OPERATOR, R.SYSADMIN]],
  ['/structures', 'Structures', [R.ADMIN, R.SYSADMIN]],
  ['/alerts', 'Alerts', [R.ADMIN, R.VET, R.OPERATOR, R.SYSADMIN]],
  ['/thresholds', 'Thresholds', [R.ADMIN, R.SYSADMIN]],
  ['/reports', 'Reports', [R.ADMIN, R.VET, R.SYSADMIN]],
  ['/devices', 'IoT devices', [R.ADMIN, R.SYSADMIN]],
  ['/users', 'Users', [R.SYSADMIN]],
  ['/audit', 'Audit log', [R.ADMIN, R.SYSADMIN]],
];

export default function Layout() {
  const { user, logout, is } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const canSeeAlerts = is(R.ADMIN, R.VET, R.OPERATOR, R.SYSADMIN);
  const { data } = useLoad(() => (canSeeAlerts ? api('/alerts?active=1&limit=200') : Promise.resolve([])), [canSeeAlerts], 15000);
  const open = (data ?? []).filter((a) => a.status !== 'acknowledged').length;
  useEffect(() => {
    const closeMenu = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', closeMenu);
    return () => window.removeEventListener('keydown', closeMenu);
  }, []);

  const confirmSignOut = async () => {
    setConfirmLogout(false);
    setMenuOpen(false);
    await logout();
  };

  return (
    <div className="shell">
      <header className="mobile-header">
        <button
          className="menu-toggle"
          type="button"
          aria-label="Open navigation menu"
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span /><span /><span />
        </button>
        <strong>SAFM</strong>
      </header>
      {menuOpen && (
        <button
          className="nav-backdrop"
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={`side${menuOpen ? ' nav-open' : ''}`}>
        <div className="side-top">
          <div className="brand">SAFM<small>Smart Agricultural Farm Management</small></div>
          <button
            className="side-close"
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMenuOpen(false)}
          >
            &times;
          </button>
        </div>
        <nav id="primary-navigation" aria-label="Main navigation">
          {NAV.filter(([, , roles]) => roles.includes(user.role)).map(([to, label, , end]) => (
            <NavLink key={to} to={to} end={end} onClick={() => setMenuOpen(false)}>
              {label}{to === '/alerts' && open > 0 ? ` (${open})` : ''}
            </NavLink>
          ))}
        </nav>
        <div className="who">
          <div className="who-details"><strong>{user.full_name}</strong><span>{user.role}</span></div>
          <button className="ghost sign-out" onClick={() => setConfirmLogout(true)}>Sign out</button>
        </div>
      </aside>
      <main className="main">
        {is(R.ADMIN, R.VET, R.OPERATOR) && <AttendanceClock />}
        <Outlet />
      </main>
      {confirmLogout && (
        <Modal title="Sign out?" onClose={() => setConfirmLogout(false)}>
          <p>Are you sure you want to sign out of SAFM?</p>
          <div className="row modal-actions">
            <button type="button" className="danger" onClick={confirmSignOut}>Sign out</button>
            <button type="button" className="ghost" onClick={() => setConfirmLogout(false)}>Cancel</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
