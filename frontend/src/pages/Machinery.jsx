import { useState } from 'react';
import { api } from '../api.js';
import { useAuth, ROLES as R } from '../auth.jsx';
import { useLoad, fmt, ago, today } from '../hooks.js';
import { Badge, Modal, Msg, Progress, PageSkeleton } from '../components/ui.jsx';
import LineChart from '../components/Charts.jsx';
import MapView from '../components/MapView.jsx';

export default function Machinery() {
  const { is } = useAuth();
  const admin = is(R.ADMIN);
  const canLog = is(R.ADMIN, R.OPERATOR);
  const list = useLoad(() => api('/machinery'), [], 10000);
  const maint = useLoad(() => api('/machinery/maintenance'), [], 30000);
  const purchases = useLoad(() => (admin ? api('/machinery/purchases') : Promise.resolve([])), [admin]);
  const people = useLoad(() => (admin ? api('/users') : Promise.resolve([])), [admin]);
  const [sel, setSel] = useState(null);
  const [modal, setModal] = useState(null); // {type, machine|record}
  const [error, setError] = useState('');
  const [fuelLogVersion, setFuelLogVersion] = useState(0);
  const mechanics = (people.data ?? []).filter((u) => u.status === 'active');
  const refresh = () => { list.reload(); maint.reload(); purchases.reload(); };
  if (list.loading && !list.data) return <PageSkeleton title="Machinery" />;

  return (
    <div>
      <div className="head"><div><h1>Machinery</h1><div className="muted">Runtime-based preventive maintenance and fuel monitoring</div></div>{admin && <div className="row">
        <button className="ghost" onClick={() => setModal({ type: 'purchase' })}>Record purchased machine</button>
        <button onClick={() => setModal({ type: 'add' })}>Register machine</button>
      </div>}</div>
      <Msg error={error || list.error || purchases.error} />
      {admin && <div className="card scroll"><h2>Purchased machines</h2>
        <table><thead><tr><th>Machine</th><th>Registration</th><th>Purchased</th><th>Supplier</th><th>Cost (KES)</th><th>Registration status</th></tr></thead>
          <tbody>{(purchases.data ?? []).map((purchase) => <tr key={purchase.purchase_id}>
            <td>{purchase.name} <span className="muted">{purchase.make_model || purchase.machine_type}</span></td>
            <td>{purchase.registration_no || '-'}</td><td>{fmt(purchase.purchased_on)}</td><td>{purchase.supplier || '-'}</td>
            <td>{purchase.purchase_cost_kes ?? '-'}</td><td>{purchase.registered_machine_id ? 'Registered' : 'Available to register'}</td>
          </tr>)}</tbody></table>
        {!(purchases.data ?? []).length && <p className="muted">No purchased machines recorded yet.</p>}
      </div>}
      <div className="card scroll"><table>
        <thead><tr><th>Machine</th><th>Hours since service</th><th>Status</th><th>Fuel</th><th>Engine</th><th>Last seen</th><th /></tr></thead>
        <tbody>{(list.data ?? []).map((m) => (
          <tr key={m.machine_id} className={`clickable ${sel?.machine_id === m.machine_id ? 'sel' : ''}`} onClick={() => setSel(m)}>
            <td><strong>{m.name}</strong><div className="muted">{m.make_model} {m.registration_no}</div></td>
            <td style={{ minWidth: 190 }}>{Number(m.hours_since_service).toFixed(1)} / {m.service_interval_hrs} h<Progress value={m.hours_since_service} max={m.service_interval_hrs} warnAt={(m.service_interval_hrs - 10) / m.service_interval_hrs} /></td>
            <td><Badge v={m.status === 'active' ? 'active' : 'warning'}>{m.status.replace('_', ' ')}</Badge></td>
            <td>{m.fuel_level_pct != null ? `${Math.round(m.fuel_level_pct)}%` : '-'}</td>
            <td>{m.ignition_on == null ? '-' : m.ignition_on ? `on, ${m.speed_kmh ?? 0} km/h` : 'off'}</td><td className="muted">{ago(m.last_reading_at)}</td>
            <td onClick={(e) => e.stopPropagation()}>
              {admin && <button className="sm" onClick={() => setModal({ type: 'edit', machine: m })}>Edit</button>}{' '}
              {admin && <button className="sm ghost" onClick={() => setModal({ type: 'schedule', machine: m })}>Schedule service</button>}{' '}
              {canLog && <button className="sm ghost" onClick={() => { setSel(m); setModal({ type: 'fuel', machine: m }); }}>Log fuel</button>}
            </td>
          </tr>))}</tbody>
      </table></div>
      <div className="grid g2">
        <div className="card"><h2>Machine locations</h2><MapView machines={list.data ?? []} height={300} /></div>
        {sel ? <FuelPanel machine={sel} refreshKey={fuelLogVersion} /> : <div className="card"><h2>Fuel and idling</h2><p className="muted">Select a machine to see its fuel level trend and 7-day efficiency.</p></div>}
      </div>
      <div className="card"><h2>Maintenance</h2>
        <div className="scroll"><table><thead><tr><th>Machine</th><th>Service</th><th>Scheduled</th><th>Mechanic</th><th>Completed</th>{admin && <th>Cost (KES)</th>}<th /></tr></thead>
          <tbody>{(maint.data ?? []).map((r) => (
            <tr key={r.maintenance_id}><td>{r.machine}</td><td>{r.service_type}</td><td>{r.scheduled_for ? String(r.scheduled_for).slice(0, 10) : '-'}</td><td>{r.mechanic ?? '-'}</td>
              <td>{r.completed_at ? fmt(r.completed_at) : <Badge v="warning">pending</Badge>}</td>{admin && <td>{r.cost_kes ?? '-'}</td>}
              <td>{admin && !r.completed_at && <button className="sm" onClick={() => setModal({ type: 'complete', record: r })}>Mark complete</button>}</td></tr>))}</tbody></table></div>
      </div>
      {modal?.type === 'purchase' && <PurchaseMachine onClose={() => setModal(null)} onSaved={() => { setModal(null); purchases.reload(); }} />}
      {modal?.type === 'add' && <AddMachine purchases={purchases.data ?? []} onClose={() => setModal(null)} onSaved={() => { setModal(null); refresh(); }} />}
      {modal?.type === 'edit' && <EditMachine machine={modal.machine} onClose={() => setModal(null)} onSaved={() => { setModal(null); refresh(); }} />}
      {modal?.type === 'schedule' && <Schedule machine={modal.machine} mechanics={mechanics} onClose={() => setModal(null)} onSaved={() => { setModal(null); refresh(); }} />}
      {modal?.type === 'complete' && <Complete record={modal.record} machine={(list.data ?? []).find((m) => m.machine_id === modal.record.machine_id)} onClose={() => setModal(null)} onSaved={() => { setModal(null); refresh(); }} />}
      {modal?.type === 'fuel' && <FuelLog machine={modal.machine} onClose={() => setModal(null)} onSaved={() => { setModal(null); setError(''); setFuelLogVersion((version) => version + 1); }} />}
    </div>
  );
}

