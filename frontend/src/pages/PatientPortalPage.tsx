import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Calendar,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Pill,
  Printer,
  Save,
  Stethoscope,
  XCircle
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { FdiOdontogram } from '../components/FdiOdontogram';
import {
  Alert,
  AppointmentStatusBadge,
  Badge,
  Button,
  Card,
  CardHeader,
  CodePill,
  ConfirmReasonModal,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  MedicalSafetyBanner,
  Modal,
  PageHeader,
  Select,
  StatCard,
  TabBar,
  ToothBadge
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage, type TranslationKey } from '../i18n';
import type {
  Appointment,
  MedicalRecord,
  PagedResult,
  PatientDetail,
  Prescription,
  TreatmentPlan
} from '../types/api';
import {
  parseUtc,
  toLocalIsoDate,
  translateService as translateDentalService,
  translateSpecialty as translateDentalSpecialty,
  type OpenSlot
} from '../utils/clinical';

export function PatientDashboardPage() {
  const { user } = useAuth();
  const { t, formatDate, formatNumber, formatTime } = useLanguage();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [totalAppointmentsCount, setTotalAppointmentsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'upcoming' | 'history' | 'all'>('upcoming');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [cancellingAppt, setCancellingAppt] = useState<Appointment | null>(null);
  const [reschedulingAppt, setReschedulingAppt] = useState<Appointment | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlots, setRescheduleSlots] = useState<OpenSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<OpenSlot | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const slotAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.clearInterval(id);
      slotAbortRef.current?.abort();
    };
  }, []);

  const translateSpecialty = useCallback(
    (spec?: string) => translateDentalSpecialty(t, spec),
    [t]
  );

  const translateService = useCallback(
    (svc: string) => translateDentalService(t, svc),
    [t]
  );

  const loadAppointments = useCallback(
    (signal?: AbortSignal) => {
      setLoading(true);
      apiFetch<PagedResult<Appointment>>('/api/appointments?pageSize=100&sortDescending=true', {
        signal
      })
        .then((res) => {
          if (signal?.aborted) return;
          setAppointments(res.items);
          setTotalAppointmentsCount(res.totalCount);
          setNowMs(Date.now());
        })
        .catch((e) => {
          if (!signal?.aborted) {
            setError(e instanceof Error ? e.message : t('common.somethingWentWrong'));
          }
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [t]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAppointments(controller.signal);
    return () => controller.abort();
  }, [loadAppointments]);

  const upcomingAppts = useMemo(
    () =>
      appointments
        .filter((a) => (a.status === 1 || a.status === 2 || a.status === 3) && parseUtc(a.endAtUtc).getTime() >= nowMs - 3600000)
        .sort((a, b) => parseUtc(a.startAtUtc).getTime() - parseUtc(b.startAtUtc).getTime()),
    [appointments, nowMs]
  );

  const historyAppts = useMemo(
    () =>
      appointments.filter(
        (a) => a.status === 4 || a.status === 5 || a.status === 6 || a.status === 7 || parseUtc(a.endAtUtc).getTime() < nowMs - 3600000
      ),
    [appointments, nowMs]
  );

  const pendingCount = useMemo(() => upcomingAppts.filter((a) => a.status === 1).length, [upcomingAppts]);
  const confirmedCount = useMemo(() => upcomingAppts.filter((a) => a.status === 2).length, [upcomingAppts]);
  const completedCount = useMemo(() => appointments.filter((a) => a.status === 4).length, [appointments]);

  const visibleList = tab === 'upcoming' ? upcomingAppts : tab === 'history' ? historyAppts : appointments;

  const handleConfirmCancel = async (reason: string) => {
    if (!cancellingAppt || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/appointments/${cancellingAppt.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ newStatus: 5, cancellationReason: reason })
      });
      setCancellingAppt(null);
      setSuccessMsg(t('patientPortal.cancelSuccess'));
      loadAppointments();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('appts.cancelFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const fetchRescheduleSlots = useCallback(
    (doctorId: number, dateStr: string, duration: number) => {
      if (!dateStr) return;
      slotAbortRef.current?.abort();
      const controller = new AbortController();
      slotAbortRef.current = controller;
      setLoadingSlots(true);
      setSlotsError(null);
      setSelectedSlot(null);
      apiFetch<OpenSlot[]>(
        `/api/doctors/${doctorId}/availability?date=${encodeURIComponent(dateStr)}&durationMinutes=${duration}`,
        { signal: controller.signal }
      )
        .then((res) => {
          if (!controller.signal.aborted) setRescheduleSlots(res);
        })
        .catch((e) => {
          if (controller.signal.aborted) return;
          setRescheduleSlots([]);
          setSlotsError(e instanceof Error ? e.message : t('findDentist.slotsError'));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingSlots(false);
        });
    },
    [t]
  );

  const openReschedule = (appt: Appointment) => {
    const dt = parseUtc(appt.startAtUtc);
    const localDate = toLocalIsoDate(dt);
    setModalError(null);
    setReschedulingAppt(appt);
    setRescheduleDate(localDate);
    setSelectedSlot(null);
    fetchRescheduleSlots(appt.doctorId, localDate, appt.durationMinutes);
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedulingAppt || !selectedSlot || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/appointments/${reschedulingAppt.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          doctorId: reschedulingAppt.doctorId,
          operatoryId: selectedSlot.suggestedOperatoryId ?? reschedulingAppt.operatoryId ?? null,
          startAtUtc: selectedSlot.startAtUtc,
          durationMinutes: reschedulingAppt.durationMinutes,
          visitType: reschedulingAppt.visitType,
          notes: reschedulingAppt.notes,
          rowVersion: reschedulingAppt.rowVersion
        })
      });
      setReschedulingAppt(null);
      setSelectedSlot(null);
      setSuccessMsg(t('patientPortal.rescheduleSuccess'));
      loadAppointments();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('appts.rescheduleFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const todayIso = toLocalIsoDate(new Date());

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('patientPortal.title')}
        subtitle={t('patientPortal.subtitle', { name: user?.fullName ?? '' })}
        actions={
          <Link to="/find-dentist">
            <Button variant="primary" size="sm" leftIcon={<CalendarPlus className="w-4 h-4" />}>
              {t('patientPortal.bookNewBtn')}
            </Button>
          </Link>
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

      {/* Real KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label={t('patientPortal.kpiUpcoming')}
          value={formatNumber(upcomingAppts.length)}
          helper={t('patientPortal.kpiUpcomingHelper')}
          tone="clinical"
          icon={<Calendar className="w-5 h-5" />}
        />
        <StatCard
          label={t('patientPortal.kpiPending')}
          value={formatNumber(pendingCount)}
          helper={t('patientPortal.kpiPendingHelper')}
          tone="info"
          icon={<Clock className="w-5 h-5" />}
        />
        <StatCard
          label={t('patientPortal.kpiConfirmed')}
          value={formatNumber(confirmedCount)}
          helper={t('patientPortal.kpiConfirmedHelper')}
          tone="healthy"
          icon={<CheckCircle2 className="w-5 h-5" />}
        />
        <StatCard
          label={t('patientPortal.kpiCompleted')}
          value={formatNumber(completedCount)}
          helper={t('patientPortal.kpiCompletedHelper')}
          tone="warning"
          icon={<Stethoscope className="w-5 h-5" />}
        />
      </div>

      {/* Appointments Tabs & Cards */}
      <Card>
        <TabBar
          activeId={tab}
          onChange={setTab}
          tabs={[
            {
              id: 'upcoming',
              label: t('patientPortal.tabUpcoming'),
              count: upcomingAppts.length,
              icon: <Calendar className="w-4 h-4" />
            },
            {
              id: 'history',
              label: t('patientPortal.tabHistory'),
              count: historyAppts.length,
              icon: <ClipboardList className="w-4 h-4" />
            },
            {
              id: 'all',
              label: t('patientPortal.tabAll'),
              count: appointments.length,
              icon: <Clock className="w-4 h-4" />
            }
          ]}
        />

        <div className="mt-5">
          {totalAppointmentsCount > appointments.length && (
            <div className="mb-3">
              <Alert variant="info">
                {t('patientPortal.appointmentsOverflowHint', {
                  shown: formatNumber(appointments.length),
                  total: formatNumber(totalAppointmentsCount)
                })}
              </Alert>
            </div>
          )}
          {loading ? (
            <LoadingState label={t('common.loading')} />
          ) : visibleList.length === 0 ? (
            <EmptyState
              icon={<Calendar className="w-6 h-6" />}
              title={
                tab === 'history'
                  ? t('patientPortal.emptyHistoryTitle')
                  : t('patientPortal.emptyUpcomingTitle')
              }
              description={
                tab === 'history'
                  ? t('patientPortal.emptyHistoryDesc')
                  : t('patientPortal.emptyUpcomingDesc')
              }
              action={
                tab !== 'history' ? (
                  <Link to="/find-dentist">
                    <Button size="sm" variant="primary" leftIcon={<Stethoscope className="w-4 h-4" />}>
                      {t('patientPortal.bookNewBtn')}
                    </Button>
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <div className="divide-y divide-porcelain-200">
              {visibleList.map((appt) => {
                const startDt = parseUtc(appt.startAtUtc);
                const canModify = appt.status === 1 || appt.status === 2;
                return (
                  <div
                    key={appt.id}
                    className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="px-3 py-2 rounded-[10px] bg-porcelain-50 border border-porcelain-200 text-center shrink-0 min-w-[96px]">
                        <div className="text-xs font-bold text-ink-950 dcms-tabular">
                          {formatDate(startDt, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </div>
                        <div className="text-xs font-semibold text-clinical-700 dcms-tabular mt-0.5">
                          {formatTime(startDt)}
                        </div>
                        <div className="text-[11px] text-ink-500 dcms-tabular">
                          {t('common.minutesShort', { count: formatNumber(appt.durationMinutes) })}
                        </div>
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: appt.doctorColorHex || '#0F766E' }}
                          />
                          <span className="font-bold text-sm text-ink-950">{appt.doctorName}</span>
                          {appt.doctorSpecialization && (
                            <Badge variant="primary" size="xs">
                              {translateSpecialty(appt.doctorSpecialization)}
                            </Badge>
                          )}
                          <AppointmentStatusBadge status={appt.status} />
                        </div>

                        <div className="text-xs text-ink-700 flex flex-wrap items-center gap-2">
                          <span className="font-medium">{translateService(appt.visitType)}</span>
                          {appt.operatoryName && (
                            <>
                              <span>·</span>
                              <span className="text-ink-500">{appt.operatoryName}</span>
                            </>
                          )}
                        </div>

                        {appt.notes && (
                          <div className="text-xs text-ink-500">
                            <span className="font-semibold text-ink-700">
                              {t('patientPortal.notesLabel')}:{' '}
                            </span>
                            {appt.notes}
                          </div>
                        )}

                        {appt.cancellationReason && (
                          <div className="text-xs text-alert-700 bg-alert-50 border border-alert-200 rounded-[8px] px-2.5 py-1 inline-block">
                            <span className="font-semibold">
                              {appt.status === 7
                                ? t('appts.detailsRejectReason')
                                : t('appts.detailsCancelReason')}
                              :{' '}
                            </span>
                            {appt.cancellationReason}
                          </div>
                        )}
                      </div>
                    </div>

                    {canModify && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          size="xs"
                          variant="outline"
                          leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
                          onClick={() => openReschedule(appt)}
                        >
                          {t('patientPortal.rescheduleBtn')}
                        </Button>
                        <Button
                          size="xs"
                          variant="danger"
                          leftIcon={<XCircle className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setModalError(null);
                            setCancellingAppt(appt);
                          }}
                        >
                          {t('patientPortal.cancelBtn')}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Card>

      {/* Cancel Appointment Modal */}
      <ConfirmReasonModal
        open={Boolean(cancellingAppt)}
        onClose={() => {
          if (!submitting) {
            setCancellingAppt(null);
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

      {/* Reschedule Appointment Modal */}
      <Modal
        open={Boolean(reschedulingAppt)}
        onClose={() => {
          if (!submitting) {
            setReschedulingAppt(null);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={
          reschedulingAppt
            ? t('patientPortal.rescheduleModalTitle', { doctor: reschedulingAppt.doctorName })
            : ''
        }
        description={t('appts.rescheduleModalDesc')}
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReschedulingAppt(null)}
              disabled={submitting}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="patient-reschedule-form"
              variant="primary"
              size="sm"
              loading={submitting}
              disabled={!selectedSlot || submitting}
            >
              {t('appts.btnSaveReschedule')}
            </Button>
          </>
        }
      >
        {reschedulingAppt && (
          <form id="patient-reschedule-form" onSubmit={handleRescheduleSubmit} className="space-y-4">
            <Alert variant="info">
              {t('patientPortal.currentApptSummary', {
                date: formatDate(parseUtc(reschedulingAppt.startAtUtc)),
                time: formatTime(parseUtc(reschedulingAppt.startAtUtc)),
                service: translateService(reschedulingAppt.visitType)
              })}
            </Alert>
            <FormField label={t('appts.fieldDate')} htmlFor="resched-date" required>
              <Input
                id="resched-date"
                type="date"
                min={todayIso}
                value={rescheduleDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setRescheduleDate(val);
                  fetchRescheduleSlots(reschedulingAppt.doctorId, val, reschedulingAppt.durationMinutes);
                }}
                required
              />
            </FormField>

            <div className="space-y-2">
              <div className="text-xs font-bold text-ink-700">{t('findDentist.step2Slot')}</div>
              {loadingSlots ? (
                <div className="text-xs text-ink-500 py-3">{t('findDentist.loadingSlots')}</div>
              ) : slotsError ? (
                <Alert variant="danger">{slotsError}</Alert>
              ) : rescheduleSlots.length === 0 ? (
                <Alert variant="warning">{t('findDentist.noSlotsForDate')}</Alert>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                  {rescheduleSlots.map((slot) => {
                    const picked = selectedSlot?.startAtUtc === slot.startAtUtc;
                    return (
                      <button
                        key={slot.startAtUtc}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={`px-3 py-2 rounded-[9px] border text-xs font-semibold dcms-tabular cursor-pointer transition-colors ${
                          picked
                            ? 'bg-clinical-600 text-white border-clinical-700'
                            : 'bg-white text-ink-800 border-porcelain-200 hover:border-clinical-500'
                        }`}
                      >
                        {formatTime(parseUtc(slot.startAtUtc))}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function PatientRecordsPage() {
  const { user } = useAuth();
  const { t, formatCurrency, formatDate, formatNumber } = useLanguage();
  const patientId = user?.patientId;

  const [tab, setTab] = useState<'chart' | 'records' | 'plans' | 'prescriptions'>('chart');
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [plans, setPlans] = useState<TreatmentPlan[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [currency, setCurrency] = useState('EGP');
  const [printRx, setPrintRx] = useState<Prescription | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.allSettled([
      apiFetch<MedicalRecord[]>(`/api/patients/${patientId}/medical-records`, { signal: controller.signal }),
      apiFetch<PagedResult<TreatmentPlan>>(`/api/treatment-plans?patientId=${patientId}&pageSize=50`, { signal: controller.signal }),
      apiFetch<Prescription[]>(`/api/patients/${patientId}/prescriptions`, { signal: controller.signal }),
      apiFetch<{ currencyCode?: string }>('/api/clinic/settings', { signal: controller.signal })
    ])
      .then(([recsRes, plansRes, rxsRes, settingsRes]) => {
        if (controller.signal.aborted) return;
        const errors: string[] = [];
        if (recsRes.status === 'fulfilled') setRecords(recsRes.value);
        else errors.push(recsRes.reason instanceof Error ? recsRes.reason.message : t('common.loadFailed'));
        if (plansRes.status === 'fulfilled') setPlans(plansRes.value.items);
        else errors.push(plansRes.reason instanceof Error ? plansRes.reason.message : t('common.loadFailed'));
        if (rxsRes.status === 'fulfilled') setPrescriptions(rxsRes.value);
        else errors.push(rxsRes.reason instanceof Error ? rxsRes.reason.message : t('common.loadFailed'));
        if (settingsRes.status === 'fulfilled' && settingsRes.value.currencyCode) {
          setCurrency(settingsRes.value.currencyCode);
        }
        if (errors.length > 0) setError(errors[0]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [patientId, t]);

  if (!patientId) {
    return (
      <Card>
        <Alert variant="warning">{t('p360.unavailableTitle')}</Alert>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('patientPortal.recordsTitle')} subtitle={t('patientPortal.recordsSubtitle')} />

      {error && (
        <Alert variant="danger" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Card>
        <TabBar
          activeId={tab}
          onChange={setTab}
          tabs={[
            { id: 'chart', label: t('patientPortal.tabDentalChart'), icon: <Activity className="w-4 h-4" /> },
            {
              id: 'records',
              label: t('patientPortal.tabVisitRecords'),
              count: records.length,
              icon: <FileText className="w-4 h-4" />
            },
            {
              id: 'plans',
              label: t('patientPortal.tabTreatmentPlans'),
              count: plans.length,
              icon: <ClipboardList className="w-4 h-4" />
            },
            {
              id: 'prescriptions',
              label: t('patientPortal.tabPrescriptions'),
              count: prescriptions.length,
              icon: <Pill className="w-4 h-4" />
            }
          ]}
        />

        <div className="mt-5">
          {tab === 'chart' && <FdiOdontogram patientId={patientId} canEdit={false} currency={currency} />}

          {tab === 'records' &&
            (loading ? (
              <LoadingState />
            ) : records.length === 0 ? (
              <EmptyState
                icon={<FileText className="w-6 h-6" />}
                title={t('p360.recEmptyTitle')}
                description={t('p360.recEmptyDesc')}
              />
            ) : (
              <div className="space-y-4">
                {records.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-4 rounded-[12px] border border-porcelain-200 bg-porcelain-50/40 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="font-bold text-sm text-ink-950">{rec.chiefComplaint}</div>
                        <div className="text-xs text-ink-500">
                          {t('p360.recByDoctor', { doctor: rec.doctorName })} ·{' '}
                          {formatDate(parseUtc(rec.visitDateUtc))}
                        </div>
                      </div>
                      <Badge variant={rec.status === 2 ? 'success' : 'warning'} size="xs">
                        {rec.status === 2 ? t('p360.recStatusFinalized') : t('p360.recStatusDraft')}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-700 leading-relaxed whitespace-pre-line">
                      {rec.examinationFindings}
                    </p>
                    {rec.diagnoses.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {rec.diagnoses.map((d) => (
                          <div
                            key={d.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-white border border-porcelain-200 text-xs"
                          >
                            {d.toothNumber && <ToothBadge toothNumber={d.toothNumber} surfaces={d.surfaces} />}
                            <span className="text-ink-800">{d.description}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {rec.clinicalNotes && (
                      <div className="text-xs text-ink-600 border-t border-porcelain-200 pt-2">
                        {rec.clinicalNotes}
                      </div>
                    )}
                    {rec.addenda.length > 0 && (
                      <div className="space-y-1.5 border-t border-porcelain-200 pt-2">
                        {rec.addenda.map((ad) => (
                          <div key={ad.id} className="text-xs bg-white rounded-[8px] p-2.5 border border-porcelain-200">
                            <span className="font-semibold text-clinical-700">
                              {t('p360.recAddendumLabel', { doctor: ad.authorDoctorName })}:{' '}
                            </span>
                            <span className="text-ink-700">{ad.addendumNote}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}

          {tab === 'plans' &&
            (loading ? (
              <LoadingState />
            ) : plans.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="w-6 h-6" />}
                title={t('p360.planEmptyTitle')}
                description={t('p360.planEmptyDesc')}
              />
            ) : (
              <div className="space-y-4">
                {plans.map((plan) => (
                  <div
                    key={plan.id}
                    className="p-4 rounded-[12px] border border-porcelain-200 bg-porcelain-50/40 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <CodePill code={plan.planNumber} />
                        <span className="font-bold text-sm text-ink-950">{plan.title}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <Badge variant="primary" size="xs">
                          {t(`status.treatmentPlan.${plan.status}` as TranslationKey)}
                        </Badge>
                        <span className="font-bold text-ink-900 dcms-tabular">
                          {formatCurrency(plan.totalEstimatedAmount, currency)}
                        </span>
                      </div>
                    </div>
                    <div className="divide-y divide-porcelain-200 bg-white rounded-[10px] border border-porcelain-200">
                      {plan.items.map((item) => (
                        <div
                          key={item.id}
                          className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <CodePill code={item.procedureCode} />
                            <span className="font-semibold text-ink-900">{item.procedureNameSnapshot}</span>
                            {item.toothNumber && (
                              <ToothBadge toothNumber={item.toothNumber} surfaces={item.surfaces} />
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={item.status === 3 ? 'success' : 'neutral'} size="xs">
                              {t(`status.treatmentItem.${item.status}` as TranslationKey)}
                            </Badge>
                            <span className="font-semibold text-ink-900 dcms-tabular">
                              {formatCurrency(item.netPrice, currency)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'prescriptions' &&
            (loading ? (
              <LoadingState />
            ) : prescriptions.length === 0 ? (
              <EmptyState
                icon={<Pill className="w-6 h-6" />}
                title={t('p360.rxEmptyTitle')}
                description={t('p360.rxEmptyDesc')}
              />
            ) : (
              <div className="space-y-4">
                {prescriptions.map((rx) => (
                  <div
                    key={rx.id}
                    className="p-4 rounded-[12px] border border-porcelain-200 bg-porcelain-50/40 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <CodePill code={rx.prescriptionNumber} />
                        <span className="font-bold text-sm text-ink-950">{rx.doctorName}</span>
                        <span className="text-xs text-ink-500">
                          {formatDate(parseUtc(rx.issuedAtUtc))}
                        </span>
                      </div>
                      <Button
                        size="xs"
                        variant="outline"
                        leftIcon={<Printer className="w-3.5 h-3.5" />}
                        onClick={() => setPrintRx(rx)}
                      >
                        {t('patientPortal.printRx')}
                      </Button>
                    </div>
                    <div className="divide-y divide-porcelain-200 bg-white rounded-[10px] border border-porcelain-200">
                      {rx.items.map((item) => (
                        <div key={item.id} className="px-3 py-2.5 text-xs space-y-0.5">
                          <div className="font-bold text-ink-950">
                            {item.medicationName} · {item.dosage}
                          </div>
                          <div className="text-ink-600">
                            {t('p360.rxDurationSummary', {
                              frequency: item.frequency,
                              days: formatNumber(item.durationDays)
                            })}
                          </div>
                          {item.instructions && <div className="text-ink-500">{item.instructions}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}
        </div>
      </Card>

      {/* Printable Prescription Preview Modal */}
      <Modal
        open={Boolean(printRx)}
        onClose={() => setPrintRx(null)}
        printable
        title={printRx ? `${t('patientPortal.printRx')} — ${printRx.prescriptionNumber}` : ''}
        size="md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPrintRx(null)}>
              {t('common.close')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Printer className="w-4 h-4" />}
              onClick={() => window.print()}
            >
              {t('patientPortal.printRx')}
            </Button>
          </>
        }
      >
        {printRx && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap justify-between gap-2 pb-3 border-b border-porcelain-200">
              <div>
                <div className="font-bold text-ink-950">{t('app.name')}</div>
                <div className="text-xs text-ink-500">{printRx.doctorName} · {translateDentalSpecialty(t, printRx.doctorSpecialization)}</div>
              </div>
              <div className="text-end text-xs">
                <CodePill code={printRx.prescriptionNumber} />
                <div className="text-ink-500 mt-1">{formatDate(parseUtc(printRx.issuedAtUtc))}</div>
              </div>
            </div>
            <div className="space-y-2.5">
              {printRx.items.map((item) => (
                <div key={item.id} className="p-3 rounded-[9px] bg-porcelain-50 border border-porcelain-200">
                  <div className="font-bold text-ink-950">
                    {item.medicationName} ({item.dosage})
                  </div>
                  <div className="text-xs text-ink-600 mt-0.5">
                    {t('p360.rxDurationSummary', {
                      frequency: item.frequency,
                      days: formatNumber(item.durationDays)
                    })}
                  </div>
                  {item.instructions && <div className="text-xs text-ink-500 mt-1">{item.instructions}</div>}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function PatientProfileViewPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const patientId = user?.patientId;

  const [detail, setDetail] = useState<PatientDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    gender: '1',
    phone: '',
    alternatePhone: '',
    email: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: ''
  });

  useEffect(() => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    apiFetch<PatientDetail>(`/api/patients/${patientId}`, { signal: controller.signal })
      .then((p) => {
        if (controller.signal.aborted) return;
        setDetail(p);
        setForm({
          firstName: p.firstName,
          lastName: p.lastName,
          dateOfBirth: p.dateOfBirth,
          gender: String(p.gender),
          phone: p.phone,
          alternatePhone: p.alternatePhone ?? '',
          email: p.email ?? '',
          address: p.address ?? '',
          emergencyContactName: p.emergencyContactName ?? '',
          emergencyContactPhone: p.emergencyContactPhone ?? ''
        });
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : t('p360.loadFailed'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [patientId, t]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || !detail || submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const updated = await apiFetch<PatientDetail>(`/api/patients/${patientId}`, {
        method: 'PUT',
        body: JSON.stringify({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          dateOfBirth: form.dateOfBirth,
          gender: Number(form.gender),
          phone: form.phone.trim(),
          alternatePhone: form.alternatePhone.trim() || null,
          email: form.email.trim() || null,
          nationalId: detail.nationalId,
          address: form.address.trim() || null,
          emergencyContactName: form.emergencyContactName.trim() || null,
          emergencyContactPhone: form.emergencyContactPhone.trim() || null,
          allergies: detail.allergies,
          chronicConditions: detail.chronicConditions,
          medicalNotes: detail.medicalNotes,
          isActive: detail.isActive,
          rowVersion: detail.rowVersion
        })
      });
      setDetail(updated);
      setSuccessMsg(t('patientPortal.profileSaved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('p360.patientUpdateFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <LoadingState />
      </Card>
    );
  }

  if (!patientId) {
    return (
      <Card>
        <Alert variant="warning">{t('p360.unavailableTitle')}</Alert>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('patientPortal.profileTitle')}
        subtitle={t('patientPortal.profileSubtitle')}
        actions={detail ? <CodePill code={detail.patientCode} /> : undefined}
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

      {detail && detail.hasMedicalAlerts && (
        <MedicalSafetyBanner
          allergies={detail.allergies}
          chronicConditions={detail.chronicConditions}
        />
      )}

      <Card>
        <CardHeader
          title={t('p360.demographicsTitle')}
          subtitle={t('patientPortal.safetyReadOnlyNote')}
        />
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={t('patients.fieldFirstName')} htmlFor="mp-fn" required>
              <Input
                id="mp-fn"
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldLastName')} htmlFor="mp-ln" required>
              <Input
                id="mp-ln"
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldDob')} htmlFor="mp-dob" required>
              <Input
                id="mp-dob"
                type="date"
                max={toLocalIsoDate()}
                required
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldGender')} htmlFor="mp-gender" required>
              <Select
                id="mp-gender"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
              >
                <option value="1">{t('gender.1')}</option>
                <option value="2">{t('gender.2')}</option>
              </Select>
            </FormField>
            <FormField label={t('patients.fieldPhone')} htmlFor="mp-phone" required>
              <Input
                id="mp-phone"
                dir="ltr"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldEmail')} htmlFor="mp-email">
              <Input
                id="mp-email"
                dir="ltr"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldAddress')} htmlFor="mp-address" className="sm:col-span-2">
              <Input
                id="mp-address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </FormField>
            <FormField label={t('p360.fieldEmergencyContact')} htmlFor="mp-ec-name">
              <Input
                id="mp-ec-name"
                value={form.emergencyContactName}
                onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
              />
            </FormField>
            <FormField label={t('p360.fieldEmergencyPhone')} htmlFor="mp-ec-phone">
              <Input
                id="mp-ec-phone"
                type="tel"
                dir="ltr"
                value={form.emergencyContactPhone}
                onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
              />
            </FormField>
          </div>

          <div className="pt-2 flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={submitting}
              leftIcon={<Save className="w-4 h-4" />}
            >
              {t('patientPortal.profileSaveBtn')}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
