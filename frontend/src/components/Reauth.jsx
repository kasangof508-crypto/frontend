import { useState } from 'react';
import { Modal, Msg } from './ui.jsx';

/**
 * Password re-entry for critical changes (thresholds, actuator commands, emergency stop).
 * const [reauthUI, ask] = useReauth();   ask('Confirm ...', async (password) => { await api(..., { password }) })
 */
export function useReauth() {
  const [req, setReq] = useState(null);
  const ask = (title, run) => setReq({ title, run });
  const ui = req && <ReauthModal req={req} close={() => setReq(null)} />;
  return [ui, ask];
}

function ReauthModal({ req, close }) {
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await req.run(pw); close(); } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Modal title="Confirm with your password" onClose={close}>
      <p className="muted">{req.title}</p>
      <Msg error={error} />
      <form onSubmit={submit}>
        <label>Password<input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></label>
        <div className="row"><button disabled={busy || !pw}>Confirm</button><button type="button" className="ghost" onClick={close}>Cancel</button></div>
      </form>
    </Modal>
  );
}
