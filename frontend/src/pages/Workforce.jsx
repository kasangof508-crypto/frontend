import { useState } from 'react';
import { api } from '../api.js';
import { useAuth, ROLES as R } from '../auth.jsx';
import { useLoad, fmt } from '../hooks.js';
import { Badge, Modal, Msg, PageSkeleton } from '../components/ui.jsx';
import MapView from '../components/MapView.jsx';

export default function Workforce() {
  const { is } = useAuth();
  const canEdit = is(R.ADMIN);
  const tasks = useLoad(() => api('/tasks'), [], 10000);
  const people = useLoad(() => api('/users'), []);
  const zones = useLoad(() => api('/zones'), []);
  const locs = useLoad(() => api('/locations/latest'), [], 10000);
  const att = useLoad(() => api('/attendance'), [], 30000);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const resources = [tasks, people, zones, locs, att];
  if (resources.some((resource) => resource.loading && !resource.data)) return <PageSkeleton title="Workforce" />;
  const workers = (people.data ?? []).filter((u) => u.role_name === R.WORKER && u.status === 'active');

  const reassign = async (t, assigned_to) => {
    setError('');
    try { await api(`/tasks/${t.task_id}`, { method: 'PUT', body: { assigned_to } }); tasks.reload(); } catch (e) { setError(e.message); }
  };
  const cancel = async (t) => {
    try { await api(`/tasks/${t.task_id}/status`, { method: 'POST', body: { status: 'cancelled' } }); tasks.reload(); } catch (e) { setError(e.message); }
  };

  return (
    <div>
      <div className="head"><div><h1>Workforce</h1><div className="muted">Live task allocation and worker locations</div></div>{canEdit && <button onClick={() => setShow(true)}>New task</button>}</div>
      <Msg error={error || tasks.error} />
      <div className="grid g2">
        <div className="card"><h2>Worker map ({(locs.data ?? []).length} on shift)</h2>
          <MapView zones={zones.data ?? []} workers={locs.data ?? []} height={340} />
          {(zones.data ?? []).length > 0 && <div style={{ marginTop: '.75rem' }}>
            <div className="muted" style={{ marginBottom: '.35rem' }}>Zones shown on map</div>
            <div className="row" style={{ gap: '.4rem' }}>
              {(zones.data ?? []).map((z) => <span key={z.zone_id} className="badge" style={{
                background: z.zone_type === 'pen' ? '#f6f0e3' : z.zone_type === 'field' ? '#e6f2e4' : '#dfeaf6',
                color: z.zone_type === 'pen' ? '#6b4f2a' : z.zone_type === 'field' ? '#1f5a2d' : '#2f6fa8',
              }}>{z.zone_name}</span>)}
            </div>
            {(zones.data ?? []).filter((z) => z.zone_type === 'pen').length > 1
              && <p className="muted" style={{ marginBottom: 0 }}>Pen outlines may overlap: Bull, Dairy, Goat, and Sheep Pen currently share a placeholder boundary. Set each pen’s surveyed boundary to show its actual location.</p>}
          </div>}
        </div>
        <div className="card"><h2>Attendance (last 7 days)</h2>
          <div className="scroll" style={{ maxHeight: 340 }}><table><thead><tr><th>Worker</th><th>In</th><th>Out</th><th>Method</th></tr></thead>
            <tbody>{(att.data ?? []).map((a) => <tr key={a.attendance_id}><td>{a.full_name}</td><td>{fmt(a.sign_in_at)}</td><td>{a.sign_out_at ? fmt(a.sign_out_at) : <Badge v="active">on shift</Badge>}</td><td>{a.auth_method}</td></tr>)}</tbody></table></div>
        </div>
      </div>
      <div className="card"><h2>Tasks</h2>
        <div className="scroll"><table>
          <thead><tr><th>Task</th><th>Zone</th><th>Assigned to</th><th>Priority</th><th>Due</th><th>Status</th><th /></tr></thead>
          <tbody>{(tasks.data ?? []).map((t) => (
            <tr key={t.task_id}>
              <td>{t.title}</td><td>{t.zone_name ?? '-'}</td>
              <td>{canEdit && t.status === 'assigned'
                ? <select value={t.assigned_to ?? ''} onChange={(e) => reassign(t, e.target.value || null)}><option value="">Unassigned</option>{workers.map((w) => <option key={w.user_id} value={w.user_id}>{w.full_name}</option>)}</select>
                : t.assignee ?? 'Unassigned'}</td>
              <td><Badge v={t.priority === 'high' ? 'critical' : t.priority === 'medium' ? 'warning' : 'info'}>{t.priority}</Badge></td>
              <td>{fmt(t.due_at)}</td><td><Badge v={t.status} /></td>
              <td>{canEdit && ['assigned', 'in_progress'].includes(t.status) && <>
                <button className="sm" onClick={() => setEditing(t)}>Edit</button>{' '}
                <button className="sm ghost" onClick={() => cancel(t)}>Cancel</button>
              </>}</td>
            </tr>))}</tbody>
        </table></div>
      </div>
      {show && <NewTask workers={workers} zones={zones.data ?? []} onClose={() => setShow(false)} onSaved={() => { setShow(false); tasks.reload(); }} />}
      {editing && <EditTask task={editing} workers={workers} zones={zones.data ?? []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); tasks.reload(); }} />}
    </div>
  );
}

