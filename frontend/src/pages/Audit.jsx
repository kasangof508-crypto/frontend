import { useState } from 'react';
import { api } from '../api.js';
import { useLoad, fmt } from '../hooks.js';
import { Msg, PageSkeleton } from '../components/ui.jsx';

export default function Audit() {
  const [action, setAction] = useState('');
  const actions = useLoad(() => api('/audit-log/actions'), []);
  const list = useLoad(() => api(`/audit-log?limit=300${action ? `&action=${encodeURIComponent(action)}` : ''}`), [action]);
  const rows = list.data ?? [];
  if ((actions.loading && !actions.data) || (list.loading && !list.data)) return <PageSkeleton title="Audit log" />;
  return (
    <div>
      <div className="head"><div><h1>Audit log</h1><div className="muted">Immutable record of logins, configuration changes, acknowledgements and exports</div></div>
        <select style={{ width: 220 }} value={action} onChange={(e) => setAction(e.target.value)}><option value="">All actions</option>{(actions.data ?? []).map((a) => <option key={a}>{a}</option>)}</select></div>
      <Msg error={list.error} />
      <div className="card scroll"><table>
        <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th>{rows[0]?.ip_address !== undefined && <><th>IP</th><th>Details</th></>}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.audit_id}><td>{fmt(r.created_at)}</td><td>{r.user_name ?? 'system'}</td><td>{r.action}</td><td>{r.entity ?? '-'}</td>
            {r.ip_address !== undefined && <><td>{r.ip_address}</td><td className="muted" style={{ maxWidth: 360, wordBreak: 'break-word' }}>{r.details ? JSON.stringify(typeof r.details === 'string' ? JSON.parse(r.details) : r.details) : ''}</td></>}</tr>))}</tbody>
      </table></div>
    </div>
  );
}
