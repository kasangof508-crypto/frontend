import { useState } from 'react';
import { api } from '../api.js';
import { useAuth, ROLES as R } from '../auth.jsx';
import { useLoad, fmt } from '../hooks.js';
import { Badge, Modal, Msg, PageSkeleton } from '../components/ui.jsx';

export default function Alerts() {
  const { is } = useAuth();
  const canCreate = is(R.ADMIN, R.VET, R.OPERATOR);
  const canLivestock = is(R.ADMIN, R.VET);
  const canMachinery = is(R.ADMIN, R.OPERATOR);
  const canStructures = is(R.ADMIN);
  const entities = useLoad(async () => {
    const lists = await Promise.all([
      ...(canLivestock ? [api('/livestock').then((rows) => rows.map((x) => ({ module: 'livestock', id: x.animal_id, label: `Livestock - ${x.tag_id}` })))] : []),
      ...(canMachinery ? [api('/machinery').then((rows) => rows.map((x) => ({ module: 'machinery', id: x.machine_id, label: `Machinery - ${x.name}` })))] : []),
      ...(canStructures ? [api('/structures').then((rows) => rows.map((x) => ({ module: 'structure', id: String(x.structure_id), label: `Structure - ${x.structure_name}` })))] : []),
    ]);
    return lists.flat();
  }, [canLivestock, canMachinery, canStructures]);
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const qs = new URLSearchParams({ ...(status && { status }), ...(severity && { severity }), limit: '200' }).toString();
  const list = useLoad(() => api(`/alerts?${qs}`), [qs], 10000);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const act = async (id, what) => { setError(''); try { await api(`/alerts/${id}/${what}`, { method: 'POST' }); list.reload(); } catch (e) { setError(e.message); } };
  if ((list.loading && !list.data) || (entities.loading && !entities.data)) return <PageSkeleton title="Alerts" />;
  return (
    <div>
      <div className="head"><div><h1>Alerts</h1><div className="muted">Critical alerts not acknowledged within 15 minutes are escalated automatically</div></div>
        <div className="row" style={{ maxWidth: 520 }}>
          <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{['open', 'acknowledged', 'escalated', 'resolved'].map((s) => <option key={s}>{s}</option>)}</select>
          <select value={severity} onChange={(e) => setSeverity(e.target.value)}><option value="">All severities</option>{['critical', 'warning', 'info'].map((s) => <option key={s}>{s}</option>)}</select>
          {canCreate && <button onClick={() => setCreating(true)}>Create alert</button>}
        </div></div>
      <Msg error={error || list.error || entities.error} />
      <div className="card scroll"><table>
        <thead><tr><th>Severity</th><th>Alert</th><th>Module</th><th>Raised</th><th>Status</th><th>Handled by</th><th /></tr></thead>
        <tbody>{(list.data ?? []).map((a) => (
          <tr key={a.alert_id}>
            <td><Badge v={a.severity} /></td><td>{a.message}<div className="muted">{a.alert_type.replace('_', ' ')}</div></td><td>{a.source_module}</td><td>{fmt(a.created_at)}</td>
            <td><Badge v={a.status} /></td><td>{a.acknowledged_by_name ?? '-'}{a.acknowledged_at ? <div className="muted">{fmt(a.acknowledged_at)}</div> : null}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              {is(R.ADMIN, R.VET, R.OPERATOR) && ['open', 'escalated'].includes(a.status) && <button className="sm" onClick={() => act(a.alert_id, 'ack')}>Acknowledge</button>}{' '}
              {is(R.ADMIN, R.VET) && a.status !== 'resolved' && <button className="sm ghost" onClick={() => act(a.alert_id, 'resolve')}>Resolve</button>}
            </td>
          </tr>))}</tbody>
      </table>{(list.data ?? []).length === 0 && <p className="muted">No alerts match.</p>}</div>
      {creating && <CreateAlert entities={entities.data ?? []} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); list.reload(); }} />}
    </div>
  );
}

function CreateAlert({ entities, onClose, onSaved }) {
  const [form, setForm] = useState({ entity_id: '', severity: 'warning', message: '' });
  const [error, setError] = useState('');
  const save = async (e) => {
    e.preventDefault();
    setError('');
    const entity = entities.find((x) => `${x.module}:${x.id}` === form.entity_id);
    if (!entity) { setError('Select an entity'); return; }
    try {
      await api('/alerts', { method: 'POST', body: { module: entity.module, entity_id: entity.id, severity: form.severity, message: form.message } });
      onSaved();
    } catch (err) { setError(err.message); }
  };
  return (
    <Modal title="Create manual alert" onClose={onClose}><Msg error={error} />
      <form onSubmit={save}>
        <label>Entity<select required value={form.entity_id} onChange={(e) => setForm({ ...form, entity_id: e.target.value })}>
          <option value="">Select an entity...</option>{entities.map((x) => <option key={`${x.module}:${x.id}`} value={`${x.module}:${x.id}`}>{x.label}</option>)}
        </select></label>
        <div className="row"><label>Severity<select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}><option>info</option><option>warning</option><option>critical</option></select></label>
          <label>Message<input required maxLength={2000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></label></div>
        <div className="row"><button disabled={!entities.length}>Create alert</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
