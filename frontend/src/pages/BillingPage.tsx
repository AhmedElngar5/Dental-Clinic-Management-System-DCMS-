import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard,
  FileText,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Send
} from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  Alert,
  AsyncPatientCombobox,
  Badge,
  Button,
  Card,
  Checkbox,
  CodePill,
  ConfirmDialog,
  ConfirmReasonModal,
  DataTableContainer,
  FormField,
  Input,
  InvoiceStatusBadge,
  Modal,
  PageHeader,
  PaginationBar,
  SearchInput,
  Select,
  TabBar,
  Table,
  TableBody,
  TableCell,
  TableEmptyRow,
  TableHead,
  TableHeaderCell,
  TableLoadingRow,
  TableRow,
  ToothBadge
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage, type TranslationKey } from '../i18n';
import type {
  Invoice,
  PagedResult,
  Payment,
  TreatmentPlan
} from '../types/api';
import { useDebouncedValue } from '../utils/clinical';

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

const INVOICE_STATUS_KEYS: Array<{ value: string; key: TranslationKey }> = [
  { value: '1', key: 'status.invoice.1' },
  { value: '2', key: 'status.invoice.2' },
  { value: '3', key: 'status.invoice.3' },
  { value: '4', key: 'status.invoice.4' },
  { value: '5', key: 'status.invoice.5' }
];

const PAYMENT_METHOD_KEYS: Record<number, TranslationKey> = {
  1: 'status.paymentMethod.1',
  2: 'status.paymentMethod.2',
  3: 'status.paymentMethod.3',
  4: 'status.paymentMethod.4',
  5: 'status.paymentMethod.5',
  6: 'status.paymentMethod.6'
};

