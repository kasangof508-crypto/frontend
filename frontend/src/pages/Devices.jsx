import { useState } from 'react';
import { api } from '../api.js';
import { useAuth, ROLES as R } from '../auth.jsx';
import { useLoad, ago } from '../hooks.js';
import { Badge, Modal, Msg, PageSkeleton } from '../components/ui.jsx';

const TYPES = ['rfid_collar', 'gps_tracker', 'canbus', 'climate_kit', 'gateway'];

export default function Devices() {
  const { is } = useAuth();
  const list = useLoad(() => api('/devices'), [], 15000);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const updateStatus = async (d) => {
    setError('');
    try {
      await api(`/devices/${d.device_id}`, { method: 'PUT', body: { status: d.status === 'active' ? 'offline' : 'active' } });
      list.reload();
    } catch (e) { setError(e.message); }
  };
  const remove = async (d) => {
    if (!window.confirm(`Delete ${d.serial_no}? This will unpair it from any livestock, machinery, or structure while keeping those records.`)) return;
    setError('');
    try {
      await api(`/devices/${d.device_id}`, { method: 'DELETE' });
      list.reload();
    } catch (e) { setError(e.message); }
  };
  if (list.loading && !list.data) return <PageSkeleton title="IoT devices" />;
  return (
    <div>
      <div className="head"><div><h1>IoT devices</h1><div className="muted">Paired collars, trackers, climate kits and gateways</div></div>{is(R.SYSADMIN, R.ADMIN) && <button onClick={() => setShow(true)}>Pair device</button>}</div>
      <Msg error={error || list.error} />
      <div className="card scroll"><table>
        <thead><tr><th>Type</th><th>Device serial number</th><th>Firmware</th><th>Battery</th><th>Last seen</th><th>Status</th><th /></tr></thead>
        <tbody>{(list.data ?? []).map((d) => (
          <tr key={d.device_id}><td>{d.device_type.replace('_', ' ')}</td><td>{d.serial_no}</td><td>{d.firmware_version ?? '-'}</td>
            <td>{d.battery_level != null ? `${d.battery_level}%` : '-'}</td><td className="muted">{ago(d.last_seen_at)}</td><td><Badge v={d.status} /></td>
            <td>{is(R.SYSADMIN) && <>
              <button className="sm" onClick={() => setEditing(d)}>Edit</button>{' '}
              <button className="sm ghost" onClick={() => updateStatus(d)}>{d.status === 'active' ? 'Set offline' : 'Set online'}</button>{' '}
              <button className="sm danger" onClick={() => remove(d)}>Delete</button>
            </>}</td></tr>))}</tbody>
      </table></div>
      {show && <Pair onClose={() => setShow(false)} onSaved={() => { setShow(false); list.reload(); }} />}
      {editing && <DeviceForm device={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
    </div>
  );
}

function Pair({ onClose, onSaved }) {
  const [f, setF] = useState({ device_type: 'rfid_collar', serial_no: '', firmware_version: '1.0.0', battery_level: '' });
  const [error, setError] = useState('');
  const save = async (e) => { e.preventDefault(); try { await api('/devices', { method: 'POST', body: { ...f, battery_level: Number(f.battery_level) } }); onSaved(); } catch (err) { setError(err.message); } };
  return (
    <Modal title="Pair device" onClose={onClose}><Msg error={error} />
      <form onSubmit={save}>
        <label>Type<select value={f.device_type} onChange={(e) => setF({ ...f, device_type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Serial number<input required minLength={3} value={f.serial_no} onChange={(e) => setF({ ...f, serial_no: e.target.value })} /></label>
        <label>Firmware<input value={f.firmware_version} onChange={(e) => setF({ ...f, firmware_version: e.target.value })} /></label>
        <label>Battery percentage<input type="number" min="0" max="100" step="1" required value={f.battery_level} onChange={(e) => setF({ ...f, battery_level: e.target.value })} /></label>
        <div className="row"><button>Pair</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

function DeviceForm({ device, onClose, onSaved }) {
  const [f, setF] = useState({
    device_type: device.device_type,
    serial_no: device.serial_no,
    firmware_version: device.firmware_version ?? '',
    battery_level: device.battery_level ?? '',
  });
  const [error, setError] = useState('');
  const save = async (e) => {
    e.preventDefault();
    const body = {
      ...f,
      battery_level: f.battery_level === '' ? null : Number(f.battery_level),
      firmware_version: f.firmware_version || null,
    };
    try {
      await api(`/devices/${device.device_id}`, { method: 'PUT', body });
      onSaved();
    } catch (err) { setError(err.message); }
  };
  return (
    <Modal title={`Edit device: ${device.serial_no}`} onClose={onClose}><Msg error={error} />
      <form onSubmit={save}>
        <label>Type<select value={f.device_type} onChange={(e) => setF({ ...f, device_type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Serial number<input required minLength={3} value={f.serial_no} onChange={(e) => setF({ ...f, serial_no: e.target.value })} /></label>
        <label>Firmware<input value={f.firmware_version} onChange={(e) => setF({ ...f, firmware_version: e.target.value })} /></label>
        <label>Battery percentage<input type="number" min="0" max="100" step="1" value={f.battery_level} onChange={(e) => setF({ ...f, battery_level: e.target.value })} /></label>
        <div className="row"><button>Save changes</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
