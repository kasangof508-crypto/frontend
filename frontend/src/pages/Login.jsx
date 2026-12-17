import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Msg } from '../components/ui.jsx';

const LOGIN_ROLES = ['Farm Administrator', 'Field Worker', 'Veterinarian', 'Machinery Operator', 'System Administrator'];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const selectedRole = state?.role;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await login(email.trim(), password, selectedRole); } catch (err) { setError(err.message); setBusy(false); }
  };
  if (!LOGIN_ROLES.includes(selectedRole)) return <Navigate to="/" replace />;
  return (
    <div className="login">
      <form className="card" onSubmit={submit}>
        <h1>SAFM</h1>
        <p className="muted">Smart Agricultural Farm Management System</p>
        {state?.role && <p className="login-role">Signing in as <strong>{state.role}</strong></p>}
        <Msg error={error} />
        <label>Email<input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
        <label>Password
          <span className="password-field">
            <input type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            <button
              className="password-toggle"
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.3 2.3-2.6 3.5M6.2 6.2C3.9 7.7 2.8 9.8 2.5 12c.5 1.3 1.6 3.1 3.5 4.5A10 10 0 0012 19c1 0 2-.2 2.9-.5" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></svg>
              )}
            </button>
          </span>
        </label>
        <button style={{ width: '100%' }} disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
        <button className="ghost login-back" type="button" onClick={() => navigate('/')}>Change role</button>
      </form>
    </div>
  );
}
