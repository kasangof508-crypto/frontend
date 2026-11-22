import { useState } from 'react';
import { api } from '../api.js';
import { useAuth, ROLES as R } from '../auth.jsx';
import { useLoad, fmt, ago } from '../hooks.js';
import { Badge, Modal, Msg, PageSkeleton } from '../components/ui.jsx';
import LineChart from '../components/Charts.jsx';

const PEN_NAMES = ['bull pen', 'dairy pen', 'sheep pen', 'goat pen'];

export default function Livestock() {
  const { is } = useAuth();
  const vet = is(R.VET);
  const herd = useLoad(() => api('/livestock'), [], 10000);
  const zones = useLoad(() => api('/zones'), []);
  const pens = PEN_NAMES.map((name) => (zones.data ?? []).find((zone) => zone.zone_type === 'pen' && zone.zone_name.toLowerCase() === name)).filter(Boolean);
  const [sel, setSel] = useState(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [registeredTag, setRegisteredTag] = useState('');
  const [message, setMessage] = useState({});
  const removeAnimal = async (animal) => {
    if (!window.confirm(`Delete ${animal.tag_id}? It will be removed from the active herd, but its health and telemetry history will be retained.`)) return;
    setRegisteredTag('');
    setMessage({});
    try {
      await api(`/livestock/${animal.animal_id}`, { method: 'DELETE' });
      setSel((current) => current?.animal_id === animal.animal_id ? null : current);
      setMessage({ ok: `${animal.tag_id} was deleted from the active herd.` });
      herd.reload();
    } catch (error) { setMessage({ error: error.message }); }
  };
  if (herd.loading && !herd.data) return <PageSkeleton title="Livestock" />;
  return (
    <div>
      <div className="head"><div><h1>Livestock</h1><div className="muted">RFID collar telemetry, health records and breeding events</div></div>{vet && <button onClick={() => { setRegisteredTag(''); setAdding(true); }}>Register animal</button>}</div>
      <Msg error={herd.error || message.error} ok={registeredTag ? `Animal registered. Generated RFID tag: ${registeredTag}` : message.ok} />
      <div className="card scroll"><table>
        <thead><tr><th>Tag</th><th>Breed</th><th>Sex</th><th>Zone</th><th>Temp</th><th>Activity</th><th>Battery</th><th>Last reading</th><th>Alerts</th>{vet && <th />}</tr></thead>
        <tbody>{(herd.data ?? []).map((a) => (
          <tr key={a.animal_id} className={`clickable ${sel?.animal_id === a.animal_id ? 'sel' : ''}`} onClick={() => setSel(a)}>
            <td><strong>{a.tag_id}</strong></td><td>{a.breed ?? '-'}</td><td>{a.sex}</td><td>{a.zone_name ?? '-'}</td>
            <td style={{ color: a.temperature_c > 39.5 ? 'var(--crit)' : undefined, fontWeight: a.temperature_c > 39.5 ? 700 : 400 }}>{a.temperature_c != null ? `${a.temperature_c} °C` : '-'}</td>
            <td>{a.activity_index ?? '-'}</td><td>{a.battery_level != null ? `${a.battery_level}%` : '-'}</td><td className="muted">{ago(a.last_reading_at)}</td>
            <td>{a.open_alerts > 0 ? <Badge v="warning">{a.open_alerts}</Badge> : ''}</td>
            {vet && <td onClick={(e) => e.stopPropagation()}>
              <button className="sm" onClick={() => setEditing(a)}>Edit</button>{' '}
              <button className="sm danger" onClick={() => removeAnimal(a)}>Delete</button>
            </td>}
          </tr>))}</tbody>
      </table></div>
      {sel && <Detail key={sel.animal_id} animal={sel} vet={vet} />}
      {adding && <AddAnimal zones={pens} onClose={() => setAdding(false)} onSaved={(tagId) => { setAdding(false); setRegisteredTag(tagId); herd.reload(); }} />}
      {editing && <EditAnimal animal={editing} zones={pens} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); herd.reload(); }} />}
    </div>
  );
}

