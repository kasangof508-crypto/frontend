import { api, download } from '../api.js';
import { useState } from 'react';
import { useLoad, fmt } from '../hooks.js';
import { Msg, PageSkeleton } from '../components/ui.jsx';

const money = (amount) => `KES ${Number(amount ?? 0).toFixed(2)}`;
const dateOnly = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').slice(0, 10));

export default function MyPayslips() {
  const slips = useLoad(() => api('/payroll/mine'), []);
  if (slips.loading && !slips.data) return <PageSkeleton title="My payslips" />;

  return (
    <div>
      <div className="head"><div><h1>My payslips</h1><div className="muted">Your personal monthly payroll details</div></div></div>
      <Msg error={slips.error} />
      {slips.data?.length
        ? slips.data.map((slip) => <Payslip key={slip.entry_id} slip={slip} />)
        : !slips.error && <div className="card"><p className="muted">No payslips are available for your account yet.</p></div>}
    </div>
  );
}

function Payslip({ slip }) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const month = dateOnly(slip.payroll_month).slice(0, 7);
  const downloadSlip = async () => {
    setDownloading(true);
    setDownloadError('');
    try {
      await download(`/payroll/mine/${slip.entry_id}/download`, `SAFM_payslip_${month}.pdf`);
    } catch (error) { setDownloadError(error.message); } finally { setDownloading(false); }
  };
  return (
    <section className="card">
      <div className="head">
        <div><h2 style={{ margin: 0 }}>{month} payslip</h2>
          <div className="muted">Pay period: {dateOnly(slip.period_start)} – {dateOnly(slip.period_end)} · {slip.role_name}</div>
        </div>
        <div className="row"><strong>{money(slip.total_amount_kes)}</strong>
          <button type="button" className="sm" disabled={downloading} onClick={downloadSlip}>{downloading ? 'Preparing...' : 'Download PDF'}</button>
        </div>
      </div>
      <Msg error={downloadError} />
      <div className="scroll"><table>
        <thead><tr><th>Pay item</th><th>Details</th><th>Amount (KES)</th></tr></thead>
        <tbody>
          <tr><td>Base pay</td><td>{Number(slip.hourly_rate_kes) > 0
            ? `${Number(slip.hours_worked).toFixed(2)} hours × ${money(slip.hourly_rate_kes)}/hour`
            : slip.role_name === 'Farm Administrator' ? 'Monthly salary' : 'No hourly base pay'}</td><td>{money(slip.base_amount_kes)}</td></tr>
          {Number(slip.treatment_cost_kes) > 0 && <>
            <tr><td>Veterinary treatment reimbursements</td><td>{slip.treatments.length} treatment record(s)</td><td>{money(slip.treatment_cost_kes)}</td></tr>
            {slip.treatments.map((treatment) => (
              <tr key={treatment.record_id}>
                <td className="muted">Treatment — {treatment.tag_id}</td>
                <td className="muted">{fmt(treatment.examined_at)}{treatment.treatment ? ` · ${treatment.treatment}` : ''}</td>
                <td>{money(treatment.treatment_cost_kes)}</td>
              </tr>
            ))}
          </>}
          {Number(slip.adjustment_kes) !== 0 && <tr>
            <td>Payroll adjustment</td><td>{slip.adjustment_note || 'Adjustment recorded by farm administration'}</td><td>{money(slip.adjustment_kes)}</td>
          </tr>}
          <tr><th colSpan="2">Total payroll amount</th><th>{money(slip.total_amount_kes)}</th></tr>
        </tbody>
      </table></div>
      {slip.adjusted_by && <p className="muted">Adjusted by {slip.adjusted_by}{slip.updated_at ? ` · ${fmt(slip.updated_at)}` : ''}</p>}
    </section>
  );
}
