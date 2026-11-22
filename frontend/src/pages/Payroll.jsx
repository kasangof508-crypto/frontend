import { useState } from 'react';
import { api } from '../api.js';
import { useLoad, fmt } from '../hooks.js';
import { Msg, PageSkeleton } from '../components/ui.jsx';

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};
const money = (amount) => `KES ${Number(amount ?? 0).toFixed(2)}`;
const dateOnly = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').slice(0, 10));

export default function Payroll() {
  const runs = useLoad(() => api('/payroll'), []);
  const [month, setMonth] = useState(currentMonth());
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({});
  const detail = useLoad(() => selectedId ? api(`/payroll/${selectedId}`) : Promise.resolve(null), [selectedId]);
  const selectedDetail = detail.data?.run?.run_id === selectedId;

  if (runs.loading && !runs.data) return <PageSkeleton title="Payroll" />;
  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage({});
    try {
      const run = await api('/payroll', { method: 'POST', body: { month } });
      setSelectedId(run.run_id);
      runs.reload();
      setMessage({ ok: `Payroll created for ${month}` });
    } catch (error) {
      setMessage({ error: error.message });
    } finally { setBusy(false); }
  };

  return (
    <div>
      <div className="head"><div><h1>Payroll</h1><div className="muted">Monthly payroll for workers, machine operators, veterinarians, and farm administrators</div></div></div>
      <Msg error={message.error || runs.error} ok={message.ok} />
      <form className="card" onSubmit={create}>
        <h2>Create monthly payroll</h2>
        <p className="muted">Workers: KES 150/hour; machine operators: KES 200/hour; farm administrators: KES 35,000/month. Vet treatment costs are reimbursed.</p>
        <div className="row"><label>Payroll month<input type="month" required value={month} onChange={(e) => setMonth(e.target.value)} /></label>
          <button disabled={busy}>{busy ? 'Creating...' : 'Create payroll'}</button></div>
      </form>

      <div className="card scroll"><h2>Payroll runs</h2>
        <table><thead><tr><th>Month</th><th>Period</th><th>Employees</th><th>Total (KES)</th><th>Created</th><th>By</th><th /></tr></thead>
          <tbody>{(runs.data ?? []).map((run) => (
            <tr key={run.run_id} className={selectedId === run.run_id ? 'sel' : undefined}>
              <td>{dateOnly(run.payroll_month).slice(0, 7)}</td>
              <td>{dateOnly(run.period_start)} – {dateOnly(run.period_end)}</td>
              <td>{run.employee_count}</td><td>{money(run.total_amount_kes)}</td><td>{fmt(run.created_at)}</td><td>{run.created_by}</td>
              <td><button className="sm" onClick={() => { setMessage({}); setSelectedId(run.run_id); }}>View</button></td>
            </tr>
          ))}</tbody></table>
        {!(runs.data ?? []).length && <p className="muted">No payroll runs yet.</p>}
      </div>
      {selectedId && (detail.loading && !selectedDetail
        ? <div className="card"><p className="muted">Loading payroll details...</p></div>
        : detail.error ? <div className="card"><Msg error={detail.error} /></div>
          : selectedDetail && <PayrollDetail key={detail.data.run.run_id} detail={detail.data} onSaved={() => { detail.reload(); runs.reload(); }} />)}
    </div>
  );
}

function PayrollDetail({ detail, onSaved }) {
  const total = detail.entries.reduce((sum, entry) => sum + Number(entry.total_amount_kes), 0);
  return (
    <section className="card scroll">
      <h2>Payroll details: {dateOnly(detail.run.payroll_month).slice(0, 7)}</h2>
      <p className="muted">Adjustments can be positive or negative. Each employee’s final amount cannot be below zero. Vet treatment reimbursements are linked to this payroll and will not be included again.</p>
      <table><thead><tr><th>Employee</th><th>Role</th><th>Hours</th><th>Rate (KES/hour)</th><th>Base (KES)</th><th>Vet expenses (KES)</th><th>Adjustment (KES)</th><th>Total (KES)</th><th>Adjusted by</th><th /></tr></thead>
        <tbody>{detail.entries.map((entry) => <PayrollRow key={entry.entry_id} entry={entry} onSaved={onSaved} />)}</tbody>
      </table>
      <p><strong>Run total: {money(total)}</strong></p>
    </section>
  );
}

function PayrollRow({ entry, onSaved }) {
  const [adjustment, setAdjustment] = useState(String(entry.adjustment_kes ?? 0));
  const [note, setNote] = useState(entry.adjustment_note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showTreatments, setShowTreatments] = useState(false);
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`/payroll/${entry.run_id}/entries/${entry.entry_id}`, {
        method: 'PUT', body: { adjustment_kes: Number(adjustment), adjustment_note: note || undefined },
      });
      onSaved();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <>
      <tr>
        <td>{entry.full_name}</td><td>{entry.role_name}</td><td>{Number(entry.hours_worked).toFixed(2)}</td>
        <td>{Number(entry.hourly_rate_kes) ? money(entry.hourly_rate_kes) : '-'}</td><td>{money(entry.base_amount_kes)}</td>
        <td>{entry.role_name === 'Veterinarian' && entry.treatments.length
          ? <button className="sm ghost" onClick={() => setShowTreatments((show) => !show)}>{money(entry.treatment_cost_kes)} ({entry.treatments.length})</button>
          : money(entry.treatment_cost_kes)}</td>
        <td style={{ minWidth: 230 }}>
          <label style={{ margin: 0 }}>Adjustment<input type="number" step="0.01" value={adjustment} onChange={(e) => setAdjustment(e.target.value)} /></label>
          <label style={{ margin: '.3rem 0 0' }}>Reason<input maxLength="500" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          {error && <div className="err">{error}</div>}
        </td>
        <td>{money(entry.total_amount_kes)}</td><td>{entry.adjusted_by ?? '-'}</td>
        <td><button className="sm" disabled={busy || adjustment === ''} onClick={save}>{busy ? 'Saving...' : 'Save'}</button></td>
      </tr>
      {showTreatments && entry.treatments.map((treatment) => (
        <tr key={treatment.record_id}>
          <td colSpan="2" className="muted">Treatment: {treatment.tag_id} — {treatment.treatment || 'No treatment details'}</td>
          <td colSpan="2" className="muted">{fmt(treatment.examined_at)}</td>
          <td colSpan="2">{money(treatment.treatment_cost_kes)}</td><td colSpan="4" />
        </tr>
      ))}
    </>
  );
}
