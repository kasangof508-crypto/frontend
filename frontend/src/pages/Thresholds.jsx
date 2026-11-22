import { useState } from 'react';
import { api } from '../api.js';
import { useAuth, ROLES as R } from '../auth.jsx';
import { useLoad } from '../hooks.js';
import { Badge, Modal, Msg, PageSkeleton } from '../components/ui.jsx';
import { useReauth } from '../components/Reauth.jsx';

export default function Thresholds() {
  const { is } = useAuth();
  const edit = is(R.ADMIN);
  const list = useLoad(() => api('/thresholds'), []);
  const people = useLoad(() => api('/users'), []);
  const [reauthUI, ask] = useReauth();
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [addFor, setAddFor] = useState(null);

  const remove = async (id) => { try { await api(`/thresholds/recipients/${id}`, { method: 'DELETE' }); list.reload(); } catch (e) { setError(e.message); } };
  if ((list.loading && !list.data) || (people.loading && !people.data)) return <PageSkeleton title="Alert thresholds and recipients" />;
  return (
    <div>
      <div className="head"><div><h1>Alert thresholds and recipients</h1><div className="muted">Changes require password re-entry and are logged with before/after values</div></div></div>
      <Msg error={error || list.error} />
      {['livestock', 'machinery', 'structure'].map((mod) => (
        <div className="card scroll" key={mod}><h2 style={{ textTransform: 'capitalize' }}>{mod}</h2>
          <table><thead><tr><th>Scope</th><th>Metric</th><th>Min</th><th>Max</th><th>Minutes</th><th>Severity</th><th>On</th><th>Recipients (L1 = primary, L2 = escalation)</th><th /></tr></thead>
            <tbody>{(list.data ?? []).filter((t) => t.module === mod).map((t) => (
              <tr key={t.threshold_id}>
                <td>{t.scope}</td><td>{t.metric}</td><td>{t.min_value ?? '-'}</td><td>{t.max_value ?? '-'}</td><td>{t.duration_minutes || '-'}</td><td><Badge v={t.severity} /></td><td>{t.enabled ? 'yes' : 'no'}</td>
                <td>{t.recipients.map((r) => <div key={r.rule_id}>L{r.level} {r.full_name} <span className="muted">({r.channels})</span>{edit && <button className="sm ghost" onClick={() => remove(r.rule_id)}>x</button>}</div>)}
                  {edit && <button className="sm ghost" onClick={() => setAddFor(t)}>+ recipient</button>}</td>
                <td>{edit && <button className="sm" onClick={() => setForm(t)}>Edit</button>}</td>
              </tr>))}</tbody></table>
        </div>
      ))}
      {form && <EditForm t={form} onClose={() => setForm(null)} onSubmit={(body) => { setForm(null); ask(`Update ${form.module} / ${form.scope} / ${form.metric}`, async (password) => { await api(`/thresholds/${form.threshold_id}`, { method: 'PUT', body: { ...body, password } }); list.reload(); }); }} />}
      {addFor && <AddRecipient t={addFor} users={(people.data ?? []).filter((u) => u.status === 'active')} onClose={() => setAddFor(null)} onSaved={() => { setAddFor(null); list.reload(); }} />}
      {reauthUI}
    </div>
  );
}

function EditForm({ t, onClose, onSubmit }) {
  const [f, setF] = useState({ min_value: t.min_value ?? '', max_value: t.max_value ?? '', duration_minutes: t.duration_minutes, severity: t.severity, enabled: !!t.enabled });
  const num = (v) => (v === '' ? null : Number(v));
  return (
    <Modal title={`${t.scope} - ${t.metric}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit({ min_value: num(f.min_value), max_value: num(f.max_value), duration_minutes: Number(f.duration_minutes), severity: f.severity, enabled: f.enabled }); }}>
        <div className="row"><label>Min<input type="number" step="any" value={f.min_value} onChange={(e) => setF({ ...f, min_value: e.target.value })} /></label><label>Max<input type="number" step="any" value={f.max_value} onChange={(e) => setF({ ...f, max_value: e.target.value })} /></label></div>
        <div className="row"><label>Duration (min)<input type="number" min="0" value={f.duration_minutes} onChange={(e) => setF({ ...f, duration_minutes: e.target.value })} /></label>
          <label>Severity<select value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })}><option>info</option><option>warning</option><option>critical</option></select></label></div>
        <label><input type="checkbox" style={{ width: 'auto' }} checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> Enabled</label>
        <div className="row"><button>Continue</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

function AddRecipient({ t, users, onClose, onSaved }) {
  const [f, setF] = useState({ user_id: '', level: 1, channels: ['sms', 'push'] });
  const [error, setError] = useState('');
  const toggle = (c) => setF({ ...f, channels: f.channels.includes(c) ? f.channels.filter((x) => x !== c) : [...f.channels, c] });
  const save = async (e) => { e.preventDefault(); try { await api(`/thresholds/${t.threshold_id}/recipients`, { method: 'POST', body: { ...f, level: Number(f.level) } }); onSaved(); } catch (err) { setError(err.message); } };
  return (
    <Modal title="Add recipient" onClose={onClose}><Msg error={error} />
      <form onSubmit={save}>
        <label>User<select required value={f.user_id} onChange={(e) => setF({ ...f, user_id: e.target.value })}><option value="">Select...</option>{users.map((u) => <option key={u.user_id} value={u.user_id}>{u.full_name} ({u.role_name})</option>)}</select></label>
        <label>Level<select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}><option value={1}>1 - primary</option><option value={2}>2 - escalation</option></select></label>
        <div className="row">{['sms', 'push', 'email'].map((c) => <label key={c}><input type="checkbox" style={{ width: 'auto' }} checked={f.channels.includes(c)} onChange={() => toggle(c)} /> {c}</label>)}</div>
        <div className="row"><button disabled={!f.channels.length}>Add</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
