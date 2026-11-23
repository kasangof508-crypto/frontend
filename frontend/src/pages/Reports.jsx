import { useState } from 'react';
import { api, download } from '../api.js';
import { useAuth, ROLES as R } from '../auth.jsx';
import { useLoad, fmt, today, daysAgo } from '../hooks.js';
import { Msg, PageSkeleton } from '../components/ui.jsx';

const TYPES = [
  ['livestock', 'Livestock productivity'],
  ['weekly_performance', 'Weekly farm performance'],
  ['environment', 'Environmental trends'],
  ['fuel_efficiency', 'Fuel efficiency'],
  ['milk_produce', 'Milk produce'],
  ['crop_produce', 'Crop produce'],
  ['produce_sale', 'Produce sale'],
];

export default function Reports() {
  const { is } = useAuth();
  const canMake = is(R.ADMIN, R.VET, R.SYSADMIN);
  const types = is(R.VET) ? TYPES.filter(([k]) => k === 'livestock') : TYPES;
  const [f, setF] = useState({ report_type: types[0][0], format: 'pdf', from: daysAgo(7), to: today() });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({});
  const list = useLoad(() => api('/reports'), []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (list.loading && !list.data) return <PageSkeleton title="Reports and analytics" />;

  const generate = async (e) => {
    e.preventDefault(); setBusy(true); setMsg({});
    try { const r = await api('/reports', { method: 'POST', body: f }); setMsg({ ok: `Report generated in ${r.seconds} s` }); list.reload(); await save(r.report_id, f.report_type, f.format); }
    catch (err) { setMsg({ error: err.message }); } finally { setBusy(false); }
  };
  const save = (id, type, format) => download(`/reports/${id}/download`, `SAFM_${type}.${format}`).catch((e) => setMsg({ error: e.message }));

  return (
    <div>
      <div className="head"><div><h1>Reports and analytics</h1><div className="muted">Exports as PDF or Excel</div></div></div>
      {canMake && (
        <form className="card" onSubmit={generate}><h2>Generate report</h2><Msg error={msg.error} ok={msg.ok} />
          <div className="row">
            <label>Report<select value={f.report_type} onChange={set('report_type')}>{types.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label>From<input type="date" required value={f.from} onChange={set('from')} /></label>
            <label>To<input type="date" required value={f.to} onChange={set('to')} /></label>
            <label>Format<select value={f.format} onChange={set('format')}><option value="pdf">PDF</option><option value="xlsx">Excel</option></select></label>
            <button disabled={busy}>{busy ? 'Generating...' : 'Generate'}</button>
          </div>
        </form>)}
      <div className="card scroll"><h2>History</h2>
        <table><thead><tr><th>Report</th><th>Period</th><th>Format</th><th>Generated</th><th>By</th><th /></tr></thead>
          <tbody>{(list.data ?? []).map((r) => {
            const p = typeof r.parameters === 'string' ? JSON.parse(r.parameters) : r.parameters;
            return <tr key={r.report_id}><td>{r.report_type.replace('_', ' ')}</td><td>{p?.from} to {p?.to}</td><td>{r.format.toUpperCase()}</td><td>{fmt(r.generated_at)}</td><td>{r.generated_by_name}</td>
              <td><button className="sm" onClick={() => save(r.report_id, r.report_type, r.format)}>Download</button></td></tr>; })}</tbody></table>
      </div>
    </div>
  );
}
