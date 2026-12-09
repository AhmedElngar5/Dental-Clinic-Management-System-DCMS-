import { useEffect, useState } from 'react';
import { CreditCard, Plus, Printer, RotateCcw, Search, Send } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  INVOICE_STATUS,
  PAYMENT_METHODS,
  type Invoice,
  type PagedResult,
  type PatientSummary,
  type Payment,
  type TreatmentPlan
} from '../types/api';

interface PrintableInvoice {
  clinicName: string;
  clinicPhone: string;
  clinicAddress: string;
  taxRegistrationNumber: string | null;
  currencyCode: string;
  invoice: Invoice;
  patientPhone: string;
  patientAddress: string | null;
}

export function BillingPage() {
  const { hasRole } = useAuth();
  const canManageBilling = hasRole('Admin', 'Accountant');

  const [view, setView] = useState<'invoices' | 'payments'>('invoices');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoiceTotalPages, setInvoiceTotalPages] = useState(1);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentTotalPages, setPaymentTotalPages] = useState(1);
  const [currency, setCurrency] = useState('EGP');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('');
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [selectedPatientPlans, setSelectedPatientPlans] = useState<TreatmentPlan[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [voidingInvoice, setVoidingInvoice] = useState<Invoice | null>(null);
  const [reversingPayment, setReversingPayment] = useState<Payment | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [printable, setPrintable] = useState<PrintableInvoice | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newInv, setNewInv] = useState({
    patientId: '',
    selectedItemIds: [] as number[],
    customDesc: '',
    customPrice: '',
    discountAmount: '0',
    issueImmediately: true
  });

  const [payForm, setPayForm] = useState({
    amount: '',
    paymentMethod: 1,
    referenceNumber: '',
    notes: ''
  });

  const load = (searchTerm = invoiceSearch, statusTerm = invoiceStatusFilter, invPage = invoicePage, payPage = paymentPage) => {
    const q = new URLSearchParams({ pageNumber: String(invPage), pageSize: '20' });
    if (searchTerm.trim()) q.set('search', searchTerm.trim());
    if (statusTerm) q.set('status', statusTerm);
    apiFetch<PagedResult<Invoice>>(`/api/invoices?${q.toString()}`)
      .then((res) => {
        setInvoices(res.items);
        setInvoiceTotalPages(Math.max(1, res.totalPages));
      })
      .catch((e) => setError(e.message));
    if (canManageBilling) {
      apiFetch<PagedResult<Payment>>(`/api/payments?pageNumber=${payPage}&pageSize=20`)
        .then((res) => {
          setPayments(res.items);
          setPaymentTotalPages(Math.max(1, res.totalPages));
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    apiFetch<PagedResult<PatientSummary>>('/api/patients?pageSize=100').then((r) => setPatients(r.items)).catch(() => {});
    apiFetch<{ currencyCode?: string }>('/api/clinic/settings')
      .then((s) => s.currencyCode && setCurrency(s.currencyCode))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load(invoiceSearch, invoiceStatusFilter, invoicePage, paymentPage);
  }, [invoiceSearch, invoiceStatusFilter, invoicePage, paymentPage]);

  const handlePatientSelect = (pid: string) => {
    setNewInv({ ...newInv, patientId: pid, selectedItemIds: [] });
    if (!pid) {
      setSelectedPatientPlans([]);
      return;
    }
    apiFetch<PagedResult<TreatmentPlan>>(`/api/treatment-plans?patientId=${pid}&pageSize=20`)
      .then((r) => setSelectedPatientPlans(r.items))
      .catch(() => {});
  };

  const toggleItem = (itemId: number) => {
    setNewInv((prev) => ({
      ...prev,
      selectedItemIds: prev.selectedItemIds.includes(itemId)
        ? prev.selectedItemIds.filter((i) => i !== itemId)
        : [...prev.selectedItemIds, itemId]
    }));
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(newInv.patientId),
          treatmentPlanId: null,
          treatmentItemIds: newInv.selectedItemIds.length > 0 ? newInv.selectedItemIds : null,
          customLines: newInv.customDesc.trim()
            ? [{ procedureId: null, description: newInv.customDesc, quantity: 1, unitPrice: Number(newInv.customPrice || 0) }]
            : null,
          discountAmount: Number(newInv.discountAmount || 0),
          applyClinicTax: true,
          issueImmediately: newInv.issueImmediately,
          dueDate: null,
          notes: null
        })
      });
      setShowCreate(false);
      setNewInv({ patientId: '', selectedItemIds: [], customDesc: '', customPrice: '', discountAmount: '0', issueImmediately: true });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed creating invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleIssueDraft = async (invId: number) => {
    setError(null);
    try {
      await apiFetch(`/api/invoices/${invId}/issue`, { method: 'POST' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Issue failed.');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: payingInvoice.id,
          amount: Number(payForm.amount),
          paymentMethod: payForm.paymentMethod,
          referenceNumber: payForm.referenceNumber || null,
          notes: payForm.notes || null,
          invoiceRowVersion: payingInvoice.rowVersion
        })
      });
      setPayingInvoice(null);
      setPayForm({ amount: '', paymentMethod: 1, referenceNumber: '', notes: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReversePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingPayment || !reasonInput.trim() || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/payments/${reversingPayment.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: reasonInput.trim() })
      });
      setReversingPayment(null);
      setReasonInput('');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reversal failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPrintable = async (invId: number) => {
    setError(null);
    try {
      const data = await apiFetch<PrintableInvoice>(`/api/invoices/${invId}/printable`);
      setPrintable(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading printable invoice.');
    }
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidingInvoice || !reasonInput.trim() || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/invoices/${voidingInvoice.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason: reasonInput.trim() })
      });
      setVoidingInvoice(null);
      setReasonInput('');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Void failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const unbilledItems = selectedPatientPlans.flatMap((tp) =>
    tp.items.filter((i) => !i.isInvoiced && i.status !== 4)
  );

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Billing, Invoices & Payments</h1>
          <p className="text-sm text-slate-500">Server-verified decimal totals, partial/full payments, reversals, and printable clinic invoices.</p>
        </div>
        <div className="flex items-center gap-2">
          {canManageBilling && (
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              <button onClick={() => setView('invoices')} className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${view === 'invoices' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>Invoices</button>
              <button onClick={() => setView('payments')} className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${view === 'payments' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>Payments Ledger</button>
            </div>
          )}
          {canManageBilling && (
            <button
              type="button"
              onClick={() => setShowCreate(!showCreate)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> New Invoice
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="no-print p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>
      )}

      {showCreate && canManageBilling && (
        <form onSubmit={handleCreateInvoice} className="no-print bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <h2 className="text-sm font-bold text-slate-800">Generate Itemized Invoice</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              required
              value={newInv.patientId}
              onChange={(e) => handlePatientSelect(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">Select Patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>{p.patientCode} — {p.fullName}</option>
              ))}
            </select>

            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Discount Amount (EGP)"
              value={newInv.discountAmount}
              onChange={(e) => setNewInv({ ...newInv, discountAmount: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          {unbilledItems.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-700">Unbilled Treatment Plan Procedures:</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {unbilledItems.map((ti) => (
                  <label key={ti.id} className="flex items-center justify-between p-2 rounded-lg border border-slate-200 text-xs cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={newInv.selectedItemIds.includes(ti.id)}
                        onChange={() => toggleItem(ti.id)}
                      />
                      <span>{ti.procedureNameSnapshot} {ti.toothNumber ? `(#${ti.toothNumber})` : ''}</span>
                    </span>
                    <span className="font-bold">{ti.netPrice} EGP</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              placeholder="Or Custom Line Item (e.g. Consultation Fee)"
              value={newInv.customDesc}
              onChange={(e) => setNewInv({ ...newInv, customDesc: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Custom Unit Price (EGP)"
              value={newInv.customPrice}
              onChange={(e) => setNewInv({ ...newInv, customPrice: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={newInv.issueImmediately}
                onChange={(e) => setNewInv({ ...newInv, issueImmediately: e.target.checked })}
              />
              Issue immediately (ready for payment)
            </label>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-teal-600 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
              {submitting ? 'Saving...' : 'Save Invoice'}
            </button>
          </div>
        </form>
      )}

      {payingInvoice && (
        <form onSubmit={handleRecordPayment} className="no-print bg-amber-50 p-5 rounded-xl border border-amber-300 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Record Payment for {payingInvoice.invoiceNumber} — Balance Due: {payingInvoice.balanceDue.toLocaleString()} EGP
            </h2>
            <button type="button" onClick={() => setPayingInvoice(null)} className="text-xs text-slate-600 underline cursor-pointer">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="number"
              required
              min="0.01"
              max={payingInvoice.balanceDue}
              step="0.01"
              placeholder="Amount"
              value={payForm.amount}
              onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            />
            <select
              value={payForm.paymentMethod}
              onChange={(e) => setPayForm({ ...payForm, paymentMethod: Number(e.target.value) })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input
              placeholder="Receipt / Transaction Ref"
              value={payForm.referenceNumber}
              onChange={(e) => setPayForm({ ...payForm, referenceNumber: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            />
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
              {submitting ? 'Processing...' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      )}

      {/* Printable Invoice Preview (backed by GET /api/invoices/{id}/printable) */}
      {printable && (
        <div className="bg-white p-8 rounded-xl border-2 border-slate-300 space-y-5">
          <div className="flex justify-between items-start border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{printable.clinicName}</h2>
              <p className="text-xs text-slate-500">{printable.clinicAddress} · {printable.clinicPhone}</p>
              {printable.taxRegistrationNumber && (
                <p className="text-xs text-slate-400">Tax ID: {printable.taxRegistrationNumber}</p>
              )}
            </div>
            <div className="text-right">
              <div className="font-mono font-bold text-lg">{printable.invoice.invoiceNumber}</div>
              <div className="text-xs text-slate-600">{printable.invoice.patientName} ({printable.invoice.patientCode})</div>
              <div className="text-xs text-slate-500">{printable.patientPhone}</div>
            </div>
          </div>

          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 text-left">Description</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Unit Price</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {printable.invoice.items.map((it) => (
                <tr key={it.id}>
                  <td className="py-2">{it.description}</td>
                  <td className="py-2 text-right">{it.quantity}</td>
                  <td className="py-2 text-right">{it.unitPrice.toLocaleString()}</td>
                  <td className="py-2 text-right font-semibold">{it.lineTotal.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-end">
            <div className="w-64 space-y-1 text-sm">
              <div className="flex justify-between"><span>Subtotal:</span><span>{printable.invoice.subTotal.toLocaleString()} {printable.currencyCode}</span></div>
              <div className="flex justify-between"><span>Discount:</span><span>-{printable.invoice.discountAmount.toLocaleString()} {printable.currencyCode}</span></div>
              <div className="flex justify-between"><span>Tax:</span><span>{printable.invoice.taxAmount.toLocaleString()} {printable.currencyCode}</span></div>
              <div className="flex justify-between font-bold text-base border-t pt-1"><span>Total:</span><span>{printable.invoice.totalAmount.toLocaleString()} {printable.currencyCode}</span></div>
              <div className="flex justify-between text-emerald-700"><span>Paid:</span><span>{printable.invoice.paidAmount.toLocaleString()} {printable.currencyCode}</span></div>
              <div className="flex justify-between font-bold text-amber-700"><span>Balance Due:</span><span>{printable.invoice.balanceDue.toLocaleString()} {printable.currencyCode}</span></div>
            </div>
          </div>

          <div className="no-print flex gap-2 justify-end">
            <button onClick={() => window.print()} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer">
              Print Invoice
            </button>
            <button onClick={() => setPrintable(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">
              Close Preview
            </button>
          </div>
        </div>
      )}

      {view === 'invoices' ? (
        <div className="no-print space-y-3">
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={invoiceSearch}
                onChange={(e) => {
                  setInvoiceSearch(e.target.value);
                  setInvoicePage(1);
                }}
                placeholder="Search by invoice #, patient name, or code..."
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <select
              value={invoiceStatusFilter}
              onChange={(e) => {
                setInvoiceStatusFilter(e.target.value);
                setInvoicePage(1);
              }}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
            >
              <option value="">All Statuses</option>
              {Object.entries(INVOICE_STATUS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Paid</th>
                <th className="px-4 py-3">Balance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No invoices recorded yet.</td></tr>
              ) : invoices.map((inv) => {
                const st = INVOICE_STATUS[inv.status];
                return (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3">{inv.patientName} <span className="text-xs text-slate-400">({inv.patientCode})</span></td>
                    <td className="px-4 py-3 font-semibold">{inv.totalAmount.toLocaleString()} {currency}</td>
                    <td className="px-4 py-3 text-emerald-700">{inv.paidAmount.toLocaleString()} {currency}</td>
                    <td className="px-4 py-3 font-bold text-amber-700">{inv.balanceDue.toLocaleString()} {currency}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${st?.color}`}>{st?.label}</span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      {canManageBilling && inv.status === 1 && (
                        <button type="button" onClick={() => handleIssueDraft(inv.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 text-white text-xs font-semibold cursor-pointer">
                          <Send className="w-3 h-3" /> Issue
                        </button>
                      )}
                      {canManageBilling && (inv.status === 2 || inv.status === 3) && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayingInvoice(inv);
                            setPayForm({ ...payForm, amount: String(inv.balanceDue) });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CreditCard className="w-3 h-3" /> Pay
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenPrintable(inv.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        <Printer className="w-3 h-3" /> Print
                      </button>
                      {canManageBilling && inv.paidAmount === 0 && inv.status !== 5 && (
                        <button
                          type="button"
                          onClick={() => {
                            setReasonInput('');
                            setVoidingInvoice(inv);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> Void
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {invoiceTotalPages > 1 && (
            <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs">
              <button type="button" disabled={invoicePage <= 1} onClick={() => setInvoicePage((p) => p - 1)} className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer">Previous</button>
              <span>Page {invoicePage} of {invoiceTotalPages}</span>
              <button type="button" disabled={invoicePage >= invoiceTotalPages} onClick={() => setInvoicePage((p) => p + 1)} className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer">Next</button>
            </div>
          )}
          </div>
        </div>
      ) : (
        <div className="no-print bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Payment #</th>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Date (UTC)</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No payments recorded yet.</td></tr>
              ) : payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono text-xs font-bold">{p.paymentNumber}</td>
                  <td className="px-4 py-3 font-mono text-xs">{p.invoiceNumber}</td>
                  <td className="px-4 py-3">{PAYMENT_METHODS[p.paymentMethod] ?? p.paymentMethod}</td>
                  <td className={`px-4 py-3 font-bold ${p.isReversal ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {p.amount.toLocaleString()} {currency}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{p.referenceNumber ?? '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(p.paidAtUtc).toLocaleString()}</td>
                  <td className="px-4 py-3 text-right">
                    {!p.isReversal && !payments.some((r) => r.reversedPaymentId === p.id) && (
                      <button
                        type="button"
                        onClick={() => {
                          setReasonInput('');
                          setReversingPayment(p);
                        }}
                        className="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                      >
                        Reverse
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {paymentTotalPages > 1 && (
            <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs">
              <button type="button" disabled={paymentPage <= 1} onClick={() => setPaymentPage((p) => p - 1)} className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer">Previous</button>
              <span>Page {paymentPage} of {paymentTotalPages}</span>
              <button type="button" disabled={paymentPage >= paymentTotalPages} onClick={() => setPaymentPage((p) => p + 1)} className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer">Next</button>
            </div>
          )}
        </div>
      )}

      {voidingInvoice && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setVoidingInvoice(null)}>
          <form onSubmit={handleConfirmVoid} onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl border border-slate-200 p-6 w-full max-w-sm space-y-3 shadow-xl">
            <h2 className="text-base font-bold text-slate-900">Void Invoice {voidingInvoice.invoiceNumber}</h2>
            <p className="text-xs text-slate-500">Voiding releases linked treatment items for future billing and is permanently recorded in the audit log.</p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Void Reason</label>
              <input
                required
                maxLength={300}
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="e.g., Billed with incorrect discount"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setVoidingInvoice(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-rose-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
                {submitting ? 'Voiding...' : 'Confirm Void'}
              </button>
            </div>
          </form>
        </div>
      )}

      {reversingPayment && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setReversingPayment(null)}>
          <form onSubmit={handleConfirmReversePayment} onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl border border-slate-200 p-6 w-full max-w-sm space-y-3 shadow-xl">
            <h2 className="text-base font-bold text-slate-900">Reverse Payment {reversingPayment.paymentNumber}</h2>
            <p className="text-xs text-slate-500">
              Creates a compensating negative entry for <strong>{reversingPayment.amount.toLocaleString()} {currency}</strong> and restores invoice balance.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reversal Reason</label>
              <input
                required
                maxLength={250}
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="e.g., Duplicate card charge"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReversingPayment(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-rose-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
                {submitting ? 'Reversing...' : 'Confirm Reversal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
