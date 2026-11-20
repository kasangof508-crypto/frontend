import { useNavigate } from 'react-router-dom';
import { ROLES } from '../auth.jsx';

const roleOptions = [
  { role: ROLES.SYSADMIN, description: 'Manage system users, devices, and settings.' },
  { role: ROLES.ADMIN, description: 'Oversee farm operations, teams, and reports.' },
  { role: ROLES.OPERATOR, description: 'Operate farm machinery and track maintenance.' },
  { role: ROLES.WORKER, description: 'View assigned field work and update its progress.' },
  { role: ROLES.VET, description: 'Monitor livestock health and record examinations.' },
];

export default function RoleSelect() {
  const navigate = useNavigate();

  return (
    <main className="login role-page">
      <section className="card role-card">
        <h1>Welcome to SAFM</h1>
        <p className="muted">Smart Agricultural Farm Management System</p>
        <h2>Select your role</h2>
        <p className="muted">Choose your role to continue to sign in.</p>
        <div className="role-options">
          {roleOptions.map(({ role, description }) => (
            <button
              className="role-option"
              key={role}
              type="button"
              onClick={() => navigate('/login', { state: { role } })}
            >
              <span className="role-option-title">{role}</span>
              <span className="role-option-description">{description}</span>
              <span className="role-option-arrow" aria-hidden="true">→</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