function FuelPanel({ machine, refreshKey }) {
  const tel = useLoad(() => api(`/machinery/${machine.machine_id}/telemetry?hours=48`), [machine.machine_id], 30000);
  const eff = useLoad(() => api(`/machinery/${machine.machine_id}/fuel-efficiency?days=7`), [machine.machine_id]);
  const logs = useLoad(() => api(`/machinery/${machine.machine_id}/fuel-logs`), [machine.machine_id, refreshKey], 30000);
  const e = eff.data;
  return (
    <div className="card"><h2>{machine.name}: fuel level (48 h)</h2>
      <LineChart height={200} series={[{ label: 'Fuel %', color: '#c27c0e', data: (tel.data ?? []).map((r) => ({ x: r.recorded_at, y: r.fuel_level_pct })) }]} />
      {e && <p className="muted">7 days: {e.engine_hours} engine h, {e.idle_hours} h idling ({e.idle_share_pct}% of running time), {e.fuel_used_pct_points} tank-% used{e.pct_points_per_engine_hour != null ? ` (${e.pct_points_per_engine_hour} %/h)` : ''}, {e.litres_logged} L logged manually.</p>}
      <h3>Recent fuel logs</h3>
      <Msg error={logs.error} />
      {logs.loading && !logs.data ? <div className="skeleton-line" aria-label="Loading fuel logs" /> : (logs.data ?? []).length === 0 ? <p className="muted">No manual fuel logs recorded.</p> : (
        <div className="scroll"><table><thead><tr><th>Date</th><th>Litres</th><th>Engine hours</th><th>Logged by</th></tr></thead>
          <tbody>{logs.data.slice(0, 10).map((log) => <tr key={log.fuel_log_id}><td>{fmt(log.logged_at)}</td><td>{log.litres}</td><td>{log.engine_hours ?? '-'}</td><td>{log.logged_by_name}</td></tr>)}</tbody>
        </table></div>
      )}
    </div>
  );
}

