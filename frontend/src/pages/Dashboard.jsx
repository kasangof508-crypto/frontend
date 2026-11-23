import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad, ago } from '../hooks.js';
import { Badge, Stat, Msg, PageSkeleton } from '../components/ui.jsx';
import MapView from '../components/MapView.jsx';
import { useAuth, ROLES as R } from '../auth.jsx';
import AttendanceClock from '../components/AttendanceClock.jsx';

export default function Dashboard() {
  const { is } = useAuth();
  const canClockAttendance = is(R.ADMIN, R.VET, R.OPERATOR);
  const { data: d, error } = useLoad(() => api('/dashboard/summary'), [], 10000);
  if (!d) return <div>
    {canClockAttendance && <AttendanceClock />}
    {error ? <><h1>Dashboard</h1><Msg error={error} /></> : <PageSkeleton title="Dashboard" />}
  </div>;
  const sev = Object.fromEntries(d.alerts.by_severity.map((s) => [s.severity, s.n]));
  const taskCount = (s) => d.workforce?.tasks.find((t) => t.status === s)?.n ?? 0;
  return (
    <div>
      {canClockAttendance && <AttendanceClock />}
      <div className="head"><div><h1>Dashboard</h1><div className="muted">Live view - refreshes every 10 seconds</div></div></div>
      <Msg error={error} />
      <div className="grid g4" style={{ marginBottom: '1rem' }}>
        <Stat label="Critical alerts" value={sev.critical ?? 0} tone={sev.critical ? 'crit' : ''} />
        <Stat label="Warnings" value={sev.warning ?? 0} tone={sev.warning ? 'warn' : ''} />
        {d.workforce && <Stat label="Workers on shift" value={`${d.workforce.on_shift} / ${d.workforce.workers}`} sub={`${taskCount('in_progress')} tasks in progress, ${taskCount('assigned')} waiting`} />}
        {d.livestock && <Stat label="Herd" value={d.livestock.herd} tone={d.livestock.with_alerts ? 'warn' : ''} sub={`${d.livestock.with_alerts} with open alerts`} />}
        {d.livestock?.by_type && <>
          <Stat label="Sheep" value={d.livestock.by_type.sheep} />
          <Stat label="Goats" value={d.livestock.by_type.goats} />
          <Stat label="Bulls" value={d.livestock.by_type.bull} />
          <Stat label="Dairy" value={d.livestock.by_type.dairy} />
        </>}
        {d.machinery && <Stat label="Machines due for service" value={d.machinery.service_due} tone={d.machinery.service_due ? 'warn' : ''} sub={`of ${d.machinery.machines} active`} />}
        {d.devices && <Stat label="IoT devices offline" value={d.devices.offline} tone={d.devices.offline ? 'warn' : ''} sub={`${d.devices.online} online`} />}
      </div>

      <div className="grid g2">
        {d.zones && <div className="card"><h2>Live map</h2><MapView zones={d.zones} workers={d.workers} machines={d.machines} /></div>}
        <div className="card">
          <div className="head" style={{ marginBottom: '.5rem' }}><h2 style={{ margin: 0 }}>Open alerts</h2><Link to="/alerts">View all</Link></div>
          {d.alerts.recent.length === 0 && <p className="muted">No open alerts.</p>}
          {d.alerts.recent.map((a) => (
            <div className="alert-item" key={a.alert_id}>
              <Badge v={a.severity} />
              <div style={{ flex: 1 }}>{a.message}<div className="muted">{a.source_module} - {a.alert_type.replace('_', ' ')} - {ago(a.created_at)}</div></div>
              <Badge v={a.status} />
            </div>
          ))}
        </div>
      </div>

      {d.structures && (
        <div className="card">
          <div className="head" style={{ marginBottom: '.5rem' }}><h2 style={{ margin: 0 }}>Structures</h2><Link to="/structures">Climate control</Link></div>
          <div className="scroll"><table>
            <thead><tr><th>Structure</th><th>Type</th><th>Temp</th><th>Humidity</th><th>Gas</th><th>Last reading</th><th /></tr></thead>
            <tbody>{d.structures.map((s) => (
              <tr key={s.structure_id}>
                <td>{s.structure_name}</td><td>{s.structure_type.replace('_', ' ')}</td>
                <td>{s.temperature_c != null ? `${s.temperature_c} °C` : '-'}</td><td>{s.humidity_pct != null ? `${s.humidity_pct}%` : '-'}</td><td>{s.gas_ppm != null ? `${s.gas_ppm} ppm` : '-'}</td>
                <td className="muted">{s.recorded_at ? ago(s.recorded_at) : 'no sensor data'}</td><td>{s.emergency_stop ? <Badge v="critical">E-STOP</Badge> : ''}</td>
              </tr>))}</tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}
