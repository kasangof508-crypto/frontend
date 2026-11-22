import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useLoad, fmt } from '../hooks.js';
import { Badge, Modal, Msg, PageSkeleton } from '../components/ui.jsx';

export default function Users() {
  const { user: me } = useAuth();
  const users = useLoad(() => api('/users'), []);
  const roles = useLoad(() => api('/users/roles'), []);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  if ((users.loading && !users.data) || (roles.loading && !roles.data)) return <PageSkeleton title="Users" />;
  const toggle = async (u) => { try { await api(`/users/${u.user_id}`, { method: 'PUT', body: { status: u.status === 'active' ? 'suspended' : 'active' } }); users.reload(); } catch (e) { setError(e.message); } };
  const remove = async (u) => { if (!window.confirm(`Delete ${u.full_name}? Personal details are anonymised; operational records are kept.`)) return; try { await api(`/users/${u.user_id}`, { method: 'DELETE' }); users.reload(); } catch (e) { setError(e.message); } };
  return (
    <div>
      <div className="head"><div><h1>Users</h1><div className="muted">Role-based access control</div></div><button onClick={() => setForm({})}>New user</button></div>
      <Msg error={error || users.error} />
      <div className="card scroll"><table>
        <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Language</th><th>Status</th><th>Last login</th><th /></tr></thead>
        <tbody>{(users.data ?? []).map((u) => (
          <tr key={u.user_id}><td>{u.full_name}</td><td>{u.email}</td><td>{u.phone}</td><td>{u.role_name}</td><td>{u.preferred_language}</td><td><Badge v={u.status} /></td><td className="muted">{fmt(u.last_login_at)}</td>
            <td style={{ whiteSpace: 'nowrap' }}><button className="sm ghost" onClick={() => setForm(u)}>Edit</button>{' '}
              {u.user_id !== me.user_id && <><button className="sm ghost" onClick={() => toggle(u)}>{u.status === 'active' ? 'Suspend' : 'Activate'}</button>{' '}<button className="sm danger" onClick={() => remove(u)}>Delete</button></>}</td></tr>))}</tbody>
      </table></div>
      {form && <UserForm u={form} roles={roles.data ?? []} onClose={() => setForm(null)} onSaved={() => { setForm(null); users.reload(); }} />}
    </div>
  );
}

function UserForm({ u, roles, onClose, onSaved }) {
  const isNew = !u.user_id;
  const [f, setF] = useState({ full_name: u.full_name ?? '', email: u.email ?? '', phone: u.phone ?? '+254', role_id: u.role_id ?? roles[0]?.role_id ?? '', preferred_language: u.preferred_language ?? 'en', password: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault(); setError('');
    try {
      const body = { full_name: f.full_name, phone: f.phone, role_id: Number(f.role_id), preferred_language: f.preferred_language };
      if (isNew) await api('/users', { method: 'POST', body: { ...body, email: f.email, password: f.password } });
      else await api(`/users/${u.user_id}`, { method: 'PUT', body: { ...body, ...(f.password ? { password: f.password } : {}) } });
      onSaved();
    } catch (err) { setError(err.message); }
  };
  return (
    <Modal title={isNew ? 'New user' : `Edit ${u.full_name}`} onClose={onClose}><Msg error={error} />
      <form onSubmit={save}>
        <label>Full name<input required value={f.full_name} onChange={set('full_name')} /></label>
        <label>Email<input type="email" required disabled={!isNew} value={f.email} onChange={set('email')} /></label>
        <div className="row"><label>Phone (SMS alerts)<input required value={f.phone} onChange={set('phone')} /></label>
          <label>Language<select value={f.preferred_language} onChange={set('preferred_language')}><option value="en">English</option><option value="sw">Kiswahili</option></select></label></div>
        <label>Role<select value={f.role_id} onChange={set('role_id')}>{roles.map((r) => <option key={r.role_id} value={r.role_id}>{r.role_name}</option>)}</select></label>
        <label>{isNew ? 'Password' : 'New password (leave blank to keep)'}<input type="password" required={isNew} value={f.password} onChange={set('password')} autoComplete="new-password" /></label>
        <p className="muted">Minimum 8 characters with an uppercase letter, a lowercase letter and a number.</p>
        <div className="row"><button>Save</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