function Detail({ animal, vet }) {
  const [hours, setHours] = useState(24);
  const tel = useLoad(() => api(`/livestock/${animal.animal_id}/telemetry?hours=${hours}`), [animal.animal_id, hours], 30000);
  const rec = useLoad(() => api(`/livestock/${animal.animal_id}/health-records`), [animal.animal_id]);
  const ev = useLoad(() => api(`/livestock/${animal.animal_id}/breeding-events`), [animal.animal_id]);
  const alerts = useLoad(() => api('/alerts?active=1'), [animal.animal_id]);
  const mine = (alerts.data ?? []).filter((a) => a.entity_id === animal.animal_id);
  const [f, setF] = useState({ diagnosis: '', treatment: '', notes: '', treatment_cost_kes: '', alert_id: '' });
  const [evType, setEvType] = useState('insemination');
  const [msg, setMsg] = useState({});
  const rows = tel.data ?? [];

  const saveRecord = async (e) => {
    e.preventDefault(); setMsg({});
    try { await api(`/livestock/${animal.animal_id}/health-records`, { method: 'POST', body: { ...f, treatment_cost_kes: f.treatment_cost_kes === '' ? undefined : Number(f.treatment_cost_kes), alert_id: f.alert_id || undefined } }); setF({ diagnosis: '', treatment: '', notes: '', treatment_cost_kes: '', alert_id: '' }); setMsg({ ok: 'Health record saved' }); rec.reload(); alerts.reload(); }
    catch (err) { setMsg({ error: err.message }); }
  };
  const addEvent = async () => { try { await api(`/livestock/${animal.animal_id}/breeding-events`, { method: 'POST', body: { event_type: evType } }); ev.reload(); } catch (err) { setMsg({ error: err.message }); } };

  return (
    <div className="card">
      <div className="head"><h2 style={{ margin: 0 }}>{animal.tag_id} - {animal.breed ?? animal.species}</h2>
        <select style={{ width: 'auto' }} value={hours} onChange={(e) => setHours(Number(e.target.value))}><option value={6}>6 h</option><option value={24}>24 h</option><option value={72}>3 days</option><option value={168}>7 days</option></select></div>
      <LineChart series={[
        { label: 'Temperature (°C)', color: '#b3261e', data: rows.map((r) => ({ x: r.recorded_at, y: r.temperature_c })) },
        { label: 'Activity index', color: '#3f8f4f', axis: 'y1', data: rows.map((r) => ({ x: r.recorded_at, y: r.activity_index })) }]} />
      <Msg error={msg.error} ok={msg.ok} />
      <div className="grid g2">
        <div>
          <h3>Health records</h3>
          {(rec.data ?? []).length === 0 && <p className="muted">No records yet.</p>}
          {(rec.data ?? []).map((r) => <div key={r.record_id} className="alert-item"><div><strong>{fmt(r.examined_at)}</strong> - {r.vet}<div>{r.diagnosis}{r.treatment ? ` | Treatment: ${r.treatment}` : ''}</div><div className="muted">{r.notes}{r.treatment_cost_kes != null ? ` | Cost: KES ${Number(r.treatment_cost_kes).toFixed(2)}` : ''}</div></div></div>)}
          {vet && <form onSubmit={saveRecord} style={{ marginTop: '.75rem' }}>
            <label>Diagnosis<input value={f.diagnosis} onChange={(e) => setF({ ...f, diagnosis: e.target.value })} /></label>
            <label>Treatment<input value={f.treatment} onChange={(e) => setF({ ...f, treatment: e.target.value })} /></label>
            <label>Notes<textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
            <label>Treatment cost incurred (KES)<input type="number" min="0" step="0.01" value={f.treatment_cost_kes} onChange={(e) => setF({ ...f, treatment_cost_kes: e.target.value })} /></label>
            {mine.length > 0 && <label>Resolves alert<select value={f.alert_id} onChange={(e) => setF({ ...f, alert_id: e.target.value })}><option value="">(none)</option>{mine.map((a) => <option key={a.alert_id} value={a.alert_id}>{a.alert_type}: {a.message.slice(0, 50)}</option>)}</select></label>}
            <button>Save examination</button></form>}
        </div>
        <div>
          <h3>Breeding events</h3>
          {(ev.data ?? []).length === 0 && <p className="muted">No events yet.</p>}
          {(ev.data ?? []).map((e) => <div key={e.event_id} className="alert-item"><Badge v="info">{e.event_type.replace('_', ' ')}</Badge><span>{fmt(e.detected_at)}</span></div>)}
          {vet && <div className="row" style={{ marginTop: '.75rem' }}><select value={evType} onChange={(e) => setEvType(e.target.value)}><option value="estrus">estrus</option><option value="insemination">insemination</option><option value="pregnancy_check">pregnancy check</option><option value="calving">calving</option></select><button onClick={addEvent}>Record event</button></div>}
        </div>
      </div>
    </div>
  );
}

