import { useState } from 'react';
import { api } from '../api.js';
import { useLoad, fmt } from '../hooks.js';
import { Msg } from './ui.jsx';

export default function AttendanceClock() {
  const shift = useLoad(() => api('/attendance/me'), [], 30000);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({});
  const toggle = async () => {
    const signingOut = shift.data?.signed_in;
    setBusy(true);
    setMessage({});
    try {
      await api(`/attendance/${signingOut ? 'sign-out' : 'sign-in'}`, { method: 'POST', body: {} });
      await shift.reload();
      setMessage({ ok: signingOut ? 'Shift ended' : 'Shift started' });
    } catch (error) { setMessage({ error: error.message }); } finally { setBusy(false); }
  };
  return (
    <div className="card">
      <div className="head">
        <div><h2>Shift attendance</h2>
          {shift.loading && !shift.data ? <span className="muted">Loading attendance...</span>
            : shift.data?.signed_in ? <span className="muted">Shift started {fmt(shift.data.since)}</span>
              : <span className="muted">You are currently signed out</span>}
        </div>
        <button disabled={busy || shift.loading || !shift.data} onClick={toggle}>
          {busy ? 'Saving...' : shift.data?.signed_in ? 'Clock out' : 'Clock in'}
        </button>
      </div>
      <Msg error={shift.error || message.error} ok={message.ok} />
    </div>
  );
}
