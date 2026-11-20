import { useState } from 'react';
import { api, download } from '../api.js';
import { useAuth, ROLES as R } from '../auth.jsx';
import { useLoad, fmt } from '../hooks.js';
import { Modal, Msg, PageSkeleton } from '../components/ui.jsx';

const today = () => new Date().toISOString().slice(0, 10);

export default function Production() {
  const { is } = useAuth();
  const admin = is(R.ADMIN);
  const cows = useLoad(() => api('/production/cows'), []);
  const crops = useLoad(() => api('/production/crops'), []);
  const milk = useLoad(() => api('/production/milk'), []);
  const harvests = useLoad(() => api('/production/harvests'), []);
  const sales = useLoad(() => admin ? api('/production/sales') : Promise.resolve([]), [admin], 10000);
  const mpesaRequests = useLoad(() => admin ? api('/production/mpesa-requests') : Promise.resolve([]), [admin], 10000);
  const inventory = useLoad(() => admin ? api('/production/inventory') : Promise.resolve([]), [admin]);
  const customers = useLoad(() => admin ? api('/production/customers') : Promise.resolve([]), [admin]);
  const [milkForm, setMilkForm] = useState({ animal_id: '', litres: '', notes: '' });
  const [harvestForm, setHarvestForm] = useState({ crop_id: '', quantity: '', unit: 'kg', notes: '' });
  const [cropForm, setCropForm] = useState({ crop_name: '', variety: '', zone_id: '', planted_on: today(), area_ha: '' });
  const [saleForm, setSaleForm] = useState({ stock_id: '', customer_id: '', quantity: '', unit_price_kes: '', payment_method: 'cash', buyer_phone: '' });
  const [customerForm, setCustomerForm] = useState({ full_name: '', phone: '', address: '' });
  const [tab, setTab] = useState('sale');
  const [editingMilk, setEditingMilk] = useState(null);
  const [editingHarvest, setEditingHarvest] = useState(null);
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState(false);
  const [promptBusy, setPromptBusy] = useState(null);
  const [receiptSale, setReceiptSale] = useState(null);
  const zones = useLoad(() => api('/zones'), []);
  const initialLoads = [cows, crops, milk, harvests, sales, mpesaRequests, inventory, customers, zones];
  if (initialLoads.some((resource) => resource.loading && !resource.data)) return <PageSkeleton title="Farm production" />;
  const activeCrops = (crops.data ?? []).filter((c) => c.status === 'active');
  const fieldZones = (zones.data ?? []).filter((z) => z.zone_type === 'field' && ['north field', 'south field'].includes(z.zone_name.trim().toLowerCase()));
  const availableInventory = (inventory.data ?? []).filter((item) => Number(item.available_quantity) > 0);
  const selectedStock = availableInventory.find((item) => item.stock_id === Number(saleForm.stock_id));
  const selectedCustomer = (customers.data ?? []).find((customer) => customer.customer_id === Number(saleForm.customer_id));
  const setForm = (setter) => (key) => (e) => setter((form) => ({ ...form, [key]: e.target.value }));
  const refresh = () => { milk.reload(); harvests.reload(); crops.reload(); sales.reload(); mpesaRequests.reload(); inventory.reload(); customers.reload(); };
  const submit = (action) => async (e) => {
    e.preventDefault();
    setBusy(true); setMsg({});
    try {
      const result = await action();
      refresh();
      setMsg({ ok: result?.message || 'Record saved successfully' });
    }
    catch (err) { setMsg({ error: err.message }); }
    finally { setBusy(false); }
  };
  const recordMilk = submit(() => api('/production/milk', { method: 'POST', body: { ...milkForm, litres: Number(milkForm.litres), notes: milkForm.notes || undefined } }));
  const recordHarvest = submit(() => api('/production/harvests', { method: 'POST', body: { ...harvestForm, crop_id: Number(harvestForm.crop_id), quantity: Number(harvestForm.quantity), notes: harvestForm.notes || undefined } }));
  const addCrop = submit(async () => {
    await api('/production/crops', { method: 'POST', body: {
      ...cropForm, zone_id: Number(cropForm.zone_id),
      area_ha: cropForm.area_ha === '' ? null : Number(cropForm.area_ha), variety: cropForm.variety || undefined,
    } });
    setCropForm({ crop_name: '', variety: '', zone_id: '', planted_on: today(), area_ha: '' });
  });
  const recordSale = submit(async () => {
    try {
      const result = await api('/production/sales', { method: 'POST', body: {
        ...saleForm, stock_id: Number(saleForm.stock_id),
        customer_id: Number(saleForm.customer_id),
        quantity: Number(saleForm.quantity), unit_price_kes: Number(saleForm.unit_price_kes),
        buyer_phone: saleForm.buyer_phone || undefined,
      } });
      if (saleForm.payment_method === 'cash' && result.payment_status === 'paid') setReceiptSale(result);
      setSaleForm({ ...saleForm, stock_id: '', quantity: '', unit_price_kes: '', payment_method: 'cash' });
      return result;
    } catch (error) {
      if (saleForm.payment_method === 'mpesa') {
        mpesaRequests.reload(); inventory.reload();
      }
      throw error;
    }
  });
  const retryMpesaPrompt = async (request) => {
    const confirmUncertain = request.prompt_status === 'uncertain';
    if (confirmUncertain && !window.confirm('The previous request may already have reached the buyer. Check with them before retrying. Send another prompt?')) return;
    setPromptBusy(request.intent_id); setMsg({});
    try {
      const result = await api(`/production/mpesa-requests/${request.intent_id}/prompt`, {
        method: 'POST', body: confirmUncertain ? { confirm_uncertain: true } : {},
      });
      sales.reload(); mpesaRequests.reload(); inventory.reload();
      setMsg({ ok: result.message });
    } catch (err) {
      setMsg({ error: err.message });
      sales.reload(); mpesaRequests.reload(); inventory.reload();
    } finally { setPromptBusy(null); }
  };
  const addCustomer = submit(async () => {
    const result = await api('/production/customers', { method: 'POST', body: {
      ...customerForm, phone: customerForm.phone || undefined, address: customerForm.address || undefined,
    } });
    setCustomerForm({ full_name: '', phone: '', address: '' });
    setSaleForm({ ...saleForm, customer_id: String(result.customer_id), buyer_phone: customerForm.phone });
    setTab('sale');
    return { message: 'Customer added. Choose produce and record the sale.' };
  });
  const selectCustomer = (customer) => {
    setSaleForm({ ...saleForm, customer_id: String(customer.customer_id), buyer_phone: customer.phone || '' });
    setTab('sale');
  };

  return (
    <div>
      <div className="head"><div><h1>Farm production</h1><div className="muted">Milk production, crop harvests, cultivated crops and produce sales</div></div></div>
      <Msg error={msg.error || cows.error || crops.error || milk.error || harvests.error || sales.error || mpesaRequests.error || inventory.error || customers.error || zones.error} ok={msg.ok} />

      <div className="grid g2">
        <form className="card" onSubmit={recordMilk}>
          <h2>Record milk production</h2>
          <label>Female cow<select required value={milkForm.animal_id} onChange={setForm(setMilkForm)('animal_id')}>
            <option value="">Select a cow</option>{(cows.data ?? []).map((a) => <option key={a.animal_id} value={a.animal_id}>{a.tag_id}{a.breed ? ` - ${a.breed}` : ''}</option>)}
          </select></label>
          <div className="row"><label>Milk (litres)<input required type="number" min="0.01" max="1000" step="0.01" value={milkForm.litres} onChange={setForm(setMilkForm)('litres')} /></label>
            <label>Notes<input value={milkForm.notes} onChange={setForm(setMilkForm)('notes')} maxLength="500" /></label></div>
          <button disabled={busy || !(cows.data ?? []).length}>Record milk</button>
          {!cows.loading && !(cows.data ?? []).length && <p className="muted">No active female cows are registered.</p>}
        </form>

        <form className="card" onSubmit={recordHarvest}>
          <h2>Record crop harvest</h2>
          <label>Crop<select required value={harvestForm.crop_id} onChange={setForm(setHarvestForm)('crop_id')}>
            <option value="">Select a crop</option>{activeCrops.map((c) => <option key={c.crop_id} value={c.crop_id}>{c.crop_name}{c.variety ? ` - ${c.variety}` : ''}</option>)}
          </select></label>
          <div className="row"><label>Quantity<input required type="number" min="0.01" step="0.01" value={harvestForm.quantity} onChange={setForm(setHarvestForm)('quantity')} /></label>
            <label>Unit<input required value={harvestForm.unit} maxLength="20" onChange={setForm(setHarvestForm)('unit')} /></label></div>
          <label>Notes<input value={harvestForm.notes} maxLength="500" onChange={setForm(setHarvestForm)('notes')} /></label>
          <button disabled={busy || !activeCrops.length}>Record harvest</button>
          {!crops.loading && !activeCrops.length && <p className="muted">The farm administrator must add a cultivated crop before harvests can be recorded.</p>}
        </form>
      </div>

      {admin && <>
        <form className="card" onSubmit={addCrop}>
          <h2>Add cultivated crop</h2>
          <div className="row"><label>Crop name<input required value={cropForm.crop_name} maxLength="80" onChange={setForm(setCropForm)('crop_name')} /></label>
            <label>Variety<input value={cropForm.variety} maxLength="80" onChange={setForm(setCropForm)('variety')} /></label>
            <label>Field<select required value={cropForm.zone_id} onChange={setForm(setCropForm)('zone_id')}><option value="">Select a field</option>{fieldZones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}</select></label></div>
          <div className="row"><label>Planting date<input required type="date" value={cropForm.planted_on} onChange={setForm(setCropForm)('planted_on')} /></label>
            <label>Area (hectares)<input type="number" min="0.01" step="0.01" value={cropForm.area_ha} onChange={setForm(setCropForm)('area_ha')} /></label></div>
          <button disabled={busy}>Add crop</button>
        </form>

        <div className="tabs">
          <button type="button" className={tab === 'sale' ? 'on' : ''} onClick={() => setTab('sale')}>Record sale</button>
          <button type="button" className={tab === 'customers' ? 'on' : ''} onClick={() => setTab('customers')}>Existing customers ({(customers.data ?? []).length})</button>
        </div>
        {tab === 'sale' && <form className="card" onSubmit={recordSale}>
          <h2>Record produce sale</h2>
          <label>Customer<select required value={saleForm.customer_id} onChange={(e) => {
            const customer = (customers.data ?? []).find((item) => item.customer_id === Number(e.target.value));
            setSaleForm({ ...saleForm, customer_id: e.target.value, buyer_phone: customer?.phone || '' });
          }}>
            <option value="">Select a customer</option>{(customers.data ?? []).map((customer) => <option key={customer.customer_id} value={customer.customer_id}>{customer.full_name}{customer.phone ? ` - ${customer.phone}` : ''}</option>)}
          </select></label>
          <label>Produce and available quantity<select required value={saleForm.stock_id} onChange={setForm(setSaleForm)('stock_id')}>
            <option value="">Select available produce</option>{availableInventory.map((item) => <option key={item.stock_id} value={item.stock_id}>
              {item.produce_type === 'milk' ? 'Milk' : item.crop_name} - {item.available_quantity} {item.unit} available
            </option>)}
          </select></label>
          <div className="row"><label>Quantity ({selectedStock?.unit ?? '-'})<input required type="number" min="0.01" step="0.01" max={selectedStock?.available_quantity} value={saleForm.quantity} onChange={setForm(setSaleForm)('quantity')} /></label>
            <label>Unit price (KES)<input required type="number" min="0" step="0.01" value={saleForm.unit_price_kes} onChange={setForm(setSaleForm)('unit_price_kes')} /></label>
            <label>Mode of payment<select required value={saleForm.payment_method} onChange={setForm(setSaleForm)('payment_method')}><option value="mpesa">M-Pesa</option><option value="cash">Cash</option></select></label></div>
          {selectedStock && <p className="muted">Remaining stock: {selectedStock.available_quantity} {selectedStock.unit}</p>}
          {selectedCustomer && <div className="row"><label>Buyer phone{saleForm.payment_method === 'mpesa' ? ' (required for M-Pesa)' : ''}<input type="tel" required={saleForm.payment_method === 'mpesa'} value={saleForm.buyer_phone} maxLength="30" onChange={setForm(setSaleForm)('buyer_phone')} /></label>
            {saleForm.payment_method === 'mpesa' && <p className="muted">Send the prompt now. The sale is recorded only after the buyer approves payment.</p>}</div>}
          {!customers.loading && !(customers.data ?? []).length && <p className="muted">Add a customer in the Existing customers tab before recording a sale.</p>}
          <button disabled={busy || !selectedStock || !(customers.data ?? []).length}>{busy ? 'Processing...' : saleForm.payment_method === 'mpesa' ? 'Send M-Pesa prompt' : 'Record cash sale'}</button>
        </form>}
        {tab === 'customers' && <div className="grid g2">
          <form className="card" onSubmit={addCustomer}>
            <h2>Add customer</h2>
            <label>Full name<input required value={customerForm.full_name} maxLength="120" onChange={setForm(setCustomerForm)('full_name')} /></label>
            <label>Phone<input type="tel" value={customerForm.phone} maxLength="30" onChange={setForm(setCustomerForm)('phone')} /></label>
            <label>Address<input value={customerForm.address} maxLength="200" onChange={setForm(setCustomerForm)('address')} /></label>
            <button disabled={busy}>Save customer</button>
          </form>
          <div className="card scroll"><h2>Existing customers</h2><table><thead><tr><th>Customer</th><th>Phone</th><th>Purchases</th><th>Last purchase</th><th /></tr></thead>
            <tbody>{(customers.data ?? []).map((customer) => <tr key={customer.customer_id}>
              <td><strong>{customer.full_name}</strong>{customer.address && <div className="muted">{customer.address}</div>}</td>
              <td>{customer.phone || '-'}</td><td>{customer.purchases}</td><td>{customer.last_purchase_at ? fmt(customer.last_purchase_at) : '-'}</td>
              <td><button type="button" className="sm" onClick={() => selectCustomer(customer)}>Record sale</button></td>
            </tr>)}</tbody></table>
          </div>
        </div>}
      </>}

      <div className="card scroll"><h2>Milk production records</h2><table><thead><tr><th>Date</th><th>Cow tag</th><th>Litres</th><th>Recorded by</th><th>Notes</th>{admin && <th />}</tr></thead>
        <tbody>{(milk.data ?? []).map((m) => <tr key={m.milk_id}><td>{fmt(m.recorded_at)}</td><td>{m.tag_id}</td><td>{m.litres}</td><td>{m.recorded_by}</td><td>{m.notes || '-'}</td>{admin && <td><button type="button" className="sm" onClick={() => setEditingMilk(m)}>Edit</button></td>}</tr>)}</tbody></table>
      </div>
      <div className="card scroll"><h2>Crop harvest records</h2><table><thead><tr><th>Date</th><th>Crop</th><th>Quantity</th><th>Recorded by</th><th>Notes</th>{admin && <th />}</tr></thead>
        <tbody>{(harvests.data ?? []).map((h) => <tr key={h.harvest_id}><td>{fmt(h.harvested_at)}</td><td>{h.crop_name}{h.variety ? ` - ${h.variety}` : ''}</td><td>{h.quantity} {h.unit}</td><td>{h.recorded_by}</td><td>{h.notes || '-'}</td>{admin && <td><button type="button" className="sm" onClick={() => setEditingHarvest(h)}>Edit</button></td>}</tr>)}</tbody></table>
      </div>
      {admin && <>
        <div className="card scroll"><h2>Cultivated crops</h2><table><thead><tr><th>Crop</th><th>Field</th><th>Planted</th><th>Area (ha)</th><th>Status</th></tr></thead>
          <tbody>{(crops.data ?? []).map((c) => <tr key={c.crop_id}><td>{c.crop_name}{c.variety ? ` - ${c.variety}` : ''}</td><td>{c.zone_name || '-'}</td><td>{String(c.planted_on).slice(0, 10)}</td><td>{c.area_ha ?? '-'}</td><td>{c.status}</td></tr>)}</tbody></table>
        </div>
        <div className="card scroll"><h2>M-Pesa payment requests</h2><p className="muted">Sales are recorded after successful payment confirmation.</p><table><thead><tr><th>Requested</th><th>Produce</th><th>Quantity</th><th>Amount (KES)</th><th>Buyer</th><th>Payment status</th><th>Prompt status</th><th /></tr></thead>
          <tbody>{(mpesaRequests.data ?? []).map((request) => <tr key={request.intent_id}><td>{fmt(request.created_at)}</td><td>{request.produce_type === 'milk' ? 'Milk' : request.crop_name}</td><td>{request.quantity} {request.unit}</td><td>{request.payment_amount_kes}</td><td>{request.buyer_name}<div className="muted">{request.buyer_phone}</div></td><td title={request.result_desc || undefined}>{request.payment_status === 'review' ? 'Review required' : request.payment_status}</td><td title={request.result_desc || undefined}>{request.prompt_status}</td>
            <td>{request.payment_status === 'pending' && ['not_sent', 'uncertain'].includes(request.prompt_status) && <button type="button" className="sm" disabled={promptBusy === request.intent_id} onClick={() => retryMpesaPrompt(request)}>{promptBusy === request.intent_id ? 'Sending...' : request.prompt_status === 'uncertain' ? 'Retry prompt' : 'Send prompt'}</button>}</td></tr>)}</tbody></table>
        </div>
        <div className="card scroll"><h2>Produce sales</h2><table><thead><tr><th>Date</th><th>Produce</th><th>Quantity</th><th>Unit price (KES)</th><th>Total (KES)</th><th>Payment</th><th>Status</th><th>Buyer</th><th>Contact</th><th>Recorded by</th><th /></tr></thead>
          <tbody>{(sales.data ?? []).map((s) => <tr key={s.sale_id}><td>{fmt(s.sold_at)}</td><td>{s.produce_type === 'milk' ? 'Milk' : s.crop_name}</td><td>{s.quantity} {s.unit}</td><td>{s.unit_price_kes}</td><td>{Number(s.payment_amount_kes ?? Number(s.quantity) * Number(s.unit_price_kes)).toFixed(2)}</td><td>{s.payment_method === 'mpesa' ? 'M-Pesa' : 'Cash'}</td><td title={s.mpesa_result_desc || undefined}>{s.payment_status === 'paid' ? (s.mpesa_receipt_number || 'Paid') : s.payment_status === 'review' ? 'Review required' : s.payment_status}</td><td>{s.buyer_name}{s.buyer_address ? <div className="muted">{s.buyer_address}</div> : null}</td><td>{s.buyer_phone || '-'}</td><td>{s.sold_by}</td><td>{s.payment_status === 'paid' && <button type="button" className="sm ghost" onClick={() => setReceiptSale(s)}>Receipt</button>}</td></tr>)}</tbody></table>
        </div>
      </>}
      {editingMilk && <EditMilk record={editingMilk} onClose={() => setEditingMilk(null)} onSaved={() => {
        setEditingMilk(null); milk.reload(); inventory.reload();
      }} />}
      {editingHarvest && <EditHarvest record={editingHarvest} crops={crops.data ?? []} onClose={() => setEditingHarvest(null)} onSaved={() => {
        setEditingHarvest(null); harvests.reload(); inventory.reload();
      }} />}
      {receiptSale && <Receipt sale={receiptSale} onClose={() => setReceiptSale(null)} />}
    </div>
  );
}