function AddAnimal({ zones, onClose, onSaved }) {
  const collars = useLoad(() => api('/livestock/available-collars'), []);
  const [f, setF] = useState({ species: 'cattle', breed: '', sex: 'F', date_of_birth: '', zone_id: '', collar_device_id: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    try {
      const animal = await api('/livestock', { method: 'POST', body: {
        ...f, breed: f.breed || undefined, date_of_birth: f.date_of_birth || undefined,
        zone_id: f.zone_id ? Number(f.zone_id) : null, collar_device_id: f.collar_device_id || undefined,
      } });
      onSaved(animal.tag_id);
    } catch (err) { setError(err.message); }
  };
  return (
    <Modal title="Register animal" onClose={onClose}><Msg error={error || collars.error} />
      <form onSubmit={save}>
        <p className="muted">The RFID tag is generated automatically from the highest existing numeric tag. If none exists, the first tag will be COW-0001.</p>
        <div className="row"><label>Species<input value={f.species} onChange={set('species')} /></label><label>Breed<input value={f.breed} onChange={set('breed')} /></label></div>
        <div className="row"><label>Sex<select value={f.sex} onChange={set('sex')}><option>F</option><option>M</option></select></label><label>Date of birth<input type="date" value={f.date_of_birth} onChange={set('date_of_birth')} /></label></div>
        <label>Pen / pasture<select value={f.zone_id} onChange={set('zone_id')}><option value="">-</option>{zones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}</select></label>
        <label>Available RFID collar<select required value={f.collar_device_id} onChange={set('collar_device_id')} disabled={collars.loading || !(collars.data ?? []).length}>
          <option value="">{collars.loading ? 'Looking up collars...' : 'Select an unused collar...'}</option>
          {(collars.data ?? []).map((device) => <option key={device.device_id} value={device.device_id}>{device.serial_no}{device.battery_level != null ? ` - ${device.battery_level}% battery` : ''}</option>)}
        </select></label>
        {!collars.loading && !collars.error && !(collars.data ?? []).length && <p className="muted">No unused active RFID collars are available. Pair or reactivate a collar before registering an animal.</p>}
        <div className="row"><button disabled={collars.loading || !(collars.data ?? []).length}>Save</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

function EditAnimal({ animal, zones, onClose, onSaved }) {
  const collars = useLoad(() => api('/livestock/available-collars'), []);
  const [f, setF] = useState({
    tag_id: animal.tag_id, species: animal.species, breed: animal.breed ?? '', sex: animal.sex,
    date_of_birth: animal.date_of_birth ? String(animal.date_of_birth).slice(0, 10) : '',
    zone_id: animal.zone_id ?? '', collar_device_id: animal.collar_device_id ?? '',
  });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api(`/livestock/${animal.animal_id}`, { method: 'PUT', body: {
        tag_id: f.tag_id, species: f.species, breed: f.breed || undefined, sex: f.sex,
        date_of_birth: f.date_of_birth || undefined, zone_id: f.zone_id ? Number(f.zone_id) : null,
        collar_device_id: f.collar_device_id || null,
      } });
      onSaved();
    } catch (err) { setError(err.message); }
  };
  return (
    <Modal title={`Edit animal: ${animal.tag_id}`} onClose={onClose}><Msg error={error || collars.error} />
      <form onSubmit={save}>
        <label>RFID tag number<input required value={f.tag_id} onChange={set('tag_id')} /></label>
        <div className="row"><label>Species<input required value={f.species} onChange={set('species')} /></label><label>Breed<input value={f.breed} onChange={set('breed')} /></label></div>
        <div className="row"><label>Sex<select value={f.sex} onChange={set('sex')}><option>F</option><option>M</option></select></label><label>Date of birth<input type="date" value={f.date_of_birth} onChange={set('date_of_birth')} /></label></div>
        <label>Pen / pasture<select value={f.zone_id} onChange={set('zone_id')}><option value="">-</option>{zones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}</select></label>
        <label>RFID collar<select value={f.collar_device_id} onChange={set('collar_device_id')} disabled={collars.loading}>
          <option value="">No collar</option>
          {animal.collar_device_id && <option value={animal.collar_device_id}>{animal.collar_serial_no ?? 'Current collar'}</option>}
          {(collars.data ?? []).map((device) => <option key={device.device_id} value={device.device_id}>{device.serial_no}{device.battery_level != null ? ` - ${device.battery_level}% battery` : ''}</option>)}
        </select></label>
        <div className="row"><button disabled={collars.loading}>Save changes</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
