import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  Check,
  Clock,
  Eye,
  ShieldAlert,
  XCircle
} from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  Alert,
  AppointmentStatusBadge,
  AsyncPatientCombobox,
  Badge,
  Button,
  CodePill,
  ConfirmReasonModal,
  DataTableContainer,
  FormField,
  Input,
  Modal,
  PageHeader,
  PaginationBar,
  Select,
  Table,
  TableBody,
  TableCell,
  TableEmptyRow,
  TableHead,
  TableHeaderCell,
  TableLoadingRow,
  TableRow
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage, type TranslationKey } from '../i18n';
import {
  DENTAL_SERVICES,
  type Appointment,
  type Doctor,
  type Operatory,
  type PagedResult,
  type PatientSummary
} from '../types/api';
import {
  parseUtc,
  toLocalIsoDate,
  translateService,
  translateSpecialty,
  type OpenSlot
} from '../utils/clinical';

const STATUS_KEYS: Array<{ value: string; key: TranslationKey }> = [
  { value: '1', key: 'status.appointment.1' },
  { value: '2', key: 'status.appointment.2' },
  { value: '3', key: 'status.appointment.3' },
  { value: '4', key: 'status.appointment.4' },
  { value: '5', key: 'status.appointment.5' },
  { value: '6', key: 'status.appointment.6' },
  { value: '7', key: 'status.appointment.7' }
];