function EditTask({ task, workers, zones, onClose, onSaved }) {
  const due = task.due_at ? new Date(task.due_at) : null;
  const localDue = due && !Number.isNaN(due.getTime())
    ? new Date(due.getTime() - due.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    : '';
  const [f, setF] = useState({
    title: task.title, description: task.description ?? '', zone_id: task.zone_id ?? '',
    assigned_to: task.assigned_to ?? '', priority: task.priority, due_at: localDue,
  });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api(`/tasks/${task.task_id}`, { method: 'PUT', body: {
        title: f.title, description: f.description || undefined, priority: f.priority,
        zone_id: f.zone_id ? Number(f.zone_id) : null, assigned_to: f.assigned_to || null,
        due_at: f.due_at ? new Date(f.due_at).toISOString() : null,
      } });
      onSaved();
    } catch (err) { setError(err.message); }
  };
  return (
    <Modal title="Edit task" onClose={onClose}><Msg error={error} />
      <form onSubmit={save}>
        <label>Title<input required value={f.title} onChange={set('title')} /></label>
        <label>Description<textarea rows={2} value={f.description} onChange={set('description')} /></label>
        <div className="row">
          <label>Zone (geofence)<select value={f.zone_id} onChange={set('zone_id')}><option value="">None</option>{zones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}</select></label>
          <label>Assign to<select value={f.assigned_to} onChange={set('assigned_to')}><option value="">Unassigned</option>{workers.map((w) => <option key={w.user_id} value={w.user_id}>{w.full_name}</option>)}</select></label>
        </div>
        <div className="row">
          <label>Priority<select value={f.priority} onChange={set('priority')}><option>low</option><option>medium</option><option>high</option></select></label>
          <label>Due<input type="datetime-local" value={f.due_at} onChange={set('due_at')} /></label>
        </div>
        <div className="row"><button>Save changes</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

function NewTask({ workers, zones, onClose, onSaved }) {
  const [f, setF] = useState({ title: '', description: '', zone_id: '', assigned_to: '', priority: 'medium', due_at: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault(); setError('');
    try {
      await api('/tasks', { method: 'POST', body: { title: f.title, description: f.description || undefined, priority: f.priority,
        zone_id: f.zone_id ? Number(f.zone_id) : null, assigned_to: f.assigned_to || null, due_at: f.due_at ? new Date(f.due_at).toISOString() : null } });
      onSaved();
    } catch (err) { setError(err.message); }
  };
  return (
    <Modal title="New task" onClose={onClose}><Msg error={error} />
      <form onSubmit={save}>
        <label>Title<input required value={f.title} onChange={set('title')} /></label>
        <label>Description<textarea rows={2} value={f.description} onChange={set('description')} /></label>
        <div className="row">
          <label>Zone (geofence)<select value={f.zone_id} onChange={set('zone_id')}><option value="">None</option>{zones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}</select></label>
          <label>Assign to<select value={f.assigned_to} onChange={set('assigned_to')}><option value="">Unassigned</option>{workers.map((w) => <option key={w.user_id} value={w.user_id}>{w.full_name}</option>)}</select></label>
        </div>
        <div className="row">
          <label>Priority<select value={f.priority} onChange={set('priority')}><option>low</option><option>medium</option><option>high</option></select></label>
          <label>Due<input type="datetime-local" value={f.due_at} onChange={set('due_at')} /></label>
        </div>
        <div className="row"><button>Create task</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