export function BillingPage() {
  const { hasRole } = useAuth();
  const { t, formatCurrency, formatDateTime, formatNumber } = useLanguage();
  const canManageBilling = hasRole('Admin', 'Accountant');

  const [view, setView] = useState<'invoices' | 'payments'>('invoices');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoiceTotalPages, setInvoiceTotalPages] = useState(1);
  const [invoiceTotalCount, setInvoiceTotalCount] = useState(0);

  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentTotalPages, setPaymentTotalPages] = useState(1);
  const [paymentTotalCount, setPaymentTotalCount] = useState(0);

  const [currency, setCurrency] = useState('EGP');
  const [taxRatePercent, setTaxRatePercent] = useState(0);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const debouncedInvoiceSearch = useDebouncedValue(invoiceSearch, 250);
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('');
  const [selectedPatientPlans, setSelectedPatientPlans] = useState<TreatmentPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [issuingInvoice, setIssuingInvoice] = useState<Invoice | null>(null);
  const [voidingInvoice, setVoidingInvoice] = useState<Invoice | null>(null);
  const [reversingPayment, setReversingPayment] = useState<Payment | null>(null);
  const [printable, setPrintable] = useState<PrintableInvoice | null>(null);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const planAbortRef = useRef<AbortController | null>(null);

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

  const loadInvoices = useCallback(
    (signal?: AbortSignal) => {
      setLoadingInvoices(true);
      const q = new URLSearchParams({ pageNumber: String(invoicePage), pageSize: '20' });
      if (debouncedInvoiceSearch.trim()) q.set('search', debouncedInvoiceSearch.trim());
      if (invoiceStatusFilter) q.set('status', invoiceStatusFilter);
      apiFetch<PagedResult<Invoice>>(`/api/invoices?${q.toString()}`, { signal })
        .then((res) => {
          if (signal?.aborted) return;
          setInvoices(res.items);
          setInvoiceTotalPages(Math.max(1, res.totalPages));
          setInvoiceTotalCount(res.totalCount);
        })
        .catch((e) => {
          if (!signal?.aborted) setError(e instanceof Error ? e.message : t('common.loadFailed'));
        })
        .finally(() => {
          if (!signal?.aborted) setLoadingInvoices(false);
        });
    },
    [debouncedInvoiceSearch, invoiceStatusFilter, invoicePage, t]
  );

  const loadPayments = useCallback(
    (signal?: AbortSignal) => {
      if (!canManageBilling) return;
      setLoadingPayments(true);
      setPaymentsError(null);
      apiFetch<PagedResult<Payment>>(`/api/payments?pageNumber=${paymentPage}&pageSize=20`, {
        signal
      })
        .then((res) => {
          if (signal?.aborted) return;
          setPayments(res.items);
          setPaymentTotalPages(Math.max(1, res.totalPages));
          setPaymentTotalCount(res.totalCount);
        })
        .catch((e) => {
          if (!signal?.aborted) {
            setPaymentsError(e instanceof Error ? e.message : t('common.loadFailed'));
          }
        })
        .finally(() => {
          if (!signal?.aborted) setLoadingPayments(false);
        });
    },
    [paymentPage, canManageBilling, t]
  );

  const reloadAll = useCallback(() => {
    loadInvoices();
    loadPayments();
  }, [loadInvoices, loadPayments]);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<{ currencyCode?: string; defaultTaxRatePercent?: number }>('/api/clinic/settings', {
      signal: controller.signal
    })
      .then((s) => {
        if (controller.signal.aborted) return;
        if (s.currencyCode) setCurrency(s.currencyCode);
        if (typeof s.defaultTaxRatePercent === 'number') setTaxRatePercent(s.defaultTaxRatePercent);
      })
      .catch(() => {});
    return () => {
      controller.abort();
      planAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadInvoices(controller.signal);
    return () => controller.abort();
  }, [loadInvoices]);

  useEffect(() => {
    const controller = new AbortController();
    loadPayments(controller.signal);
    return () => controller.abort();
  }, [loadPayments]);

  const handlePatientSelect = useCallback(
    async (pid: string) => {
      planAbortRef.current?.abort();
      setNewInv((prev) => ({ ...prev, patientId: pid, selectedItemIds: [] }));
      setSelectedPatientPlans([]);
      if (!pid) {
        setLoadingPlans(false);
        return;
      }
      const controller = new AbortController();
      planAbortRef.current = controller;
      setLoadingPlans(true);
      setModalError(null);
      try {
        const allPlans: TreatmentPlan[] = [];
        let pageNum = 1;
        let totalPages = 1;
        do {
          const res = await apiFetch<PagedResult<TreatmentPlan>>(
            `/api/treatment-plans?patientId=${encodeURIComponent(pid)}&pageNumber=${pageNum}&pageSize=50`,
            { signal: controller.signal }
          );
          allPlans.push(...res.items);
          totalPages = Math.max(1, res.totalPages);
          pageNum += 1;
        } while (pageNum <= totalPages && pageNum <= 10 && !controller.signal.aborted);

        if (!controller.signal.aborted) {
          setSelectedPatientPlans(allPlans);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setModalError(err instanceof Error ? err.message : t('common.loadFailed'));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPlans(false);
        }
      }
    },
    [t]
  );

  const toggleItem = (itemId: number) => {
    setNewInv((prev) => ({
      ...prev,
      selectedItemIds: prev.selectedItemIds.includes(itemId)
        ? prev.selectedItemIds.filter((i) => i !== itemId)
        : [...prev.selectedItemIds, itemId]
    }));
  };

  const unbilledItems = useMemo(
    () =>
      selectedPatientPlans.flatMap((tp) =>
        tp.items.filter((i) => !i.isInvoiced && i.status !== 4)
      ),
    [selectedPatientPlans]
  );

  const invoiceEstimate = useMemo(() => {
    const itemsSum = unbilledItems
      .filter((i) => newInv.selectedItemIds.includes(i.id))
      .reduce((sum, i) => sum + i.netPrice, 0);
    const customPriceNum = newInv.customDesc.trim() ? Number(newInv.customPrice) : 0;
    const customSum = Number.isFinite(customPriceNum) && customPriceNum > 0 ? customPriceNum : 0;
    const subTotal = Math.round((itemsSum + customSum) * 100) / 100;
    const rawDiscount = Number(newInv.discountAmount || 0);
    const discount = Number.isFinite(rawDiscount) && rawDiscount > 0 ? rawDiscount : 0;
    const taxable = Math.max(0, subTotal - discount);
    const tax = Math.round(taxable * (taxRatePercent / 100) * 100) / 100;
    const total = Math.round((taxable + tax) * 100) / 100;
    return { subTotal, discount, tax, total };
  }, [unbilledItems, newInv.selectedItemIds, newInv.customDesc, newInv.customPrice, newInv.discountAmount, taxRatePercent]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    if (!newInv.patientId) {
      setModalError(t('billing.selectPatient'));
      return;
    }
    const hasCustom = Boolean(newInv.customDesc.trim());
    if (newInv.selectedItemIds.length === 0 && !hasCustom) {
      setModalError(t('billing.validationNoLine'));
      return;
    }
    if (hasCustom) {
      const parsedPrice = Number(newInv.customPrice);
      if (newInv.customPrice.trim() === '' || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
        setModalError(t('billing.validationCustomPrice'));
        return;
      }
    }
    const discountNum = Number(newInv.discountAmount || 0);
    if (!Number.isFinite(discountNum) || discountNum < 0 || discountNum > invoiceEstimate.subTotal) {
      setModalError(t('billing.validationDiscount'));
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(newInv.patientId),
          treatmentPlanId: null,
          treatmentItemIds: newInv.selectedItemIds.length > 0 ? newInv.selectedItemIds : null,
          customLines: hasCustom
            ? [
                {
                  procedureId: null,
                  description: newInv.customDesc.trim(),
                  quantity: 1,
                  unitPrice: Number(newInv.customPrice)
                }
              ]
            : null,
          discountAmount: discountNum,
          applyClinicTax: true,
          issueImmediately: newInv.issueImmediately,
          dueDate: null,
          notes: null
        })
      });
      setShowCreate(false);
      setNewInv({
        patientId: '',
        selectedItemIds: [],
        customDesc: '',
        customPrice: '',
        discountAmount: '0',
        issueImmediately: true
      });
      setSelectedPatientPlans([]);
      setSuccessMsg(t('billing.createdSuccess'));
      reloadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('billing.createFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmIssueDraft = async () => {
    if (!issuingInvoice || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/invoices/${issuingInvoice.id}/issue`, { method: 'POST' });
      setIssuingInvoice(null);
      setSuccessMsg(t('billing.issuedSuccess'));
      reloadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('billing.issueFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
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
      setSuccessMsg(t('billing.paidSuccess'));
      reloadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('billing.payFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReversePayment = async (reason: string) => {
    if (!reversingPayment || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/payments/${reversingPayment.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
      setReversingPayment(null);
      setSuccessMsg(t('billing.reversedSuccess'));
      reloadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('billing.reverseFailed'));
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
      setError(err instanceof Error ? err.message : t('billing.printLoadFailed'));
    }
  };

  const handleConfirmVoid = async (reason: string) => {
    if (!voidingInvoice || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/invoices/${voidingInvoice.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
      setVoidingInvoice(null);
      setSuccessMsg(t('billing.voidedSuccess'));
      reloadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('billing.voidFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const hasFilters = Boolean(invoiceSearch.trim() || invoiceStatusFilter);

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title={t('billing.title')}
          subtitle={t('billing.subtitle')}
          actions={
            canManageBilling && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={() => {
                  setModalError(null);
                  setShowCreate(true);
                }}
              >
                {t('billing.newInvoiceBtn')}
              </Button>
            )
          }
        />
      </div>

      {error && (
        <Alert className="no-print" variant="danger" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}
      {successMsg && (
        <Alert
          className="no-print"
          variant="success"
          dismissible
          onDismiss={() => setSuccessMsg(null)}
        >
          {successMsg}
        </Alert>
      )}

      {/* Printable Clinic Invoice Modal */}
      <Modal
        open={Boolean(printable)}
        onClose={() => setPrintable(null)}
        printable
        size="xl"
        title={
          printable
            ? `${t('billing.printHeaderTitle')} — ${printable.invoice.invoiceNumber}`
            : ''
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPrintable(null)}>
              {t('billing.closePreviewBtn')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Printer className="w-4 h-4" />}
              onClick={() => window.print()}
            >
              {t('billing.printBtn')}
            </Button>
          </>
        }
      >
        {printable && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-porcelain-200 pb-4">
              <div className="space-y-1">
                <Badge variant="primary" size="xs">
                  {t('billing.printHeaderTitle')}
                </Badge>
                <h2 className="text-xl font-bold text-ink-950">{printable.clinicName}</h2>
                <p className="text-xs text-ink-500">
                  {printable.clinicAddress} · <span dir="ltr">{printable.clinicPhone}</span>
                </p>
                {printable.taxRegistrationNumber && (
                  <p className="text-xs text-ink-400 dcms-tabular">
                    {t('billing.printTaxId', { taxId: printable.taxRegistrationNumber })}
                  </p>
                )}
              </div>
              <div className="text-end space-y-1">
                <CodePill code={printable.invoice.invoiceNumber} />
                <div className="text-sm font-bold text-ink-900">
                  {printable.invoice.patientName}{' '}
                  <span className="text-xs font-normal text-ink-500">
                    ({printable.invoice.patientCode})
                  </span>
                </div>
                <div dir="ltr" className="text-xs text-ink-500 dcms-tabular">
                  {printable.patientPhone}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHead>
                  <TableRow interactive={false}>
                    <TableHeaderCell>{t('billing.printColDesc')}</TableHeaderCell>
                    <TableHeaderCell align="end">{t('billing.printColQty')}</TableHeaderCell>
                    <TableHeaderCell align="end">{t('billing.printColUnitPrice')}</TableHeaderCell>
                    <TableHeaderCell align="end">{t('billing.printColLineTotal')}</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {printable.invoice.items.map((it) => (
                    <TableRow key={it.id} interactive={false}>
                      <TableCell className="font-medium text-ink-900">{it.description}</TableCell>
                      <TableCell align="end" numeric>
                        {formatNumber(it.quantity)}
                      </TableCell>
                      <TableCell align="end" numeric>
                        {formatCurrency(it.unitPrice, printable.currencyCode)}
                      </TableCell>
                      <TableCell align="end" numeric className="font-bold text-ink-950">
                        {formatCurrency(it.lineTotal, printable.currencyCode)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex justify-end dcms-print-block">
              <div className="w-full sm:w-72 space-y-1.5 text-sm p-4 rounded-[12px] bg-porcelain-50 border border-porcelain-200">
                <div className="flex justify-between gap-2 text-ink-700">
                  <span>{t('billing.printSubtotal')}:</span>
                  <span className="dcms-tabular">
                    {formatCurrency(printable.invoice.subTotal, printable.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-ink-700">
                  <span>{t('billing.printDiscount')}:</span>
                  <span className="dcms-tabular">
                    -{formatCurrency(printable.invoice.discountAmount, printable.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-ink-700">
                  <span>{t('billing.printTax')}:</span>
                  <span className="dcms-tabular">
                    {formatCurrency(printable.invoice.taxAmount, printable.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 font-bold text-base text-ink-950 border-t border-porcelain-200 pt-2">
                  <span>{t('billing.colTotal')}:</span>
                  <span className="dcms-tabular">
                    {formatCurrency(printable.invoice.totalAmount, printable.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-healthy-700 font-medium">
                  <span>{t('billing.colPaid')}:</span>
                  <span className="dcms-tabular">
                    {formatCurrency(printable.invoice.paidAmount, printable.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 font-bold text-caution-700">
                  <span>{t('billing.colBalance')}:</span>
                  <span className="dcms-tabular">
                    {formatCurrency(
                      printable.invoice.status === 5 ? 0 : printable.invoice.balanceDue,
                      printable.currencyCode
                    )}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {canManageBilling && (
        <div className="no-print">
          <TabBar
            activeId={view}
            onChange={(id) => setView(id)}
            tabs={[
              {
                id: 'invoices' as const,
                label: t('billing.tabInvoices'),
                icon: <FileText className="w-4 h-4" />,
                count: invoiceTotalCount
              },
              {
                id: 'payments' as const,
                label: t('billing.tabPayments'),
                icon: <Receipt className="w-4 h-4" />,
                count: paymentTotalCount
              }
            ]}
          />
        </div>
      )}

      {/* ====================================================================
          INVOICES TABLE
         ==================================================================== */}
      {view === 'invoices' ? (
        <div className="no-print space-y-4">
          <Card padding="sm">
            <div className="flex flex-wrap items-center gap-3">
              <SearchInput
                aria-label={t('billing.searchPlaceholder')}
                value={invoiceSearch}
                onChange={(e) => {
                  setInvoiceSearch(e.target.value);
                  setInvoicePage(1);
                }}
                onClear={() => {
                  setInvoiceSearch('');
                  setInvoicePage(1);
                }}
                placeholder={t('billing.searchPlaceholder')}
                className="w-full sm:w-80"
              />
              <Select
                aria-label={t('billing.allStatuses')}
                value={invoiceStatusFilter}
                onChange={(e) => {
                  setInvoiceStatusFilter(e.target.value);
                  setInvoicePage(1);
                }}
                className="w-full sm:w-52"
              >
                <option value="">{t('billing.allStatuses')}</option>
                {INVOICE_STATUS_KEYS.map((st) => (
                  <option key={st.value} value={st.value}>
                    {t(st.key)}
                  </option>
                ))}
              </Select>
              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setInvoiceSearch('');
                    setInvoiceStatusFilter('');
                    setInvoicePage(1);
                  }}
                >
                  {t('common.clearFilters')}
                </Button>
              )}
              <Badge variant="neutral" size="xs" className="ms-auto dcms-tabular">
                {formatNumber(invoiceTotalCount)}
              </Badge>
            </div>
          </Card>

          <DataTableContainer
            footer={
              <PaginationBar
                pageNumber={invoicePage}
                totalPages={invoiceTotalPages}
                totalCount={invoiceTotalCount}
                pageSize={20}
                onPageChange={setInvoicePage}
              />
            }
          >
            {/* Mobile Invoice Cards (< md) */}
            <div className="md:hidden divide-y divide-porcelain-200/80">
              {loadingInvoices ? (
                <div className="p-4 space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-28 rounded-[12px] bg-porcelain-100 animate-pulse" />
                  ))}
                </div>
              ) : invoices.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-ink-500">
                  {t('billing.emptyInvoices')}
                </div>
              ) : (
                invoices.map((inv) => (
                  <div key={inv.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <CodePill code={inv.invoiceNumber} />
                        <div className="flex flex-wrap items-center gap-1.5 text-sm">
                          <Link
                            to={`/patients/${inv.patientId}`}
                            className="font-bold text-clinical-700 hover:underline truncate"
                          >
                            {inv.patientName}
                          </Link>
                          <CodePill code={inv.patientCode} />
                        </div>
                      </div>
                      <InvoiceStatusBadge status={inv.status} />
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-[10px] bg-porcelain-50/80 border border-porcelain-200/80 p-2.5 text-xs dcms-tabular">
                      <div>
                        <div className="text-[11px] text-ink-500">{t('billing.colTotal')}</div>
                        <div className={`font-bold mt-0.5 ${inv.status === 5 ? 'text-ink-400 line-through' : 'text-ink-950'}`}>
                          {formatCurrency(inv.totalAmount, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-ink-500">{t('billing.colPaid')}</div>
                        <div className="font-bold text-healthy-700 mt-0.5">
                          {formatCurrency(inv.paidAmount, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-ink-500">{t('billing.colBalance')}</div>
                        <div className={`font-bold mt-0.5 ${inv.status === 5 ? 'text-ink-400' : 'text-caution-700'}`}>
                          {inv.status === 5 ? '—' : formatCurrency(inv.balanceDue, currency)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {canManageBilling && inv.status === 1 && (
                        <Button
                          size="xs"
                          variant="primary"
                          leftIcon={<Send className="w-3 h-3" />}
                          onClick={() => {
                            setModalError(null);
                            setIssuingInvoice(inv);
                          }}
                        >
                          {t('billing.actionIssue')}
                        </Button>
                      )}
                      {canManageBilling && (inv.status === 2 || inv.status === 3) && (
                        <Button
                          size="xs"
                          variant="success"
                          leftIcon={<CreditCard className="w-3 h-3" />}
                          onClick={() => {
                            setModalError(null);
                            setPayingInvoice(inv);
                            setPayForm({
                              amount: String(inv.balanceDue),
                              paymentMethod: 1,
                              referenceNumber: '',
                              notes: ''
                            });
                          }}
                        >
                          {t('billing.actionPay')}
                        </Button>
                      )}
                      <Button
                        size="xs"
                        variant="outline"
                        leftIcon={<Printer className="w-3 h-3" />}
                        onClick={() => void handleOpenPrintable(inv.id)}
                      >
                        {t('billing.actionPrint')}
                      </Button>
                      {canManageBilling && inv.paidAmount === 0 && inv.status !== 5 && (
                        <Button
                          size="xs"
                          variant="danger"
                          leftIcon={<RotateCcw className="w-3 h-3" />}
                          onClick={() => {
                            setModalError(null);
                            setVoidingInvoice(inv);
                          }}
                        >
                          {t('billing.actionVoid')}
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Invoice Table (>= md) */}
            <div className="hidden md:block">
            <Table>
              <TableHead>
                <TableRow interactive={false}>
                  <TableHeaderCell>{t('billing.colInvoiceNo')}</TableHeaderCell>
                  <TableHeaderCell>{t('billing.colPatient')}</TableHeaderCell>
                  <TableHeaderCell align="end">{t('billing.colTotal')}</TableHeaderCell>
                  <TableHeaderCell align="end">{t('billing.colPaid')}</TableHeaderCell>
                  <TableHeaderCell align="end">{t('billing.colBalance')}</TableHeaderCell>
                  <TableHeaderCell>{t('common.status')}</TableHeaderCell>
                  <TableHeaderCell align="end">{t('common.actions')}</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loadingInvoices ? (
                  <TableLoadingRow colSpan={7} />
                ) : invoices.length === 0 ? (
                  <TableEmptyRow colSpan={7} message={t('billing.emptyInvoices')} />
                ) : (
                  invoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell>
                        <CodePill code={inv.invoiceNumber} />
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            to={`/patients/${inv.patientId}`}
                            className="font-semibold text-clinical-700 hover:underline"
                          >
                            {inv.patientName}
                          </Link>
                          <CodePill code={inv.patientCode} />
                        </div>
                      </TableCell>
                      <TableCell
                        align="end"
                        numeric
                        className={`font-semibold ${inv.status === 5 ? 'text-ink-400 line-through' : 'text-ink-900'}`}
                      >
                        {formatCurrency(inv.totalAmount, currency)}
                      </TableCell>
                      <TableCell align="end" numeric className="text-healthy-700 font-medium">
                        {formatCurrency(inv.paidAmount, currency)}
                      </TableCell>
                      <TableCell
                        align="end"
                        numeric
                        className={`font-bold ${inv.status === 5 ? 'text-ink-400' : 'text-caution-700'}`}
                      >
                        {inv.status === 5 ? '—' : formatCurrency(inv.balanceDue, currency)}
                      </TableCell>
                      <TableCell>
                        <InvoiceStatusBadge status={inv.status} />
                      </TableCell>
                      <TableCell align="end" className="whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {canManageBilling && inv.status === 1 && (
                            <Button
                              size="xs"
                              variant="primary"
                              leftIcon={<Send className="w-3 h-3" />}
                              onClick={() => {
                                setModalError(null);
                                setIssuingInvoice(inv);
                              }}
                            >
                              {t('billing.actionIssue')}
                            </Button>
                          )}
                          {canManageBilling && (inv.status === 2 || inv.status === 3) && (
                            <Button
                              size="xs"
                              variant="success"
                              leftIcon={<CreditCard className="w-3 h-3" />}
                              onClick={() => {
                                setModalError(null);
                                setPayingInvoice(inv);
                                setPayForm({
                                  amount: String(inv.balanceDue),
                                  paymentMethod: 1,
                                  referenceNumber: '',
                                  notes: ''
                                });
                              }}
                            >
                              {t('billing.actionPay')}
                            </Button>
                          )}
                          <Button
                            size="xs"
                            variant="outline"
                            leftIcon={<Printer className="w-3 h-3" />}
                            onClick={() => void handleOpenPrintable(inv.id)}
                          >
                            {t('billing.actionPrint')}
                          </Button>
                          {canManageBilling && inv.paidAmount === 0 && inv.status !== 5 && (
                            <Button
                              size="xs"
                              variant="danger"
                              leftIcon={<RotateCcw className="w-3 h-3" />}
                              onClick={() => {
                                setModalError(null);
                                setVoidingInvoice(inv);
                              }}
                            >
                              {t('billing.actionVoid')}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            </div>
          </DataTableContainer>
        </div>
      ) : (
        /* ====================================================================
            PAYMENTS LEDGER TABLE
           ==================================================================== */
        <div className="no-print space-y-4">
          {paymentsError && (
            <Alert variant="danger">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{paymentsError}</span>
                <Button size="xs" variant="outline" onClick={() => loadPayments()}>
                  {t('common.retry')}
                </Button>
              </div>
            </Alert>
          )}
          <DataTableContainer
            footer={
              <PaginationBar
                pageNumber={paymentPage}
                totalPages={paymentTotalPages}
                totalCount={paymentTotalCount}
                pageSize={20}
                onPageChange={setPaymentPage}
              />
            }
          >
            {/* Mobile Payments Cards (< md) */}
            <div className="md:hidden divide-y divide-porcelain-200/80">
              {loadingPayments ? (
                <div className="p-4 space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-24 rounded-[12px] bg-porcelain-100 animate-pulse" />
                  ))}
                </div>
              ) : payments.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-ink-500">
                  {t('billing.emptyPayments')}
                </div>
              ) : (
                payments.map((p) => (
                  <div key={p.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CodePill code={p.paymentNumber} />
                        <CodePill code={p.invoiceNumber} />
                      </div>
                      <span
                        className={`text-sm font-bold dcms-tabular ${
                          p.isReversal ? 'text-alert-700' : 'text-healthy-700'
                        }`}
                      >
                        {formatCurrency(p.amount, currency)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
                      <span>
                        {PAYMENT_METHOD_KEYS[p.paymentMethod]
                          ? t(PAYMENT_METHOD_KEYS[p.paymentMethod])
                          : `#${p.paymentMethod}`}
                        {p.referenceNumber ? ` · ${p.referenceNumber}` : ''}
                      </span>
                      <span className="dcms-tabular">{formatDateTime(p.paidAtUtc)}</span>
                    </div>
                    {!p.isReversal && !(p.isAlreadyReversed ?? payments.some((r) => r.reversedPaymentId === p.id)) && (
                      <div className="pt-1">
                        <Button
                          size="xs"
                          variant="danger"
                          leftIcon={<RotateCcw className="w-3 h-3" />}
                          onClick={() => {
                            setModalError(null);
                            setReversingPayment(p);
                          }}
                        >
                          {t('billing.actionReverse')}
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Desktop Payments Table (>= md) */}
            <div className="hidden md:block">
            <Table>
              <TableHead>
                <TableRow interactive={false}>
                  <TableHeaderCell>{t('billing.colPaymentNo')}</TableHeaderCell>
                  <TableHeaderCell>{t('billing.colInvoiceNo')}</TableHeaderCell>
                  <TableHeaderCell>{t('billing.colMethod')}</TableHeaderCell>
                  <TableHeaderCell align="end">{t('billing.colAmount')}</TableHeaderCell>
                  <TableHeaderCell>{t('billing.colReference')}</TableHeaderCell>
                  <TableHeaderCell>{t('billing.colDate')}</TableHeaderCell>
                  <TableHeaderCell align="end">{t('common.actions')}</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loadingPayments ? (
                  <TableLoadingRow colSpan={7} />
                ) : payments.length === 0 ? (
                  <TableEmptyRow colSpan={7} message={t('billing.emptyPayments')} />
                ) : (
                  payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <CodePill code={p.paymentNumber} />
                      </TableCell>
                      <TableCell>
                        <CodePill code={p.invoiceNumber} />
                      </TableCell>
                      <TableCell className="text-ink-700">
                        {PAYMENT_METHOD_KEYS[p.paymentMethod]
                          ? t(PAYMENT_METHOD_KEYS[p.paymentMethod])
                          : `#${p.paymentMethod}`}
                      </TableCell>
                      <TableCell
                        align="end"
                        numeric
                        className={`font-bold ${
                          p.isReversal ? 'text-alert-700' : 'text-healthy-700'
                        }`}
                      >
                        {formatCurrency(p.amount, currency)}
                      </TableCell>
                      <TableCell className="text-xs text-ink-500">
                        {p.referenceNumber ?? '—'}
                      </TableCell>
                      <TableCell className="text-xs text-ink-500 dcms-tabular">
                        {formatDateTime(p.paidAtUtc)}
                      </TableCell>
                      <TableCell align="end" className="whitespace-nowrap">
                        {!p.isReversal && !(p.isAlreadyReversed ?? payments.some((r) => r.reversedPaymentId === p.id)) && (
                          <Button
                            size="xs"
                            variant="danger"
                            leftIcon={<RotateCcw className="w-3 h-3" />}
                            onClick={() => {
                              setModalError(null);
                              setReversingPayment(p);
                            }}
                          >
                            {t('billing.actionReverse')}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            </div>
          </DataTableContainer>
        </div>
      )}

      {/* ====================================================================
          CREATE INVOICE MODAL
         ==================================================================== */}
      <Modal
        open={showCreate && canManageBilling}
        onClose={() => {
          if (!submitting) {
            setShowCreate(false);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={t('billing.createModalTitle')}
        description={t('billing.createModalDesc')}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" disabled={submitting} onClick={() => setShowCreate(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="billing-create-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('billing.saveInvoiceBtn')}
            </Button>
          </>
        }
      >
        <form id="billing-create-form" onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={t('billing.fieldPatient')} htmlFor="inv-patient" required>
              <AsyncPatientCombobox
                id="inv-patient"
                required
                value={newInv.patientId}
                onChange={(pid) => void handlePatientSelect(pid)}
                placeholder={t('billing.selectPatient')}
              />
            </FormField>

            <FormField
              label={t('billing.fieldDiscount', { currency })}
              htmlFor="inv-discount"
            >
              <Input
                id="inv-discount"
                type="number"
                min="0"
                step="0.01"
                value={newInv.discountAmount}
                onChange={(e) => setNewInv({ ...newInv, discountAmount: e.target.value })}
              />
            </FormField>
          </div>

          {loadingPlans && (
            <div className="text-xs text-ink-500">{t('common.loading')}</div>
          )}

          {unbilledItems.length > 0 && (
            <div className="space-y-2 p-3.5 rounded-[12px] bg-porcelain-50 border border-porcelain-200">
              <div className="text-xs font-bold text-ink-700">
                {t('billing.unbilledItemsHeading')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {unbilledItems.map((ti) => (
                  <label
                    key={ti.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-[10px] border border-porcelain-200 bg-white text-xs cursor-pointer hover:border-clinical-500 transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={newInv.selectedItemIds.includes(ti.id)}
                        onChange={() => toggleItem(ti.id)}
                        className="w-4 h-4 rounded accent-clinical-600 shrink-0"
                      />
                      <span className="truncate font-medium text-ink-900">
                        {ti.procedureNameSnapshot}
                      </span>
                      {ti.toothNumber && <ToothBadge toothNumber={ti.toothNumber} />}
                    </span>
                    <span className="font-bold text-ink-950 dcms-tabular shrink-0">
                      {formatCurrency(ti.netPrice, currency)}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={t('billing.fieldCustomDesc')} htmlFor="inv-custom-desc">
              <Input
                id="inv-custom-desc"
                placeholder={t('billing.customDescPlaceholder')}
                value={newInv.customDesc}
                onChange={(e) => setNewInv({ ...newInv, customDesc: e.target.value })}
              />
            </FormField>
            <FormField
              label={t('billing.fieldCustomPrice', { currency })}
              htmlFor="inv-custom-price"
            >
              <Input
                id="inv-custom-price"
                type="number"
                min="0"
                step="0.01"
                value={newInv.customPrice}
                onChange={(e) => setNewInv({ ...newInv, customPrice: e.target.value })}
              />
            </FormField>
          </div>

          <div className="p-3.5 rounded-[12px] bg-porcelain-50 border border-porcelain-200 space-y-1.5 text-xs">
            <div className="font-bold text-ink-900 mb-1">{t('billing.estimateTitle')}</div>
            <div className="flex justify-between text-ink-700">
              <span>{t('billing.printSubtotal')}</span>
              <span className="dcms-tabular font-semibold">{formatCurrency(invoiceEstimate.subTotal, currency)}</span>
            </div>
            <div className="flex justify-between text-ink-700">
              <span>{t('billing.printDiscount')}</span>
              <span className="dcms-tabular">-{formatCurrency(invoiceEstimate.discount, currency)}</span>
            </div>
            <div className="flex justify-between text-ink-700">
              <span>{t('billing.printTax')} ({formatNumber(taxRatePercent)}%)</span>
              <span className="dcms-tabular">{formatCurrency(invoiceEstimate.tax, currency)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-ink-950 border-t border-porcelain-200 pt-1.5">
              <span>{t('billing.colTotal')}</span>
              <span className="dcms-tabular text-clinical-700">{formatCurrency(invoiceEstimate.total, currency)}</span>
            </div>
          </div>

          <Checkbox
            checked={newInv.issueImmediately}
            onChange={(e) => setNewInv({ ...newInv, issueImmediately: e.target.checked })}
            label={t('billing.issueImmediatelyLabel')}
            description={t('billing.issueImmediatelyHint')}
          />
        </form>
      </Modal>

      {/* ====================================================================
          RECORD PAYMENT MODAL
         ==================================================================== */}
      <Modal
        open={Boolean(payingInvoice)}
        onClose={() => {
          if (!submitting) {
            setPayingInvoice(null);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={
          payingInvoice ? t('billing.payModalTitle', { invoice: payingInvoice.invoiceNumber }) : ''
        }
        description={
          payingInvoice
            ? t('billing.payModalDesc', {
                balance: formatCurrency(payingInvoice.balanceDue, currency)
              })
            : ''
        }
        size="md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPayingInvoice(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="billing-pay-form"
              variant="success"
              size="sm"
              loading={submitting}
            >
              {t('billing.confirmPaymentBtn')}
            </Button>
          </>
        }
      >
        {payingInvoice && (
          <form id="billing-pay-form" onSubmit={handleRecordPayment} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                label={t('billing.fieldPayAmount', { currency })}
                htmlFor="pay-amount"
                required
              >
                <Input
                  id="pay-amount"
                  type="number"
                  required
                  min="0.01"
                  max={payingInvoice.balanceDue}
                  step="0.01"
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                />
              </FormField>

              <FormField label={t('billing.fieldPayMethod')} htmlFor="pay-method" required>
                <Select
                  id="pay-method"
                  value={payForm.paymentMethod}
                  onChange={(e) =>
                    setPayForm({ ...payForm, paymentMethod: Number(e.target.value) })
                  }
                >
                  {Object.entries(PAYMENT_METHOD_KEYS).map(([k, key]) => (
                    <option key={k} value={k}>
                      {t(key)}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>

            <FormField label={t('billing.fieldPayRef')} htmlFor="pay-ref">
              <Input
                id="pay-ref"
                placeholder={t('billing.payRefPlaceholder')}
                value={payForm.referenceNumber}
                onChange={(e) => setPayForm({ ...payForm, referenceNumber: e.target.value })}
              />
            </FormField>

            <FormField label={t('billing.fieldPayNotes')} htmlFor="pay-notes">
              <Input
                id="pay-notes"
                placeholder={t('billing.payNotesPlaceholder')}
                value={payForm.notes}
                onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              />
            </FormField>
          </form>
        )}
      </Modal>

      {/* ====================================================================
          AUDITED VOID INVOICE & REVERSE PAYMENT MODALS
         ==================================================================== */}
      <ConfirmDialog
        open={Boolean(issuingInvoice)}
        onClose={() => {
          if (!submitting) {
            setIssuingInvoice(null);
            setModalError(null);
          }
        }}
        onConfirm={handleConfirmIssueDraft}
        title={issuingInvoice ? `${t('billing.actionIssue')} — ${issuingInvoice.invoiceNumber}` : ''}
        description={t('billing.issueImmediatelyHint')}
        confirmLabel={t('billing.actionIssue')}
        confirmVariant="primary"
        submitting={submitting}
        error={modalError}
      />

      <ConfirmReasonModal
        open={Boolean(voidingInvoice)}
        onClose={() => {
          if (!submitting) {
            setVoidingInvoice(null);
            setModalError(null);
          }
        }}
        onConfirm={(reason) => void handleConfirmVoid(reason)}
        error={modalError}
        title={
          voidingInvoice ? t('billing.voidTitle', { invoice: voidingInvoice.invoiceNumber }) : ''
        }
        description={t('billing.voidDesc')}
        reasonLabel={t('billing.voidReasonLabel')}
        reasonPlaceholder={t('billing.voidReasonPlaceholder')}
        confirmLabel={t('billing.voidConfirmBtn')}
        confirmVariant="danger"
        submitting={submitting}
      />

      <ConfirmReasonModal
        open={Boolean(reversingPayment)}
        onClose={() => {
          if (!submitting) {
            setReversingPayment(null);
            setModalError(null);
          }
        }}
        onConfirm={(reason) => void handleConfirmReversePayment(reason)}
        error={modalError}
        title={
          reversingPayment
            ? t('billing.reverseTitle', { payment: reversingPayment.paymentNumber })
            : ''
        }
        description={
          reversingPayment
            ? t('billing.reverseDesc', {
                amount: formatCurrency(reversingPayment.amount, currency)
              })
            : ''
        }
        reasonLabel={t('billing.reverseReasonLabel')}
        reasonPlaceholder={t('billing.reverseReasonPlaceholder')}
        confirmLabel={t('billing.reverseConfirmBtn')}
        confirmVariant="danger"
        submitting={submitting}
      />
    </div>
  );
}