export function AppointmentsPage() {
  const { user, hasRole } = useAuth();
  const { t, formatDate, formatDateTime, formatTime, formatNumber } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const canBook = hasRole('Admin', 'Receptionist');
  const isDoctor = hasRole('Doctor');
  const canSeeAlerts = !hasRole('Accountant') || hasRole('Admin');

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [operatories, setOperatories] = useState<Operatory[]>([]);
  const [modalError, setModalError] = useState<string | null>(null);

  const [filterDoctorId, setFilterDoctorId] = useState<string>(searchParams.get('doctorId') ?? '');
  const [filterStatus, setFilterStatus] = useState<string>(searchParams.get('status') ?? '');
  const [filterDate, setFilterDate] = useState<string>('');

  const [showCreate, setShowCreate] = useState(false);
  const [prefilledFromSlot, setPrefilledFromSlot] = useState(false);
  const [selectedPatientLabel, setSelectedPatientLabel] = useState<string>('');
  const [selectedAppt, setSelectedAppt] = useState<Appointment | null>(null);
  const [rescheduling, setRescheduling] = useState<Appointment | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyApptIds, setBusyApptIds] = useState<Set<number>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const createDefaultForm = () => ({
    patientId: '',
    doctorId: '',
    operatoryId: '',
    date: toLocalIsoDate(),
    time: '10:00',
    durationMinutes: 30,
    visitType: 'Dental Examination',
    notes: ''
  });

  const [form, setForm] = useState(createDefaultForm);

  const [rescheduleForm, setRescheduleForm] = useState({
    doctorId: '',
    operatoryId: '',
    date: '',
    time: '',
    durationMinutes: 30,
    visitType: '',
    notes: ''
  });

  const [availableSlots, setAvailableSlots] = useState<OpenSlot[]>([]);
  const [slotsSearched, setSlotsSearched] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [rescheduleSlots, setRescheduleSlots] = useState<OpenSlot[]>([]);
  const [rescheduleSlotsSearched, setRescheduleSlotsSearched] = useState(false);
  const [loadingRescheduleSlots, setLoadingRescheduleSlots] = useState(false);
  const slotsAbortRef = useRef<AbortController | null>(null);
  const reschedSlotsAbortRef = useRef<AbortController | null>(null);

  // Sync URL query params if navigating between /appointments?doctorId=...&status=...
  useEffect(() => {
    const paramDoc = searchParams.get('doctorId');
    const paramStatus = searchParams.get('status');
    if (paramDoc !== null) {
      setFilterDoctorId(paramDoc);
      setPage(1);
    }
    if (paramStatus !== null) {
      setFilterStatus(paramStatus);
      setPage(1);
    }
  }, [searchParams]);

  useEffect(() => {
    return () => {
      slotsAbortRef.current?.abort();
      reschedSlotsAbortRef.current?.abort();
    };
  }, []);

  const loadAppointments = useCallback(
    (targetPage = page, signal?: AbortSignal) => {
      setLoading(true);
      const q = new URLSearchParams({ pageNumber: String(targetPage), pageSize: '20' });
      if (filterDoctorId) q.set('doctorId', filterDoctorId);
      if (filterStatus) q.set('status', filterStatus);
      if (filterDate) {
        q.set('fromUtc', new Date(`${filterDate}T00:00:00.000`).toISOString());
        q.set('toUtc', new Date(`${filterDate}T23:59:59.999`).toISOString());
      }
      apiFetch<PagedResult<Appointment>>(`/api/appointments?${q.toString()}`, { signal })
        .then((res) => {
          if (signal?.aborted) return;
          setAppointments(res.items);
          setTotalPages(Math.max(1, res.totalPages));
          setTotalCount(res.totalCount);
        })
        .catch((e) => {
          if (!signal?.aborted) setError(e instanceof Error ? e.message : t('common.loadFailed'));
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [page, filterDoctorId, filterStatus, filterDate, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAppointments(page, controller.signal);
    return () => controller.abort();
  }, [page, loadAppointments]);

  const clearBookParams = useCallback(() => {
    const keys = [
      'book',
      'bookPatientId',
      'bookDoctorId',
      'bookDate',
      'bookSlot',
      'bookDuration',
      'bookChair'
    ];
    if (!keys.some((k) => searchParams.has(k))) return;
    const next = new URLSearchParams(searchParams);
    keys.forEach((k) => next.delete(k));
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!canBook) return;
    const bookFlag = searchParams.get('book');
    const bookPatientId = searchParams.get('bookPatientId');
    const bookDoctorId = searchParams.get('bookDoctorId');
    const bookDate = searchParams.get('bookDate');
    const bookSlot = searchParams.get('bookSlot');
    const bookDuration = searchParams.get('bookDuration');
    const bookChair = searchParams.get('bookChair');

    if (bookFlag || bookPatientId || bookDoctorId || bookSlot) {
      setForm((prev) => ({
        ...prev,
        patientId: bookPatientId ?? prev.patientId,
        doctorId: bookDoctorId ?? prev.doctorId,
        date: bookDate ?? prev.date,
        time: bookSlot ?? prev.time,
        durationMinutes: bookDuration ? Number(bookDuration) || prev.durationMinutes : prev.durationMinutes,
        operatoryId: bookChair ?? prev.operatoryId
      }));
      setPrefilledFromSlot(Boolean(bookSlot));
      setShowCreate(true);

      if (bookPatientId) {
        const controller = new AbortController();
        apiFetch<PatientSummary>(`/api/patients/${bookPatientId}`, { signal: controller.signal })
          .then((p) => {
            if (!controller.signal.aborted) {
              setSelectedPatientLabel(`${p.patientCode} — ${p.fullName}`);
            }
          })
          .catch(() => {
            if (!controller.signal.aborted) setSelectedPatientLabel(`#${bookPatientId}`);
          });
        return () => controller.abort();
      }
    }
  }, [canBook, searchParams]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([
      apiFetch<Doctor[]>('/api/doctors?isActive=true', { signal: controller.signal }),
      apiFetch<Operatory[]>('/api/clinic/operatories?isActive=true', { signal: controller.signal })
    ]).then(([docsRes, opsRes]) => {
      if (controller.signal.aborted) return;
      if (docsRes.status === 'fulfilled') setDoctors(docsRes.value);
      if (opsRes.status === 'fulfilled') setOperatories(opsRes.value);
      if (docsRes.status === 'rejected' || opsRes.status === 'rejected') {
        setError((prev) => prev ?? t('common.loadFailed'));
      }
    });
    return () => controller.abort();
  }, [t]);

  const loadSlots = () => {
    if (!form.doctorId || !form.date) return;
    slotsAbortRef.current?.abort();
    const controller = new AbortController();
    slotsAbortRef.current = controller;
    setLoadingSlots(true);
    setModalError(null);
    setSlotsSearched(true);
    apiFetch<OpenSlot[]>(
      `/api/doctors/${form.doctorId}/availability?date=${form.date}&durationMinutes=${form.durationMinutes}`,
      { signal: controller.signal }
    )
      .then((res) => {
        if (!controller.signal.aborted) setAvailableSlots(res);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setModalError(e instanceof Error ? e.message : t('findDentist.slotsError'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSlots(false);
      });
  };

  const loadRescheduleSlots = () => {
    if (!rescheduleForm.doctorId || !rescheduleForm.date) return;
    reschedSlotsAbortRef.current?.abort();
    const controller = new AbortController();
    reschedSlotsAbortRef.current = controller;
    setLoadingRescheduleSlots(true);
    setModalError(null);
    setRescheduleSlotsSearched(true);
    apiFetch<OpenSlot[]>(
      `/api/doctors/${rescheduleForm.doctorId}/availability?date=${rescheduleForm.date}&durationMinutes=${rescheduleForm.durationMinutes}`,
      { signal: controller.signal }
    )
      .then((res) => {
        if (!controller.signal.aborted) setRescheduleSlots(res);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setModalError(e instanceof Error ? e.message : t('findDentist.slotsError'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingRescheduleSlots(false);
      });
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    if (!form.patientId) {
      setModalError(t('appts.selectPatient'));
      return;
    }
    setSubmitting(true);
    try {
      const startIso = form.time.includes('T')
        ? form.time
        : new Date(`${form.date}T${form.time}:00`).toISOString();

      await apiFetch('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(form.patientId),
          doctorId: Number(form.doctorId),
          operatoryId: form.operatoryId ? Number(form.operatoryId) : null,
          treatmentItemId: null,
          startAtUtc: startIso,
          durationMinutes: Number(form.durationMinutes),
          visitType: form.visitType,
          notes: form.notes || null
        })
      });
      setShowCreate(false);
      setPrefilledFromSlot(false);
      setSelectedPatientLabel('');
      setForm(createDefaultForm());
      setAvailableSlots([]);
      setSlotsSearched(false);
      clearBookParams();
      setSuccessMsg(t('appts.bookedSuccess'));
      loadAppointments();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('appts.bookFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const openReschedule = (a: Appointment) => {
    const dt = parseUtc(a.startAtUtc);
    const localDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    const localTime = `${String(dt.getHours()).padStart(2, '0')}:${String(
      dt.getMinutes()
    ).padStart(2, '0')}`;
    setModalError(null);
    setRescheduling(a);
    setRescheduleSlots([]);
    setRescheduleSlotsSearched(false);
    setRescheduleForm({
      doctorId: String(a.doctorId),
      operatoryId: a.operatoryId ? String(a.operatoryId) : '',
      date: localDate,
      time: localTime,
      durationMinutes: a.durationMinutes,
      visitType: a.visitType,
      notes: a.notes ?? ''
    });
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduling || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const startIso = rescheduleForm.time.includes('T')
        ? rescheduleForm.time
        : new Date(`${rescheduleForm.date}T${rescheduleForm.time}:00`).toISOString();
      await apiFetch(`/api/appointments/${rescheduling.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          doctorId: Number(rescheduleForm.doctorId),
          operatoryId: rescheduleForm.operatoryId ? Number(rescheduleForm.operatoryId) : null,
          startAtUtc: startIso,
          durationMinutes: Number(rescheduleForm.durationMinutes),
          visitType: rescheduleForm.visitType,
          notes: rescheduleForm.notes || null,
          rowVersion: rescheduling.rowVersion
        })
      });
      setRescheduling(null);
      setSuccessMsg(t('appts.rescheduledSuccess'));
      loadAppointments();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('appts.rescheduleFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const changeStatus = async (id: number, newStatus: number) => {
    if (newStatus === 5) {
      setCancellingId(id);
      return;
    }
    if (newStatus === 7) {
      setRejectingId(id);
      return;
    }
    if (busyApptIds.has(id)) return;
    setError(null);
    setSuccessMsg(null);
    setBusyApptIds((prev) => new Set(prev).add(id));
    try {
      await apiFetch(`/api/appointments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ newStatus, cancellationReason: null })
      });
      setSuccessMsg(t('appts.statusUpdatedSuccess'));
      loadAppointments();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('appts.statusFailed'));
    } finally {
      setBusyApptIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleConfirmReject = async (reason: string) => {
    if (!rejectingId || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/appointments/${rejectingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ newStatus: 7, cancellationReason: reason })
      });
      setRejectingId(null);
      setSuccessMsg(t('appts.rejectedSuccess'));
      loadAppointments();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('appts.statusFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async (reason: string) => {
    if (!cancellingId || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/appointments/${cancellingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ newStatus: 5, cancellationReason: reason })
      });
      setCancellingId(null);
      setSuccessMsg(t('appts.cancelledSuccess'));
      loadAppointments();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('appts.cancelFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const hasFilters = Boolean(filterDoctorId || filterStatus || filterDate);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('appts.title')}
        subtitle={t('appts.subtitle')}
        actions={
          canBook && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<CalendarPlus className="w-4 h-4" />}
              onClick={() => {
                setModalError(null);
                setShowCreate(true);
              }}
            >
              {t('appts.bookButton')}
            </Button>
          )
        }
      />

      {error && (
        <Alert variant="danger" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}
      {successMsg && (
        <Alert variant="success" dismissible onDismiss={() => setSuccessMsg(null)}>
          {successMsg}
        </Alert>
      )}

      {/* Appointments Table with Toolbar Filters */}
      <DataTableContainer
        toolbar={
          <>
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
              <Select
                aria-label={t('appts.allDoctors')}
                value={filterDoctorId}
                onChange={(e) => {
                  setFilterDoctorId(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-52"
              >
                <option value="">{t('appts.allDoctors')}</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </Select>

              <Select
                aria-label={t('appts.allStatuses')}
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-44"
              >
                <option value="">{t('appts.allStatuses')}</option>
                {STATUS_KEYS.map((st) => (
                  <option key={st.value} value={st.value}>
                    {t(st.key)}
                  </option>
                ))}
              </Select>

              <Input
                aria-label={t('appts.fieldDate')}
                type="date"
                value={filterDate}
                onChange={(e) => {
                  setFilterDate(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-44"
              />

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilterDate(toLocalIsoDate());
                  setPage(1);
                }}
              >
                {t('appts.todayButton')}
              </Button>

              {isDoctor && user?.doctorId && (
                <Button
                  variant={filterDoctorId === String(user.doctorId) ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => {
                    setFilterDoctorId((prev) =>
                      prev === String(user.doctorId) ? '' : String(user.doctorId)
                    );
                    setPage(1);
                  }}
                >
                  {t('appts.myScheduleOnly')}
                </Button>
              )}

              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFilterDoctorId('');
                    setFilterStatus('');
                    setFilterDate('');
                    setPage(1);
                  }}
                >
                  {t('common.clearFilters')}
                </Button>
              )}
            </div>

            <Badge variant="neutral" size="sm" className="dcms-tabular">
              {t('common.recordsCount', { count: formatNumber(totalCount) })}
            </Badge>
          </>
        }
        footer={
          <PaginationBar
            pageNumber={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={20}
            onPageChange={setPage}
          />
        }
      >
        {/* Mobile Appointment Cards (< md) — All Details & Actions Tappable */}
        <div className="md:hidden divide-y divide-porcelain-200/80">
          {loading && appointments.length === 0 ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-32 rounded-[12px] bg-porcelain-100 animate-pulse" />
              ))}
            </div>
          ) : appointments.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-ink-500 space-y-2.5">
              <p>{t('appts.empty')}</p>
              {hasFilters && (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setFilterDoctorId('');
                    setFilterStatus('');
                    setFilterDate('');
                    setPage(1);
                  }}
                >
                  {t('common.clearFilters')}
                </Button>
              )}
            </div>
          ) : (
            appointments.map((a) => {
              const startDt = parseUtc(a.startAtUtc);
              const isActive = a.status <= 3;
              return (
                <div key={a.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-ink-950 dcms-tabular">
                        {formatDate(startDt)} · {formatTime(startDt)}
                      </div>
                      <div className="text-xs text-ink-500 mt-0.5">
                        {translateService(t, a.visitType)} ·{' '}
                        <span className="dcms-tabular">
                          {t('common.minutesShort', { count: formatNumber(a.durationMinutes) })}
                        </span>
                      </div>
                    </div>
                    <AppointmentStatusBadge status={a.status} />
                  </div>

                  <div className="rounded-[10px] bg-porcelain-50/80 border border-porcelain-200/80 p-2.5 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        to={`/patients/${a.patientId}`}
                        className="font-bold text-clinical-700 hover:underline"
                      >
                        {a.patientName}
                      </Link>
                      <CodePill code={a.patientCode} />
                      {canSeeAlerts && a.patientHasMedicalAlerts && (
                        <Badge
                          variant="danger"
                          size="xs"
                          icon={<ShieldAlert className="w-3 h-3" />}
                        >
                          {t('safety.medicalAlert')}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-ink-600">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink-900">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: a.doctorColorHex || '#0F766E' }}
                        />
                        {a.doctorName}
                      </span>
                      <span className="text-ink-400">·</span>
                      <span>{a.operatoryName ?? t('appts.unassignedChair')}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <Button
                      size="xs"
                      variant="ghost"
                      leftIcon={<Eye className="w-3 h-3" />}
                      onClick={() => setSelectedAppt(a)}
                    >
                      {t('appts.detailsAction')}
                    </Button>
                    {isActive && canBook && a.status <= 2 && (
                      <Button
                        size="xs"
                        variant="outline"
                        leftIcon={<CalendarClock className="w-3 h-3" />}
                        onClick={() => openReschedule(a)}
                      >
                        {t('appts.actionReschedule')}
                      </Button>
                    )}
                    {isActive &&
                      a.status === 1 &&
                      (canBook || (isDoctor && user?.doctorId === a.doctorId)) && (
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => void changeStatus(a.id, 2)}
                        >
                          {t('appts.actionConfirm')}
                        </Button>
                      )}
                    {isActive &&
                      (a.status === 1 || a.status === 2) &&
                      (canBook || (isDoctor && user?.doctorId === a.doctorId)) && (
                        <Button
                          size="xs"
                          variant="warning"
                          onClick={() => void changeStatus(a.id, 3)}
                        >
                          {t('appts.actionCheckIn')}
                        </Button>
                      )}
                    {a.status === 3 &&
                      (hasRole('Admin') || (isDoctor && user?.doctorId === a.doctorId)) && (
                        <Button
                          size="xs"
                          variant="success"
                          leftIcon={<Check className="w-3 h-3" />}
                          onClick={() => void changeStatus(a.id, 4)}
                        >
                          {t('appts.actionComplete')}
                        </Button>
                      )}
                    {(a.status === 1 || a.status === 2) &&
                      (hasRole('Admin') || (isDoctor && user?.doctorId === a.doctorId)) && (
                        <Button
                          size="xs"
                          variant="danger"
                          leftIcon={<XCircle className="w-3 h-3" />}
                          onClick={() => void changeStatus(a.id, 7)}
                        >
                          {t('appts.actionReject')}
                        </Button>
                      )}
                    {(a.status === 1 || a.status === 2) &&
                      (canBook || (isDoctor && user?.doctorId === a.doctorId)) && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => void changeStatus(a.id, 6)}
                        >
                          {t('appts.actionNoShow')}
                        </Button>
                      )}
                    {isActive && canBook && (
                      <Button
                        size="xs"
                        variant="ghost"
                        leftIcon={<XCircle className="w-3 h-3" />}
                        onClick={() => void changeStatus(a.id, 5)}
                      >
                        {t('appts.actionCancel')}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block">
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>{t('appts.colDateTime')}</TableHeaderCell>
              <TableHeaderCell>{t('appts.colPatient')}</TableHeaderCell>
              <TableHeaderCell>{t('appts.colDoctorChair')}</TableHeaderCell>
              <TableHeaderCell>{t('appts.colVisitType')}</TableHeaderCell>
              <TableHeaderCell>{t('common.status')}</TableHeaderCell>
              <TableHeaderCell align="end">{t('appts.colWorkflow')}</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {loading && appointments.length === 0 ? (
              <TableLoadingRow colSpan={6} rows={5} />
            ) : appointments.length === 0 ? (
              <TableEmptyRow
                colSpan={6}
                message={t('appts.empty')}
                action={
                  hasFilters ? (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setFilterDoctorId('');
                        setFilterStatus('');
                        setFilterDate('');
                        setPage(1);
                      }}
                    >
                      {t('common.clearFilters')}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              appointments.map((a) => {
                const startDt = parseUtc(a.startAtUtc);
                const isActive = a.status <= 3;
                return (
                  <TableRow key={a.id}>
                    <TableCell className="whitespace-nowrap">
                      <div className="font-semibold text-ink-950 dcms-tabular">
                        {formatDate(startDt)}
                      </div>
                      <div className="text-xs text-ink-500 dcms-tabular">
                        {formatTime(startDt)} ·{' '}
                        {t('common.minutesShort', { count: formatNumber(a.durationMinutes) })}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to={`/patients/${a.patientId}`}
                          className="font-semibold text-clinical-700 hover:underline"
                        >
                          {a.patientName}
                        </Link>
                        {canSeeAlerts && a.patientHasMedicalAlerts && (
                          <Badge
                            variant="danger"
                            size="xs"
                            icon={<ShieldAlert className="w-3 h-3" />}
                          >
                            {t('safety.medicalAlert')}
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-ink-500">
                        <CodePill code={a.patientCode} />
                        <span dir="ltr" className="dcms-tabular">
                          {a.patientPhone}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: a.doctorColorHex || '#0F766E' }}
                        />
                        <span className="font-medium text-ink-900">{a.doctorName}</span>
                      </div>
                      <div className="text-xs text-ink-500 mt-0.5">
                        {a.operatoryName ?? t('appts.unassignedChair')}
                      </div>
                    </TableCell>
                    <TableCell className="text-ink-700">{translateService(t, a.visitType)}</TableCell>
                    <TableCell>
                      <AppointmentStatusBadge status={a.status} />
                    </TableCell>
                    <TableCell align="end">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <Button
                          size="xs"
                          variant="ghost"
                          leftIcon={<Eye className="w-3 h-3" />}
                          onClick={() => setSelectedAppt(a)}
                        >
                          {t('appts.detailsAction')}
                        </Button>
                        {isActive && canBook && a.status <= 2 && (
                          <Button
                            size="xs"
                            variant="outline"
                            leftIcon={<CalendarClock className="w-3 h-3" />}
                            onClick={() => openReschedule(a)}
                          >
                            {t('appts.actionReschedule')}
                          </Button>
                        )}
                        {isActive &&
                          a.status === 1 &&
                          (canBook || (isDoctor && user?.doctorId === a.doctorId)) && (
                            <Button
                              size="xs"
                              variant="secondary"
                              onClick={() => void changeStatus(a.id, 2)}
                            >
                              {t('appts.actionConfirm')}
                            </Button>
                          )}
                        {isActive &&
                          (a.status === 1 || a.status === 2) &&
                          (canBook || (isDoctor && user?.doctorId === a.doctorId)) && (
                            <Button
                              size="xs"
                              variant="warning"
                              onClick={() => void changeStatus(a.id, 3)}
                            >
                              {t('appts.actionCheckIn')}
                            </Button>
                          )}
                        {a.status === 3 &&
                          (hasRole('Admin') || (isDoctor && user?.doctorId === a.doctorId)) && (
                            <Button
                              size="xs"
                              variant="success"
                              leftIcon={<Check className="w-3 h-3" />}
                              onClick={() => void changeStatus(a.id, 4)}
                            >
                              {t('appts.actionComplete')}
                            </Button>
                          )}
                        {(a.status === 1 || a.status === 2) &&
                          (hasRole('Admin') || (isDoctor && user?.doctorId === a.doctorId)) && (
                            <Button
                              size="xs"
                              variant="danger"
                              leftIcon={<XCircle className="w-3 h-3" />}
                              onClick={() => void changeStatus(a.id, 7)}
                            >
                              {t('appts.actionReject')}
                            </Button>
                          )}
                        {(a.status === 1 || a.status === 2) &&
                          (canBook || (isDoctor && user?.doctorId === a.doctorId)) && (
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => void changeStatus(a.id, 6)}
                            >
                              {t('appts.actionNoShow')}
                            </Button>
                          )}
                        {isActive && canBook && (
                          <Button
                            size="xs"
                            variant="ghost"
                            leftIcon={<XCircle className="w-3 h-3" />}
                            onClick={() => void changeStatus(a.id, 5)}
                          >
                            {t('appts.actionCancel')}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
        </div>
      </DataTableContainer>

      {/* ====================================================================
          BOOK APPOINTMENT MODAL
         ==================================================================== */}
      <Modal
        open={showCreate}
        onClose={() => {
          if (!submitting) {
            setShowCreate(false);
            setModalError(null);
            clearBookParams();
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={t('appts.bookModalTitle')}
        description={t('appts.bookModalDesc')}
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => {
                setShowCreate(false);
                setModalError(null);
                clearBookParams();
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="appts-book-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('appts.btnConfirmBooking')}
            </Button>
          </>
        }
      >
        <form id="appts-book-form" onSubmit={handleBook} className="space-y-4">
          {prefilledFromSlot && (
            <Alert variant="info">{t('appts.prefilledSlotBanner')}</Alert>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={t('appts.fieldPatient')} htmlFor="bk-patient" required>
              <AsyncPatientCombobox
                id="bk-patient"
                required
                value={form.patientId}
                selectedLabel={selectedPatientLabel}
                onChange={(pid, patient) => {
                  setForm({ ...form, patientId: pid });
                  setSelectedPatientLabel(patient ? `${patient.patientCode} — ${patient.fullName}` : '');
                }}
                placeholder={t('appts.selectPatient')}
              />
            </FormField>

            <FormField label={t('appts.fieldDoctor')} htmlFor="bk-doctor" required>
              <Select
                id="bk-doctor"
                required
                value={form.doctorId}
                onChange={(e) => {
                  setForm({
                    ...form,
                    doctorId: e.target.value,
                    time: form.time.includes('T') ? '10:00' : form.time
                  });
                  setAvailableSlots([]);
                  setSlotsSearched(false);
                }}
              >
                <option value="">{t('appts.selectDoctor')}</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName} ({translateSpecialty(t, d.specialization)})
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label={t('appts.fieldDate')} htmlFor="bk-date" required>
              <Input
                id="bk-date"
                type="date"
                required
                value={form.date}
                onChange={(e) => {
                  setForm({
                    ...form,
                    date: e.target.value,
                    time: form.time.includes('T') ? '10:00' : form.time
                  });
                  setAvailableSlots([]);
                  setSlotsSearched(false);
                }}
              />
            </FormField>

            <FormField label={t('appts.fieldTime')} htmlFor="bk-time" required>
              <Input
                id="bk-time"
                type="time"
                required
                value={form.time.includes('T') ? parseUtc(form.time).toTimeString().slice(0, 5) : form.time}
                onChange={(e) => setForm({ ...form, time: e.target.value })}
              />
            </FormField>

            <FormField label={t('appts.fieldDuration')} htmlFor="bk-dur" required>
              <Select
                id="bk-dur"
                value={form.durationMinutes}
                onChange={(e) => {
                  setForm({
                    ...form,
                    durationMinutes: Number(e.target.value),
                    time: form.time.includes('T') ? '10:00' : form.time
                  });
                  setAvailableSlots([]);
                  setSlotsSearched(false);
                }}
              >
                {[15, 30, 45, 60, 90].map((m) => (
                  <option key={m} value={m}>
                    {t('common.minutesFull', { count: formatNumber(m) })}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label={t('appts.fieldChair')} htmlFor="bk-chair">
              <Select
                id="bk-chair"
                value={form.operatoryId}
                onChange={(e) => setForm({ ...form, operatoryId: e.target.value })}
              >
                <option value="">{t('appts.chairOptional')}</option>
                {operatories.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.roomCode} — {o.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label={t('appts.fieldVisitType')} htmlFor="bk-type" required>
              <Input
                id="bk-type"
                list="dental-services-datalist"
                required
                placeholder={t('appts.visitTypePlaceholder')}
                value={form.visitType}
                onChange={(e) => setForm({ ...form, visitType: e.target.value })}
              />
              <datalist id="dental-services-datalist">
                {DENTAL_SERVICES.map((svc) => (
                  <option key={svc} value={svc} />
                ))}
              </datalist>
            </FormField>

            <FormField label={t('appts.fieldNotes')} htmlFor="bk-notes">
              <Input
                id="bk-notes"
                maxLength={500}
                placeholder={t('appts.notesPlaceholder')}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </FormField>
          </div>

          <div className="pt-3 border-t border-porcelain-200 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="outline"
                size="xs"
                loading={loadingSlots}
                leftIcon={<Clock className="w-3.5 h-3.5" />}
                onClick={loadSlots}
                disabled={!form.doctorId || !form.date || loadingSlots}
              >
                {t('appts.findOpenSlots')}
              </Button>
              {slotsSearched && availableSlots.length === 0 && (
                <span className="text-xs font-medium text-caution-700">
                  {t('appts.noOpenSlots')}
                </span>
              )}
            </div>
            {availableSlots.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1">
                {availableSlots.map((slot) => (
                  <Button
                    key={slot.startAtUtc}
                    size="xs"
                    variant={form.time === slot.startAtUtc ? 'primary' : 'outline'}
                    onClick={() =>
                      setForm({
                        ...form,
                        time: slot.startAtUtc,
                        operatoryId: slot.suggestedOperatoryId
                          ? String(slot.suggestedOperatoryId)
                          : form.operatoryId
                      })
                    }
                  >
                    {formatTime(parseUtc(slot.startAtUtc))}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* ====================================================================
          RESCHEDULE APPOINTMENT MODAL
         ==================================================================== */}
      <Modal
        open={Boolean(rescheduling)}
        onClose={() => {
          if (!submitting) {
            setRescheduling(null);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={
          rescheduling
            ? t('appts.rescheduleModalTitle', { patient: rescheduling.patientName })
            : ''
        }
        description={t('appts.rescheduleModalDesc')}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setRescheduling(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="appts-reschedule-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('appts.btnSaveReschedule')}
            </Button>
          </>
        }
      >
        <form id="appts-reschedule-form" onSubmit={handleReschedule} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={t('appts.fieldDoctor')} htmlFor="rs-doc" required>
              <Select
                id="rs-doc"
                required
                value={rescheduleForm.doctorId}
                onChange={(e) => {
                  setRescheduleForm({ ...rescheduleForm, doctorId: e.target.value });
                  setRescheduleSlots([]);
                  setRescheduleSlotsSearched(false);
                }}
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label={t('appts.fieldChair')} htmlFor="rs-chair">
              <Select
                id="rs-chair"
                value={rescheduleForm.operatoryId}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, operatoryId: e.target.value })
                }
              >
                <option value="">{t('doctors.anyChair')}</option>
                {operatories.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.roomCode} — {o.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label={t('appts.fieldDate')} htmlFor="rs-date" required>
              <Input
                id="rs-date"
                type="date"
                required
                value={rescheduleForm.date}
                onChange={(e) => {
                  setRescheduleForm({
                    ...rescheduleForm,
                    date: e.target.value,
                    time: rescheduleForm.time.includes('T') ? '10:00' : rescheduleForm.time
                  });
                  setRescheduleSlots([]);
                  setRescheduleSlotsSearched(false);
                }}
              />
            </FormField>

            <FormField label={t('appts.fieldTime')} htmlFor="rs-time" required>
              <Input
                id="rs-time"
                type="time"
                required
                value={
                  rescheduleForm.time.includes('T')
                    ? parseUtc(rescheduleForm.time).toTimeString().slice(0, 5)
                    : rescheduleForm.time
                }
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, time: e.target.value })}
              />
            </FormField>

            <FormField label={t('appts.fieldDuration')} htmlFor="rs-dur" required>
              <Select
                id="rs-dur"
                value={rescheduleForm.durationMinutes}
                onChange={(e) => {
                  setRescheduleForm({
                    ...rescheduleForm,
                    durationMinutes: Number(e.target.value),
                    time: rescheduleForm.time.includes('T') ? '10:00' : rescheduleForm.time
                  });
                  setRescheduleSlots([]);
                  setRescheduleSlotsSearched(false);
                }}
              >
                {[15, 30, 45, 60, 90].map((m) => (
                  <option key={m} value={m}>
                    {t('common.minutesFull', { count: formatNumber(m) })}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label={t('appts.fieldVisitType')} htmlFor="rs-type" required>
              <Input
                id="rs-type"
                list="dental-services-datalist"
                required
                value={rescheduleForm.visitType}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, visitType: e.target.value })
                }
              />
            </FormField>

            <FormField label={t('appts.fieldNotes')} htmlFor="rs-notes">
              <Input
                id="rs-notes"
                maxLength={500}
                placeholder={t('appts.notesPlaceholder')}
                value={rescheduleForm.notes}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, notes: e.target.value })
                }
              />
            </FormField>
          </div>

          <div className="pt-3 border-t border-porcelain-200 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="outline"
                size="xs"
                loading={loadingRescheduleSlots}
                leftIcon={<Clock className="w-3.5 h-3.5" />}
                onClick={loadRescheduleSlots}
                disabled={!rescheduleForm.doctorId || !rescheduleForm.date || loadingRescheduleSlots}
              >
                {t('appts.findOpenSlots')}
              </Button>
              {rescheduleSlotsSearched && rescheduleSlots.length === 0 && (
                <span className="text-xs font-medium text-caution-700">
                  {t('appts.noOpenSlots')}
                </span>
              )}
            </div>
            {rescheduleSlots.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1">
                {rescheduleSlots.map((slot) => (
                  <Button
                    key={slot.startAtUtc}
                    size="xs"
                    variant={rescheduleForm.time === slot.startAtUtc ? 'primary' : 'outline'}
                    onClick={() =>
                      setRescheduleForm({
                        ...rescheduleForm,
                        time: slot.startAtUtc,
                        operatoryId: slot.suggestedOperatoryId
                          ? String(slot.suggestedOperatoryId)
                          : rescheduleForm.operatoryId
                      })
                    }
                  >
                    {formatTime(parseUtc(slot.startAtUtc))}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* ====================================================================
          APPOINTMENT DETAILS MODAL
         ==================================================================== */}
      <Modal
        open={Boolean(selectedAppt)}
        onClose={() => setSelectedAppt(null)}
        title={t('appts.detailsModalTitle')}
        description={t('appts.detailsModalDesc')}
        size="md"
        footer={
          selectedAppt && (
            <>
              <Button variant="outline" size="sm" onClick={() => setSelectedAppt(null)}>
                {t('common.close')}
              </Button>
              <Link to={`/patients/${selectedAppt.patientId}`}>
                <Button
                  variant="primary"
                  size="sm"
                  rightIcon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}
                >
                  {t('appts.detailsOpenChart')}
                </Button>
              </Link>
            </>
          )
        }
      >
        {selectedAppt && (
          <div className="space-y-4 text-sm">
            {canSeeAlerts && selectedAppt.patientHasMedicalAlerts && (
              <Alert variant="danger" title={t('safety.title')}>
                {t('appts.detailsPatientAlertBanner')}
              </Alert>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-porcelain-200">
              <div className="flex flex-wrap items-center gap-2">
                <CodePill code={selectedAppt.patientCode} />
                <span className="font-bold text-ink-950">{selectedAppt.patientName}</span>
              </div>
              <AppointmentStatusBadge status={selectedAppt.status} />
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                <dt className="text-ink-500">{t('appts.colDateTime')}</dt>
                <dd className="font-bold text-ink-950 mt-0.5 dcms-tabular">
                  {formatDateTime(parseUtc(selectedAppt.startAtUtc))} ·{' '}
                  {t('common.minutesShort', { count: formatNumber(selectedAppt.durationMinutes) })}
                </dd>
              </div>
              <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                <dt className="text-ink-500">{t('appts.colDoctorChair')}</dt>
                <dd className="font-bold text-ink-950 mt-0.5">
                  {selectedAppt.doctorName} ·{' '}
                  <span className="font-normal text-ink-700">
                    {selectedAppt.operatoryName ?? t('appts.unassignedChair')}
                  </span>
                </dd>
              </div>
              <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                <dt className="text-ink-500">{t('appts.colVisitType')}</dt>
                <dd className="font-semibold text-ink-950 mt-0.5">{translateService(t, selectedAppt.visitType)}</dd>
              </div>
              <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200">
                <dt className="text-ink-500">{t('patients.fieldPhone')}</dt>
                <dd dir="ltr" className="font-semibold text-ink-950 mt-0.5 dcms-tabular">
                  {selectedAppt.patientPhone}
                </dd>
              </div>
            </dl>

            <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200 text-xs space-y-1">
              <div className="font-semibold text-ink-700">{t('appts.detailsNotes')}</div>
              <div className="text-ink-700">
                {selectedAppt.notes || <span className="text-ink-400">{t('appts.detailsNoNotes')}</span>}
              </div>
            </div>

            {selectedAppt.cancellationReason && (
              <Alert
                variant="warning"
                title={
                  selectedAppt.status === 7
                    ? t('appts.detailsRejectReason')
                    : t('appts.detailsCancelReason')
                }
              >
                {selectedAppt.cancellationReason}
              </Alert>
            )}

            <div className="pt-2 border-t border-porcelain-200 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-ink-500 dcms-tabular">
              <div>
                <div className="font-semibold text-ink-700">{t('appts.detailsCreatedAt')}</div>
                <div>{formatDateTime(parseUtc(selectedAppt.createdAtUtc))}</div>
              </div>
              {selectedAppt.checkedInAtUtc && (
                <div>
                  <div className="font-semibold text-ink-700">{t('appts.detailsCheckedInAt')}</div>
                  <div>{formatDateTime(parseUtc(selectedAppt.checkedInAtUtc))}</div>
                </div>
              )}
              {selectedAppt.completedAtUtc && (
                <div>
                  <div className="font-semibold text-ink-700">{t('appts.detailsCompletedAt')}</div>
                  <div>{formatDateTime(parseUtc(selectedAppt.completedAtUtc))}</div>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ====================================================================
          AUDITED CANCEL APPOINTMENT MODAL
         ==================================================================== */}
      <ConfirmReasonModal
        open={cancellingId !== null}
        onClose={() => {
          if (!submitting) {
            setCancellingId(null);
            setModalError(null);
          }
        }}
        onConfirm={handleConfirmCancel}
        error={modalError}
        title={t('appts.cancelModalTitle')}
        description={t('appts.cancelModalDesc')}
        reasonLabel={t('appts.cancelReasonLabel')}
        reasonPlaceholder={t('appts.cancelReasonPlaceholder')}
        confirmLabel={t('appts.cancelConfirmBtn')}
        cancelLabel={t('appts.cancelKeepBtn')}
        submitting={submitting}
      />

      <ConfirmReasonModal
        open={rejectingId !== null}
        onClose={() => {
          if (!submitting) {
            setRejectingId(null);
            setModalError(null);
          }
        }}
        onConfirm={handleConfirmReject}
        error={modalError}
        title={t('appts.rejectModalTitle')}
        description={t('appts.rejectModalDesc')}
        reasonLabel={t('appts.rejectReasonLabel')}
        reasonPlaceholder={t('appts.rejectReasonPlaceholder')}
        confirmLabel={t('appts.rejectConfirmBtn')}
        cancelLabel={t('appts.cancelKeepBtn')}
        submitting={submitting}
      />
    </div>
  );
}