function Form({ title, onClose, onSubmit, children }) {
  const [error, setError] = useState('');
  return (
    <Modal title={title} onClose={onClose}><Msg error={error} />
      <form onSubmit={async (e) => { e.preventDefault(); try { await onSubmit(); } catch (err) { setError(err.message); } }}>
        {children}<div className="row"><button>Save</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

function PurchaseMachine({ onClose, onSaved }) {
  const [f, setF] = useState({ name: '', machine_type: 'tractor', registration_no: '', make_model: '', purchased_on: today(), supplier: '', purchase_cost_kes: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return <Form title="Record purchased machine" onClose={onClose} onSubmit={async () => {
    await api('/machinery/purchases', { method: 'POST', body: {
      ...f, registration_no: f.registration_no || undefined, make_model: f.make_model || undefined,
      supplier: f.supplier || undefined, purchase_cost_kes: f.purchase_cost_kes === '' ? undefined : Number(f.purchase_cost_kes),
    } });
    onSaved();
  }}>
    <p className="muted">Record one machine per purchase entry. It will be available to register from this catalog.</p>
    <label>Machine name<input required maxLength="60" value={f.name} onChange={set('name')} /></label>
    <div className="row"><label>Type<input required maxLength="30" value={f.machine_type} onChange={set('machine_type')} /></label>
      <label>Registration<input maxLength="20" value={f.registration_no} onChange={set('registration_no')} /></label></div>
    <div className="row"><label>Make / model<input maxLength="60" value={f.make_model} onChange={set('make_model')} /></label>
      <label>Purchase date<input required type="date" value={f.purchased_on} onChange={set('purchased_on')} /></label></div>
    <div className="row"><label>Supplier<input maxLength="120" value={f.supplier} onChange={set('supplier')} /></label>
      <label>Purchase cost (KES)<input type="number" min="0" step="0.01" value={f.purchase_cost_kes} onChange={set('purchase_cost_kes')} /></label></div>
  </Form>;
}

function AddMachine({ purchases, onClose, onSaved }) {
  const [search, setSearch] = useState('');
  const trackers = useLoad(() => api('/machinery/available-trackers'), []);
  const [f, setF] = useState({
    purchase_id: '', service_interval_hrs: 250, tracker_mode: 'existing',
    tracker_device_id: '', device_type: 'gps_tracker', serial_no: '', firmware_version: '1.0.0', battery_level: '',
  });
  const available = purchases.filter((purchase) => !purchase.registered_machine_id
    && `${purchase.name} ${purchase.machine_type} ${purchase.make_model ?? ''} ${purchase.registration_no ?? ''}`.toLowerCase().includes(search.toLowerCase()));
  const selected = purchases.find((purchase) => purchase.purchase_id === Number(f.purchase_id));
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return <Form title="Register purchased machine" onClose={onClose} onSubmit={async () => {
    await api('/machinery', { method: 'POST', body: {
      purchase_id: Number(f.purchase_id),
      service_interval_hrs: Number(f.service_interval_hrs),
      tracker_device_id: f.tracker_mode === 'existing' && f.tracker_device_id ? f.tracker_device_id : undefined,
      new_tracker: f.tracker_mode === 'new' ? {
        device_type: f.device_type,
        serial_no: f.serial_no,
        firmware_version: f.firmware_version || null,
        battery_level: Number(f.battery_level),
      } : undefined,
    } });
    onSaved();
  }}>
    <label>Search purchased machines<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, type, model or registration" /></label>
    <label>Purchased machine<select required value={f.purchase_id} onChange={set('purchase_id')}>
      <option value="">Select a purchased machine</option>{available.map((purchase) => (
        <option key={purchase.purchase_id} value={purchase.purchase_id}>
          {purchase.name} - {purchase.make_model || purchase.machine_type}{purchase.registration_no ? ` (${purchase.registration_no})` : ''}
        </option>
      ))}
    </select></label>
    {selected && <p className="muted">Purchase date: {fmt(selected.purchased_on)}{selected.supplier ? ` · Supplier: ${selected.supplier}` : ''}</p>}
    <label>Service interval (hours)<input type="number" min="10" max="5000" value={f.service_interval_hrs} onChange={set('service_interval_hrs')} /></label>
    <label>Tracker pairing<select value={f.tracker_mode} onChange={set('tracker_mode')}>
      <option value="existing">Use an available paired tracker</option>
      <option value="new">Add and pair a new tracker</option>
      <option value="none">No tracker</option>
    </select></label>
    {f.tracker_mode === 'existing' && <label>Available tracker<select value={f.tracker_device_id} onChange={set('tracker_device_id')} disabled={trackers.loading || !(trackers.data ?? []).length}>
      <option value="">Select an available tracker</option>
      {(trackers.data ?? []).map((device) => <option key={device.device_id} value={device.device_id}>{device.serial_no} - {device.device_type.replace('_', ' ')}{device.battery_level != null ? ` - ${device.battery_level}%` : ''}</option>)}
    </select></label>}
    {f.tracker_mode === 'existing' && !trackers.loading && !(trackers.data ?? []).length && <p className="muted">No unused active trackers are available. Choose "Add and pair a new tracker" or register it later.</p>}
    {f.tracker_mode === 'new' && <>
      <div className="row">
        <label>Tracker type<select value={f.device_type} onChange={set('device_type')}><option value="gps_tracker">GPS tracker</option><option value="canbus">CAN bus</option></select></label>
        <label>Serial number<input required minLength="3" maxLength="40" value={f.serial_no} onChange={set('serial_no')} /></label>
      </div>
      <div className="row">
        <label>Firmware<input maxLength="20" value={f.firmware_version} onChange={set('firmware_version')} /></label>
        <label>Battery percentage<input required type="number" min="0" max="100" step="1" value={f.battery_level} onChange={set('battery_level')} /></label>
      </div>
    </>}
    {trackers.error && <Msg error={trackers.error} />}
    {!available.length && <p className="muted">Record a purchased machine first, or all purchased machines are already registered.</p>}
  </Form>;
}

function EditMachine({ machine, onClose, onSaved }) {
    const [f, setF] = useState({
      name: machine.name, machine_type: machine.machine_type, registration_no: machine.registration_no ?? '',
      make_model: machine.make_model ?? '', service_interval_hrs: machine.service_interval_hrs, status: machine.status,
    });
    const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
    return <Form title={`Edit machine: ${machine.name}`} onClose={onClose} onSubmit={async () => {
      await api(`/machinery/${machine.machine_id}`, { method: 'PUT', body: {
        name: f.name, machine_type: f.machine_type, registration_no: f.registration_no || null,
        make_model: f.make_model || null, service_interval_hrs: Number(f.service_interval_hrs), status: f.status,
      } });
      onSaved();
    }}>
      <label>Name<input required value={f.name} onChange={set('name')} /></label>
      <div className="row"><label>Type<input required value={f.machine_type} onChange={set('machine_type')} /></label><label>Registration<input value={f.registration_no} onChange={set('registration_no')} /></label></div>
      <div className="row"><label>Make / model<input value={f.make_model} onChange={set('make_model')} /></label><label>Service interval (h)<input type="number" min="10" max="5000" value={f.service_interval_hrs} onChange={set('service_interval_hrs')} /></label></div>
      <label>Status<select value={f.status} onChange={set('status')}><option value="active">Active</option><option value="in_service">In service</option><option value="retired">Retired</option></select></label>
    </Form>;
}

function Schedule({ machine, mechanics, onClose, onSaved }) {
  const [f, setF] = useState({ scheduled_for: new Date(Date.now() + 864e5).toISOString().slice(0, 10), mechanic_id: '', service_type: `${machine.service_interval_hrs}-hr service` });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return <Form title={`Schedule service: ${machine.name}`} onClose={onClose} onSubmit={async () => { await api('/machinery/maintenance', { method: 'POST', body: { machine_id: machine.machine_id, scheduled_for: f.scheduled_for, service_type: f.service_type, mechanic_id: f.mechanic_id || null } }); onSaved(); }}>
    <label>Date<input type="date" required value={f.scheduled_for} onChange={set('scheduled_for')} /></label>
    <label>Service type<input value={f.service_type} onChange={set('service_type')} /></label>
    <label>Mechanic<select value={f.mechanic_id} onChange={set('mechanic_id')}><option value="">Unassigned</option>{mechanics.map((u) => <option key={u.user_id} value={u.user_id}>{u.full_name} ({u.role_name})</option>)}</select></label></Form>;
}

function Complete({ record, machine, onClose, onSaved }) {
  const [f, setF] = useState({ engine_hrs_at_service: machine?.total_engine_hrs ?? 0, cost_kes: '' });
  return <Form title="Complete service" onClose={onClose} onSubmit={async () => { await api(`/machinery/maintenance/${record.maintenance_id}/complete`, { method: 'POST', body: { engine_hrs_at_service: Number(f.engine_hrs_at_service), cost_kes: f.cost_kes === '' ? undefined : Number(f.cost_kes) } }); onSaved(); }}>
    <p className="muted">This resets the hours-since-service counter for {record.machine}.</p>
    <label>Engine hours at service<input type="number" step="0.1" min="0" required value={f.engine_hrs_at_service} onChange={(e) => setF({ ...f, engine_hrs_at_service: e.target.value })} /></label>
    <label>Cost (KES)<input type="number" min="0" step="0.01" value={f.cost_kes} onChange={(e) => setF({ ...f, cost_kes: e.target.value })} /></label></Form>;
}

function FuelLog({ machine, onClose, onSaved }) {
  const [f, setF] = useState({ litres: '', engine_hours: '' });
  return <Form title={`Log fuel: ${machine.name}`} onClose={onClose} onSubmit={async () => { await api(`/machinery/${machine.machine_id}/fuel-logs`, { method: 'POST', body: { litres: Number(f.litres), engine_hours: f.engine_hours === '' ? undefined : Number(f.engine_hours) } }); onSaved(); }}>
    <label>Litres<input type="number" step="0.01" min="0.1" required value={f.litres} onChange={(e) => setF({ ...f, litres: e.target.value })} /></label>
    <label>Engine hours (optional)<input type="number" step="0.1" value={f.engine_hours} onChange={(e) => setF({ ...f, engine_hours: e.target.value })} /></label></Form>;
}
