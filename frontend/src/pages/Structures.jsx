import { useState } from 'react';
import { api } from '../api.js';
import { useLoad, ago } from '../hooks.js';
import { Badge, Msg, PageSkeleton } from '../components/ui.jsx';
import { useReauth } from '../components/Reauth.jsx';
import LineChart from '../components/Charts.jsx';

const NEXT = { on: 'off', off: 'on', open: 'closed', closed: 'open' };

export default function Structures() {
  const list = useLoad(() => api('/structures'), [], 8000);
  const [reauthUI, ask] = useReauth();
  const [sel, setSel] = useState(null);
  const [error, setError] = useState('');
  const run = (title, fn) => ask(title, async (password) => { await fn(password); list.reload(); });
  if (list.loading && !list.data) return <PageSkeleton title="Structures and climate control" />;

  return (
    <div>
      <div className="head"><div><h1>Structures and climate control</h1><div className="muted">Greenhouses, grain silos and silage pits. Manual changes need your password and are audited.</div></div></div>
      <Msg error={error || list.error} />
      <div className="grid g2">
        {(list.data ?? []).map((s) => (
          <div className="card" key={s.structure_id} style={s.emergency_stop ? { borderColor: 'var(--crit)' } : undefined}>
            <div className="head" style={{ marginBottom: '.5rem' }}>
              <h2 style={{ margin: 0 }}>{s.structure_name}</h2>
              <span>{s.emergency_stop && <Badge v="critical">E-STOP</Badge>} {s.manual_override && <Badge v="warning">manual override</Badge>} {s.open_alerts > 0 && <Badge v="critical">{s.open_alerts} alert(s)</Badge>}</span>
            </div>
            {s.serial_no ? (
              <>
                <div className="grid g4" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: '.75rem' }}>
                  <div><div className="muted">Temperature</div><strong style={{ fontSize: '1.3rem' }}>{s.temperature_c ?? '-'} °C</strong></div>
                  <div><div className="muted">Humidity</div><strong style={{ fontSize: '1.3rem' }}>{s.humidity_pct ?? '-'}%</strong></div>
                  <div><div className="muted">{s.gas_type ?? 'Gas'}</div><strong style={{ fontSize: '1.3rem' }}>{s.gas_ppm ?? '-'} ppm</strong></div>
                </div>
                <div className="muted">Sensor {s.serial_no} - last reading {ago(s.last_reading_at)} {s.device_status === 'offline' && <Badge v="offline">offline</Badge>}</div>
              </>
            ) : <p className="muted">No sensor kit paired to this structure yet (pair one on the IoT devices page).</p>}
            <h3>Actuators</h3>
            <div className="scroll"><table><tbody>{s.actuators.map((a) => (
              <tr key={a.actuator_id}>
                <td style={{ textTransform: 'capitalize' }}>{a.actuator_type}</td><td><Badge v={['on', 'open'].includes(a.state) ? 'active' : 'offline'}>{a.state}</Badge></td><td><Badge v={a.mode === 'auto' ? 'info' : 'warning'}>{a.mode}</Badge></td>
                <td style={{ textAlign: 'right' }}>
                  <button className="sm" onClick={() => run(`Set ${a.actuator_type} of ${s.structure_name} to ${NEXT[a.state]}`, (password) => api(`/structures/actuators/${a.actuator_id}/command`, { method: 'POST', body: { state: NEXT[a.state], password } }))}>Turn {NEXT[a.state]}</button>{' '}
                  {a.mode === 'manual' && <button className="sm ghost" onClick={() => run(`Return ${a.actuator_type} to automatic control`, (password) => api(`/structures/actuators/${a.actuator_id}/auto`, { method: 'POST', body: { password } }))}>Auto</button>}
                </td>
              </tr>))}</tbody></table></div>
            <div className="row" style={{ marginTop: '.75rem' }}>
              <button className="ghost" onClick={() => run(`${s.manual_override ? 'Re-enable' : 'Disable'} automation for ${s.structure_name}`, (password) => api(`/structures/${s.structure_id}/override`, { method: 'POST', body: { manual_override: !s.manual_override, password } }))}>{s.manual_override ? 'Enable automation' : 'Disable automation'}</button>
              <button className={s.emergency_stop ? '' : 'estop'} onClick={() => run(`${s.emergency_stop ? 'Release' : 'ENGAGE'} emergency stop for ${s.structure_name}`, (password) => api(`/structures/${s.structure_id}/estop`, { method: 'POST', body: { engaged: !s.emergency_stop, password } }))}>{s.emergency_stop ? 'Release E-stop' : 'EMERGENCY STOP'}</button>
              <button className="ghost" onClick={() => setSel(sel?.structure_id === s.structure_id ? null : s)}>{sel?.structure_id === s.structure_id ? 'Hide trend' : 'Show trend'}</button>
            </div>
            {sel?.structure_id === s.structure_id && <Trend id={s.structure_id} onError={setError} />}
          </div>
        ))}
      </div>
      {reauthUI}
    </div>
  );
}

function Trend({ id }) {
  const r = useLoad(() => api(`/structures/${id}/readings?hours=48`), [id], 30000);
  const rows = r.data ?? [];
  return <div style={{ marginTop: '1rem' }}><LineChart height={220} series={[
    { label: 'Temperature (°C)', color: '#b3261e', data: rows.map((x) => ({ x: x.recorded_at, y: x.temperature_c })) },
    { label: 'Humidity (%)', color: '#2f6fa8', axis: 'y1', data: rows.map((x) => ({ x: x.recorded_at, y: x.humidity_pct })) }]} /></div>;
}