function Receipt({ sale, onClose }) {
  const amount = Number(sale.payment_amount_kes ?? Number(sale.quantity) * Number(sale.unit_price_kes)).toFixed(2);
  const [downloadError, setDownloadError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const downloadReceipt = async () => {
    setDownloading(true);
    setDownloadError('');
    try {
      await download(`/production/sales/${sale.sale_id}/receipt`, `SAFM_receipt_${sale.sale_id}.pdf`);
    } catch (error) {
      setDownloadError(error.message);
    } finally {
      setDownloading(false);
    }
  };
  return (
    <Modal title={`Receipt #${sale.sale_id}`} onClose={onClose}>
      <Msg error={downloadError} />
      <div className="receipt-print">
        <h2>SAFM Farm Management</h2>
        <p className="muted">Purchase receipt</p>
        <dl>
          <div><dt>Receipt</dt><dd>#{sale.sale_id}</dd></div>
          <div><dt>Date</dt><dd>{fmt(sale.sold_at)}</dd></div>
          <div><dt>Customer</dt><dd>{sale.buyer_name}</dd></div>
          <div><dt>Contact</dt><dd>{sale.buyer_phone || '-'}</dd></div>
          <div><dt>Address</dt><dd>{sale.buyer_address || '-'}</dd></div>
        </dl>
        <div className="receipt-item">
          <strong>{sale.produce_type === 'milk' ? 'Milk' : sale.crop_name}</strong>
          <span>{sale.quantity} {sale.unit} x KES {Number(sale.unit_price_kes).toFixed(2)}</span>
        </div>
        <dl>
          <div><dt>Payment method</dt><dd>{sale.payment_method === 'mpesa' ? 'M-Pesa' : 'Cash'}</dd></div>
          <div><dt>Payment status</dt><dd>{sale.payment_status}</dd></div>
          {sale.mpesa_receipt_number && <div><dt>M-Pesa reference</dt><dd>{sale.mpesa_receipt_number}</dd></div>}
          <div className="receipt-total"><dt>Total paid</dt><dd>KES {amount}</dd></div>
          <div><dt>Recorded by</dt><dd>{sale.sold_by}</dd></div>
        </dl>
      </div>
      <div className="row no-print">
        <button type="button" disabled={downloading} onClick={downloadReceipt}>{downloading ? 'Downloading...' : 'Download PDF'}</button>
        <button type="button" onClick={() => window.print()}>Print receipt</button>
        <button type="button" className="ghost" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}

function EditMilk({ record, onClose, onSaved }) {
  const [form, setForm] = useState({ litres: String(record.litres), notes: record.notes ?? '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api(`/production/milk/${record.milk_id}`, { method: 'PUT', body: { litres: Number(form.litres), notes: form.notes } });
      onSaved();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <Modal title={`Edit milk record: ${record.tag_id}`} onClose={onClose}><Msg error={error} />
    <form onSubmit={save}>
      <label>Milk (litres)<input required type="number" min="0.01" max="1000" step="0.01" value={form.litres} onChange={(e) => setForm({ ...form, litres: e.target.value })} /></label>
      <label>Notes<input maxLength="500" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
      <div className="row"><button disabled={busy}>{busy ? 'Saving...' : 'Save changes'}</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
    </form>
  </Modal>;
}

function EditHarvest({ record, crops, onClose, onSaved }) {
  const [form, setForm] = useState({ crop_id: String(record.crop_id), quantity: String(record.quantity), unit: record.unit, notes: record.notes ?? '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api(`/production/harvests/${record.harvest_id}`, { method: 'PUT', body: {
        crop_id: Number(form.crop_id), quantity: Number(form.quantity), unit: form.unit, notes: form.notes,
      } });
      onSaved();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <Modal title="Edit crop harvest" onClose={onClose}><Msg error={error} />
    <form onSubmit={save}>
      <label>Crop<select required value={form.crop_id} onChange={(e) => setForm({ ...form, crop_id: e.target.value })}>
        {crops.map((crop) => <option key={crop.crop_id} value={crop.crop_id}>{crop.crop_name}{crop.variety ? ` - ${crop.variety}` : ''}</option>)}
      </select></label>
      <div className="row"><label>Quantity<input required type="number" min="0.01" step="0.01" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label>
        <label>Unit<input required maxLength="20" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></label></div>
      <label>Notes<input maxLength="500" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
      <div className="row"><button disabled={busy}>{busy ? 'Saving...' : 'Save changes'}</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
    </form>
  </Modal>;
}
