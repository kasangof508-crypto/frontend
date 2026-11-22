import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useLoad, fmt } from '../hooks.js';
import { Badge, Msg, PageSkeleton } from '../components/ui.jsx';

// Worker screen: large buttons, GPS tracking while on shift, offline queue for location fixes.
const QUEUE = 'safm_loc_queue';
const position = () => new Promise((res, rej) => navigator.geolocation
  ? navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }), rej, { enableHighAccuracy: true, timeout: 15000 })
  : rej(new Error('GPS not available on this device')));

export default function MyTasks() {
  const tasks = useLoad(() => api('/tasks'), [], 15000);
  const shift = useLoad(() => api('/attendance/me'), []);
  const [error, setError] = useState('');
  const timer = useRef(null);

  // 1 GPS fix per minute while on shift; failed uploads are kept in a local queue and re-sent later (offline-first)
  useEffect(() => {
    if (!shift.data?.signed_in) return undefined;
    const tick = async () => {
      try {
        const p = await position();
        const queue = [...JSON.parse(localStorage.getItem(QUEUE) || '[]'), { ...p, recorded_at: new Date().toISOString() }].slice(-100);
        try { await api('/locations', { method: 'POST', body: { fixes: queue } }); localStorage.removeItem(QUEUE); }
        catch { localStorage.setItem(QUEUE, JSON.stringify(queue)); }
      } catch { /* no GPS fix this minute */ }
    };
    tick(); timer.current = setInterval(tick, 60_000);
    return () => clearInterval(timer.current);
  }, [shift.data?.signed_in]);

  const act = async (fn) => { setError(''); try { await fn(); shift.reload(); tasks.reload(); } catch (e) { setError(e.message); } };
  const signIn = () => act(async () => { let p = {}; try { p = await position(); } catch { /* allow sign-in without GPS */ } await api('/attendance/sign-in', { method: 'POST', body: { lat: p.lat, lng: p.lng, auth_method: 'password' } }); });
  const signOut = () => act(() => api('/attendance/sign-out', { method: 'POST' }));
  const setStatus = (task, status) => act(async () => {
    let p = {}; if (status === 'in_progress') { try { p = await position(); } catch { /* server decides */ } }
    await api(`/tasks/${task.task_id}/status`, { method: 'POST', body: { status, lat: p.lat, lng: p.lng } });
  });
  const list = (tasks.data ?? []).filter((x) => x.status !== 'cancelled');
  if ((tasks.loading && !tasks.data) || (shift.loading && !shift.data)) return <div className="worker"><PageSkeleton title="My tasks" /></div>;

  return (
    <div className="worker">
      <div className="head"><h1>My tasks</h1></div>
      <Msg error={error || tasks.error} />
      <div className="card">
        <p><strong>{shift.data?.signed_in ? 'You are on shift' : 'You are not on shift'}</strong>{shift.data?.since && <span className="muted"> - {fmt(shift.data.since)}</span>}</p>
        {shift.data?.signed_in ? <button className="danger" onClick={signOut}>Sign out</button> : <button onClick={signIn}>Sign in to start shift</button>}
      </div>
      {list.length === 0 && <p className="muted">No tasks assigned</p>}
      {list.map((k) => (
        <div className="task" key={k.task_id}>
          <div className="head" style={{ marginBottom: '.25rem' }}><h3>{k.title}</h3><Badge v={k.status}>{k.status.replace('_', ' ')}</Badge></div>
          {k.description && <p>{k.description}</p>}
          <div className="muted">Zone: {k.zone_name ?? '-'} | Due: {fmt(k.due_at)}</div>
          <div style={{ marginTop: '.6rem' }}>
            {k.status === 'assigned' && <button disabled={!shift.data?.signed_in} onClick={() => setStatus(k, 'in_progress')}>Start</button>}
            {k.status === 'in_progress' && <button onClick={() => setStatus(k, 'completed')}>Complete</button>}
          </div>
        </div>
      ))}
    </div>
  );
}
