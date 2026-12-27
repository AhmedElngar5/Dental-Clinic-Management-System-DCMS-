import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  Users,
  XCircle
} from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  Alert,
  AppointmentStatusBadge,
  Badge,
  Button,
  Card,
  CardHeader,
  CodePill,
  ConfirmReasonModal,
  DataTableContainer,
  EmptyState,
  LoadingState,
  PageHeader,
  SegmentedControl,
  StatCard,
  Table,
  TableBody,
  TableCell,
  TableEmptyRow,
  TableHead,
  TableHeaderCell,
  TableRow
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage, type TranslationKey } from '../i18n';
import type {
  Appointment,
  DashboardSummary,
  Doctor,
  DoctorPerformance,
  PagedResult,
  RevenueReport
} from '../types/api';
import {
  DAY_KEYS,
  parseUtc,
  toLocalIsoDate,
  translateService,
  translateSpecialty,
  type OpenSlot
} from '../utils/clinical';

const PAYMENT_METHOD_KEYS: Record<number, TranslationKey> = {
  1: 'status.paymentMethod.1',
  2: 'status.paymentMethod.2',
  3: 'status.paymentMethod.3',
  4: 'status.paymentMethod.4',
  5: 'status.paymentMethod.5',
  6: 'status.paymentMethod.6'
};

export function DashboardPage() {
  const { user, hasRole } = useAuth();
  const { t, formatCurrency, formatDate, formatNumber, formatPercent, formatTime } = useLanguage();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [revenue, setRevenue] = useState<RevenueReport | null>(null);
  const [groupBy, setGroupBy] = useState<'month' | 'year'>('month');
  const [docPerf, setDocPerf] = useState<DoctorPerformance[]>([]);
  const [loadingDocPerf, setLoadingDocPerf] = useState(false);
  const [currency, setCurrency] = useState('EGP');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Doctor Daily Command Center & Receptionist Front-Desk Patient Care state
  const isDoctorWorkspace = hasRole('Doctor') && !hasRole('Admin') && Boolean(user?.doctorId);
  const isReceptionWorkspace = hasRole('Receptionist') && !hasRole('Admin') && !hasRole('Doctor');
  const [queueMode, setQueueMode] = useState<'today' | 'upcoming'>('today');
  const [todayQueue, setTodayQueue] = useState<Appointment[]>([]);
  const [upcomingQueue, setUpcomingQueue] = useState<Appointment[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [revenueError, setRevenueError] = useState<string | null>(null);
  const [docPerfError, setDocPerfError] = useState<string | null>(null);
  const [myDoctor, setMyDoctor] = useState<Doctor | null>(null);
  const [todaySlots, setTodaySlots] = useState<OpenSlot[]>([]);
  const [rejectingApptId, setRejectingApptId] = useState<number | null>(null);
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [busyApptIds, setBusyApptIds] = useState<Set<number>>(() => new Set());
  const queueInitializedRef = useRef(false);
  const queueAbortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      queueAbortRef.current?.abort();
    };
  }, []);

  const canSeeRevenue = hasRole('Admin', 'Accountant');
  const canSeeDocPerf = hasRole('Admin', 'Doctor');
  const isAdmin = hasRole('Admin');

  const loadRoleQueueData = useCallback(() => {
    if (!isDoctorWorkspace && !isReceptionWorkspace) return;
    queueAbortRef.current?.abort();
    const controller = new AbortController();
    queueAbortRef.current = controller;
    setLoadingQueue(true);
    setQueueError(null);

    const localDate = toLocalIsoDate(new Date());
    const todayStartIso = new Date(`${localDate}T00:00:00.000`).toISOString();
    const todayEndIso = new Date(`${localDate}T23:59:59.999`).toISOString();

    if (isDoctorWorkspace && user?.doctorId) {
      Promise.all([
        apiFetch<PagedResult<Appointment>>(
          `/api/appointments?doctorId=${user.doctorId}&fromUtc=${encodeURIComponent(
            todayStartIso
          )}&toUtc=${encodeURIComponent(todayEndIso)}&pageSize=100`,
          { signal: controller.signal }
        ),
        apiFetch<PagedResult<Appointment>>(
          `/api/appointments?doctorId=${user.doctorId}&fromUtc=${encodeURIComponent(
            todayStartIso
          )}&pageSize=100`,
          { signal: controller.signal }
        ),
        apiFetch<Doctor>(`/api/doctors/${user.doctorId}`, { signal: controller.signal }),
        apiFetch<OpenSlot[]>(
          `/api/doctors/${user.doctorId}/availability?date=${localDate}&durationMinutes=30`,
          { signal: controller.signal }
        )
      ])
        .then(([todayRes, upRes, docProfile, slots]) => {
          if (controller.signal.aborted || !isMountedRef.current) return;
          const activeUpcoming = upRes.items.filter((a) => a.status <= 3);
          setTodayQueue(todayRes.items);
          setUpcomingQueue(activeUpcoming);
          setMyDoctor(docProfile);
          setTodaySlots(slots);
          if (!queueInitializedRef.current) {
            queueInitializedRef.current = true;
            if (todayRes.items.length === 0 && activeUpcoming.length > 0) {
              setQueueMode('upcoming');
            }
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted && isMountedRef.current) {
            setQueueError(e instanceof Error ? e.message : t('common.loadFailed'));
          }
        })
        .finally(() => {
          if (!controller.signal.aborted && isMountedRef.current) {
            setLoadingQueue(false);
          }
        });
      return;
    }

    if (isReceptionWorkspace) {
      Promise.all([
        apiFetch<PagedResult<Appointment>>(
          `/api/appointments?fromUtc=${encodeURIComponent(
            todayStartIso
          )}&toUtc=${encodeURIComponent(todayEndIso)}&pageSize=100`,
          { signal: controller.signal }
        ),
        apiFetch<PagedResult<Appointment>>(
          `/api/appointments?fromUtc=${encodeURIComponent(todayStartIso)}&pageSize=100`,
          { signal: controller.signal }
        )
      ])
        .then(([todayRes, upRes]) => {
          if (controller.signal.aborted || !isMountedRef.current) return;
          const activeUpcoming = upRes.items.filter((a) => a.status <= 3);
          setTodayQueue(todayRes.items);
          setUpcomingQueue(activeUpcoming);
          if (!queueInitializedRef.current) {
            queueInitializedRef.current = true;
            if (todayRes.items.length === 0 && activeUpcoming.length > 0) {
              setQueueMode('upcoming');
            }
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted && isMountedRef.current) {
            setQueueError(e instanceof Error ? e.message : t('common.loadFailed'));
          }
        })
        .finally(() => {
          if (!controller.signal.aborted && isMountedRef.current) {
            setLoadingQueue(false);
          }
        });
    }
  }, [isDoctorWorkspace, isReceptionWorkspace, user?.doctorId, t]);

  useEffect(() => {
    let active = true;
    apiFetch<{ currencyCode?: string }>('/api/clinic/settings')
      .then((s) => active && s.currencyCode && setCurrency(s.currencyCode))
      .catch(() => {});

    apiFetch<DashboardSummary>('/api/reports/dashboard')
      .then((d) => active && setSummary(d))
      .catch((e) => active && setError(e.message));

    if (canSeeDocPerf) {
      setLoadingDocPerf(true);
      setDocPerfError(null);
      apiFetch<DoctorPerformance[]>('/api/reports/doctors')
        .then((dp) => active && setDocPerf(dp))
        .catch((e) => active && setDocPerfError(e instanceof Error ? e.message : t('common.loadFailed')))
        .finally(() => active && setLoadingDocPerf(false));
    }

    return () => {
      active = false;
    };
  }, [canSeeDocPerf, t]);

  useEffect(() => {
    loadRoleQueueData();
  }, [loadRoleQueueData]);

  useEffect(() => {
    let active = true;
    if (canSeeRevenue) {
      setRevenueError(null);
      apiFetch<RevenueReport>(`/api/reports/revenue?groupBy=${groupBy}`)
        .then((r) => active && setRevenue(r))
        .catch((e) => active && setRevenueError(e instanceof Error ? e.message : t('common.loadFailed')));
    }
    return () => {
      active = false;
    };
  }, [canSeeRevenue, groupBy, t]);

  const handleDoctorQueueStatus = async (appointmentId: number, newStatus: number) => {
    if (busyApptIds.has(appointmentId)) return;
    setError(null);
    setSuccessMsg(null);
    setBusyApptIds((prev) => new Set(prev).add(appointmentId));
    try {
      await apiFetch(`/api/appointments/${appointmentId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ newStatus, cancellationReason: null })
      });
      if (!isMountedRef.current) return;
      setSuccessMsg(t('appts.statusUpdatedSuccess'));
      loadRoleQueueData();
      apiFetch<DashboardSummary>('/api/reports/dashboard')
        .then((s) => isMountedRef.current && setSummary(s))
        .catch(() => {});
    } catch (err) {
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : t('appts.statusFailed'));
      }
    } finally {
      if (isMountedRef.current) {
        setBusyApptIds((prev) => {
          const next = new Set(prev);
          next.delete(appointmentId);
          return next;
        });
      }
    }
  };

  const handleConfirmDoctorReject = async (reason: string) => {
    if (!rejectingApptId || rejectSubmitting) return;
    setError(null);
    setRejectError(null);
    setSuccessMsg(null);
    setRejectSubmitting(true);
    try {
      await apiFetch(`/api/appointments/${rejectingApptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ newStatus: 7, cancellationReason: reason })
      });
      setRejectingApptId(null);
      setSuccessMsg(t('appts.rejectedSuccess'));
      loadRoleQueueData();
      apiFetch<DashboardSummary>('/api/reports/dashboard').then(setSummary).catch(() => {});
    } catch (err) {
      setRejectError(err instanceof Error ? err.message : t('appts.statusFailed'));
    } finally {
      setRejectSubmitting(false);
    }
  };

  const collectionRate =
    revenue && revenue.totalBilled > 0
      ? (revenue.totalCollected / revenue.totalBilled) * 100
      : null;

  const breakdownItems = summary
    ? [
        {
          status: 1,
          label: t('status.appointment.1'),
          val: summary.todayScheduledCount,
          cls: 'bg-enamel-50 border-enamel-200 text-enamel-700 hover:border-blue-400'
        },
        {
          status: 2,
          label: t('status.appointment.2'),
          val: summary.todayConfirmedCount,
          cls: 'bg-endo-50 border-endo-200 text-endo-700 hover:border-violet-400'
        },
        {
          status: 3,
          label: t('status.appointment.3'),
          val: summary.todayCheckedInCount,
          cls: 'bg-caution-50 border-caution-200 text-caution-700 hover:border-amber-400'
        },
        {
          status: 4,
          label: t('status.appointment.4'),
          val: summary.todayCompletedCount,
          cls: 'bg-healthy-50 border-healthy-200 text-healthy-700 hover:border-emerald-400'
        },
        {
          status: 5,
          label: t('status.appointment.5'),
          val: summary.todayCancelledCount,
          cls: 'bg-porcelain-100 border-porcelain-200 text-ink-700 hover:border-ink-400'
        },
        {
          status: 6,
          label: t('status.appointment.6'),
          val: summary.todayNoShowCount,
          cls: 'bg-alert-50 border-alert-200 text-alert-700 hover:border-alert-600'
        }
      ]
    : [];

  const activeQueue = queueMode === 'today' ? todayQueue : upcomingQueue;

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          isDoctorWorkspace
            ? t('docDash.title')
            : isReceptionWorkspace
            ? t('desk.title')
            : t('dash.title')
        }
        subtitle={t(
          isDoctorWorkspace
            ? 'docDash.subtitle'
            : isReceptionWorkspace
            ? 'desk.subtitle'
            : 'dash.subtitle',
          {
            name: user?.fullName ?? ''
          }
        )}
        actions={
          <>
            {isReceptionWorkspace ? (
              <Link to="/appointments?book=1">
                <Button variant="primary" size="sm" leftIcon={<Calendar className="w-4 h-4" />}>
                  {t('desk.actionBookAppt')}
                </Button>
              </Link>
            ) : (
              <Link to="/appointments">
                <Button variant="primary" size="sm" leftIcon={<Calendar className="w-4 h-4" />}>
                  {isDoctorWorkspace ? t('docDash.viewFullSchedule') : t('dash.viewSchedule')}
                </Button>
              </Link>
            )}
            <Link to="/patients">
              <Button variant="outline" size="sm" leftIcon={<Users className="w-4 h-4" />}>
                {t('dash.quickManagePatients')}
              </Button>
            </Link>
            {isReceptionWorkspace && (
              <Link to="/doctors">
                <Button variant="secondary" size="sm" leftIcon={<Stethoscope className="w-4 h-4" />}>
                  {t('desk.actionFindDoctor')}
                </Button>
              </Link>
            )}
            {isDoctorWorkspace && (
              <Link to="/doctors">
                <Button variant="secondary" size="sm" leftIcon={<Stethoscope className="w-4 h-4" />}>
                  {t('docDash.manageMyProfile')}
                </Button>
              </Link>
            )}
            {isAdmin && (
              <Link to="/admin">
                <Button variant="secondary" size="sm" leftIcon={<ShieldCheck className="w-4 h-4" />}>
                  {t('dash.quickManageUsers')}
                </Button>
              </Link>
            )}
          </>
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

      {!summary && !error && (
        <Card>
          <LoadingState label={t('dash.loading')} />
        </Card>
      )}

      {summary && (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            {summary.totalPatients !== null && (
              <StatCard
                label={t('dash.kpiPatients')}
                value={formatNumber(summary.totalPatients)}
                helper={t('dash.kpiPatientsHelper', {
                  count: formatNumber(summary.newPatientsThisMonth ?? 0)
                })}
                tone="clinical"
                icon={<Users className="w-5 h-5" />}
              />
            )}
            <StatCard
              label={t('dash.kpiTodayAppointments')}
              value={formatNumber(summary.todayTotalAppointments)}
              helper={t('dash.kpiTodayHelper', {
                checkedIn: formatNumber(summary.todayCheckedInCount),
                completed: formatNumber(summary.todayCompletedCount)
              })}
              tone="info"
              icon={<Calendar className="w-5 h-5" />}
            />
            {summary.monthlyCollectedRevenue !== null && (
              <StatCard
                label={t('dash.kpiMonthlyCollected')}
                value={formatCurrency(summary.monthlyCollectedRevenue, currency)}
                helper={t('dash.kpiMonthlyBilled', {
                  amount: formatCurrency(summary.monthlyBilledRevenue ?? 0, currency)
                })}
                tone="healthy"
                icon={<CreditCard className="w-5 h-5" />}
              />
            )}
            {summary.totalOutstandingBalance !== null && (
              <StatCard
                label={t('dash.kpiOutstanding')}
                value={formatCurrency(summary.totalOutstandingBalance, currency)}
                helper={t('dash.kpiOutstandingHelper')}
                tone="warning"
                icon={<AlertTriangle className="w-5 h-5" />}
              />
            )}
            {isDoctorWorkspace && summary.monthlyCollectedRevenue === null && (
              <StatCard
                label={t('docDash.kpiUpcomingVisits')}
                value={formatNumber(upcomingQueue.length)}
                helper={t('docDash.kpiUpcomingHelper')}
                tone="healthy"
                icon={<Stethoscope className="w-5 h-5" />}
              />
            )}
            {isDoctorWorkspace && summary.totalOutstandingBalance === null && (
              <StatCard
                label={t('docDash.kpiOpenSlots')}
                value={formatNumber(todaySlots.length)}
                helper={t('docDash.kpiOpenSlotsHelper')}
                tone="warning"
                icon={<Clock className="w-5 h-5" />}
              />
            )}
            {isReceptionWorkspace && summary.monthlyCollectedRevenue === null && (
              <StatCard
                label={t('desk.kpiWaiting')}
                value={formatNumber(summary.todayScheduledCount + summary.todayConfirmedCount)}
                helper={t('desk.kpiWaitingHelper')}
                tone="healthy"
                icon={<Clock className="w-5 h-5" />}
              />
            )}
            {isReceptionWorkspace && summary.totalOutstandingBalance === null && (
              <StatCard
                label={t('desk.kpiCheckedIn')}
                value={formatNumber(summary.todayCheckedInCount)}
                helper={t('desk.kpiCheckedInHelper')}
                tone="warning"
                icon={<CheckCircle2 className="w-5 h-5" />}
              />
            )}
          </div>

          {/* Front-Desk Receptionist Patient Arrivals & Patient Journey Shortcuts */}
          {isReceptionWorkspace && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <Card className="lg:col-span-8">
                <CardHeader
                  title={t('desk.queueTitle')}
                  subtitle={
                    queueMode === 'today'
                      ? t('desk.queueSubtitleToday')
                      : t('desk.queueSubtitleUpcoming')
                  }
                  action={
                    <SegmentedControl
                      ariaLabel={t('desk.queueTitle')}
                      size="xs"
                      value={queueMode}
                      onChange={setQueueMode}
                      options={[
                        { id: 'today', label: `${t('docDash.todayMode')} (${formatNumber(todayQueue.length)})` },
                        { id: 'upcoming', label: `${t('docDash.upcomingMode')} (${formatNumber(upcomingQueue.length)})` }
                      ]}
                    />
                  }
                />

                {queueError ? (
                  <Alert variant="danger">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{queueError}</span>
                      <Button size="xs" variant="outline" onClick={loadRoleQueueData}>
                        {t('common.retry')}
                      </Button>
                    </div>
                  </Alert>
                ) : loadingQueue ? (
                  <LoadingState />
                ) : activeQueue.length === 0 ? (
                  <EmptyState
                    icon={<Calendar className="w-5 h-5" />}
                    title={t('desk.queueEmptyTitle')}
                    description={t('desk.queueEmptyDesc')}
                    action={
                      <Link to="/appointments?book=1">
                        <Button size="sm" variant="primary">
                          {t('desk.actionBookAppt')}
                        </Button>
                      </Link>
                    }
                  />
                ) : (
                  <div className="divide-y divide-porcelain-200">
                    {activeQueue.map((appt) => {
                      const startDt = parseUtc(appt.startAtUtc);
                      return (
                        <div
                          key={appt.id}
                          className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="px-2.5 py-1.5 rounded-[9px] bg-porcelain-50 border border-porcelain-200 text-center shrink-0 min-w-[74px]">
                              <div className="text-xs font-bold text-ink-950 dcms-tabular">
                                {formatTime(startDt)}
                              </div>
                              <div className="text-[11px] text-ink-500 dcms-tabular">
                                {queueMode === 'upcoming'
                                  ? formatDate(startDt, { month: 'short', day: 'numeric' })
                                  : t('common.minutesShort', {
                                      count: formatNumber(appt.durationMinutes)
                                    })}
                              </div>
                            </div>

                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Link
                                  to={`/patients/${appt.patientId}`}
                                  className="font-bold text-sm text-clinical-700 hover:underline"
                                >
                                  {appt.patientName}
                                </Link>
                                <CodePill code={appt.patientCode} />
                                {appt.patientHasMedicalAlerts && (
                                  <Badge
                                    variant="danger"
                                    size="xs"
                                    icon={<ShieldAlert className="w-3 h-3" />}
                                  >
                                    {t('safety.medicalAlert')}
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-ink-500 flex flex-wrap items-center gap-2">
                                <span className="font-medium text-ink-700">{appt.doctorName}</span>
                                <span>·</span>
                                <span>{translateService(t, appt.visitType)}</span>
                                <span>·</span>
                                <span>{appt.operatoryName ?? t('appts.unassignedChair')}</span>
                                <AppointmentStatusBadge status={appt.status} />
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {appt.status === 1 && (
                              <Button
                                size="xs"
                                variant="secondary"
                                disabled={busyApptIds.has(appt.id)}
                                onClick={() => void handleDoctorQueueStatus(appt.id, 2)}
                              >
                                {t('appts.actionConfirm')}
                              </Button>
                            )}
                            {(appt.status === 1 || appt.status === 2) && (
                              <Button
                                size="xs"
                                variant="warning"
                                disabled={busyApptIds.has(appt.id)}
                                onClick={() => void handleDoctorQueueStatus(appt.id, 3)}
                              >
                                {t('appts.actionCheckIn')}
                              </Button>
                            )}
                            <Link to={`/patients/${appt.patientId}`}>
                              <Button
                                size="xs"
                                variant="outline"
                                rightIcon={<ArrowRight className="w-3 h-3 rtl:rotate-180" />}
                              >
                                {t('desk.openProfile')}
                              </Button>
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card className="lg:col-span-4 space-y-4">
                <CardHeader
                  title={t('desk.quickActionsTitle')}
                  subtitle={t('desk.quickActionsSubtitle')}
                />
                <div className="space-y-2.5">
                  <Link to="/appointments?book=1" className="block">
                    <Button
                      variant="primary"
                      size="md"
                      fullWidth
                      leftIcon={<Calendar className="w-4 h-4" />}
                    >
                      {t('desk.actionBookAppt')}
                    </Button>
                  </Link>
                  <Link to="/doctors" className="block">
                    <Button
                      variant="outline"
                      size="md"
                      fullWidth
                      leftIcon={<Stethoscope className="w-4 h-4" />}
                    >
                      {t('desk.actionFindDoctor')}
                    </Button>
                  </Link>
                  <Link to="/patients" className="block">
                    <Button
                      variant="outline"
                      size="md"
                      fullWidth
                      leftIcon={<Users className="w-4 h-4" />}
                    >
                      {t('desk.actionRegisterPatient')}
                    </Button>
                  </Link>
                </div>
              </Card>
            </div>
          )}

          {/* Doctor Daily Clinical Command Center (Chair Queue + My Shift & Availability) */}
          {isDoctorWorkspace && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <Card className="lg:col-span-8">
                <CardHeader
                  title={t('docDash.queueTitle')}
                  subtitle={
                    queueMode === 'today'
                      ? t('docDash.queueSubtitleToday')
                      : t('docDash.queueSubtitleUpcoming')
                  }
                  action={
                    <SegmentedControl
                      ariaLabel={t('docDash.queueTitle')}
                      size="xs"
                      value={queueMode}
                      onChange={setQueueMode}
                      options={[
                        { id: 'today', label: `${t('docDash.todayMode')} (${formatNumber(todayQueue.length)})` },
                        { id: 'upcoming', label: `${t('docDash.upcomingMode')} (${formatNumber(upcomingQueue.length)})` }
                      ]}
                    />
                  }
                />

                {queueError ? (
                  <Alert variant="danger">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{queueError}</span>
                      <Button size="xs" variant="outline" onClick={loadRoleQueueData}>
                        {t('common.retry')}
                      </Button>
                    </div>
                  </Alert>
                ) : loadingQueue ? (
                  <LoadingState />
                ) : activeQueue.length === 0 ? (
                  <EmptyState
                    icon={<Calendar className="w-5 h-5" />}
                    title={t('docDash.queueEmptyTitle')}
                    description={t('docDash.queueEmptyDesc')}
                  />
                ) : (
                  <div className="divide-y divide-porcelain-200">
                    {activeQueue.map((appt) => {
                      const startDt = parseUtc(appt.startAtUtc);
                      return (
                        <div
                          key={appt.id}
                          className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="px-2.5 py-1.5 rounded-[9px] bg-porcelain-50 border border-porcelain-200 text-center shrink-0 min-w-[74px]">
                              <div className="text-xs font-bold text-ink-950 dcms-tabular">
                                {formatTime(startDt)}
                              </div>
                              <div className="text-[11px] text-ink-500 dcms-tabular">
                                {queueMode === 'upcoming'
                                  ? formatDate(startDt, { month: 'short', day: 'numeric' })
                                  : t('common.minutesShort', {
                                      count: formatNumber(appt.durationMinutes)
                                    })}
                              </div>
                            </div>

                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Link
                                  to={`/patients/${appt.patientId}`}
                                  className="font-bold text-sm text-clinical-700 hover:underline"
                                >
                                  {appt.patientName}
                                </Link>
                                <CodePill code={appt.patientCode} />
                                {appt.patientHasMedicalAlerts && (
                                  <Badge
                                    variant="danger"
                                    size="xs"
                                    icon={<ShieldAlert className="w-3 h-3" />}
                                  >
                                    {t('safety.medicalAlert')}
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-ink-500 flex flex-wrap items-center gap-2">
                                <span>{translateService(t, appt.visitType)}</span>
                                <span>·</span>
                                <span>{appt.operatoryName ?? t('appts.unassignedChair')}</span>
                                <AppointmentStatusBadge status={appt.status} />
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {appt.status === 1 && (
                              <Button
                                size="xs"
                                variant="secondary"
                                disabled={busyApptIds.has(appt.id)}
                                leftIcon={<Check className="w-3 h-3" />}
                                onClick={() => void handleDoctorQueueStatus(appt.id, 2)}
                              >
                                {t('appts.actionConfirm')}
                              </Button>
                            )}
                            {appt.status === 2 && (
                              <Button
                                size="xs"
                                variant="warning"
                                disabled={busyApptIds.has(appt.id)}
                                onClick={() => void handleDoctorQueueStatus(appt.id, 3)}
                              >
                                {t('appts.actionCheckIn')}
                              </Button>
                            )}
                            {appt.status === 3 && (
                              <Button
                                size="xs"
                                variant="success"
                                disabled={busyApptIds.has(appt.id)}
                                leftIcon={<Check className="w-3 h-3" />}
                                onClick={() => void handleDoctorQueueStatus(appt.id, 4)}
                              >
                                {t('appts.actionComplete')}
                              </Button>
                            )}
                            {(appt.status === 1 || appt.status === 2) && (
                              <>
                                <Button
                                  size="xs"
                                  variant="danger"
                                  disabled={busyApptIds.has(appt.id)}
                                  leftIcon={<XCircle className="w-3 h-3" />}
                                  onClick={() => setRejectingApptId(appt.id)}
                                >
                                  {t('appts.actionReject')}
                                </Button>
                                <Button
                                  size="xs"
                                  variant="outline"
                                  disabled={busyApptIds.has(appt.id)}
                                  onClick={() => void handleDoctorQueueStatus(appt.id, 6)}
                                >
                                  {t('appts.actionNoShow')}
                                </Button>
                              </>
                            )}
                            <Link to={`/patients/${appt.patientId}`}>
                              <Button
                                size="xs"
                                variant="secondary"
                                rightIcon={<ArrowRight className="w-3 h-3 rtl:rotate-180" />}
                              >
                                {t('docDash.openChart')}
                              </Button>
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card className="lg:col-span-4 space-y-4">
                <CardHeader
                  title={t('docDash.myShiftTitle')}
                  subtitle={t('docDash.myShiftSubtitle')}
                />

                {myDoctor && (
                  <div className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200 flex items-start justify-between gap-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-ink-950 leading-snug break-words">
                        {translateSpecialty(t, myDoctor.specialization)}
                      </div>
                      <div className="text-ink-500 mt-1 dcms-tabular">
                        {formatCurrency(myDoctor.consultationFee, currency)}
                      </div>
                    </div>
                    <CodePill code={myDoctor.doctorCode} className="shrink-0" />
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-ink-700 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-clinical-600" />
                      <span>
                        {todaySlots.length > 0
                          ? t('docDash.openSlotsToday', { count: formatNumber(todaySlots.length) })
                          : t('docDash.noOpenSlotsToday')}
                      </span>
                    </span>
                  </div>
                  {todaySlots.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {todaySlots.slice(0, 8).map((slot) => (
                        <Badge key={slot.startAtUtc} variant="primary" size="xs" className="dcms-tabular">
                          {formatTime(parseUtc(slot.startAtUtc))}
                        </Badge>
                      ))}
                      {todaySlots.length > 8 && (
                        <Badge variant="neutral" size="xs" className="dcms-tabular">
                          +{formatNumber(todaySlots.length - 8)}
                        </Badge>
                      )}
                    </div>
                  )}
                </div>

                {myDoctor && myDoctor.schedules.length > 0 && (
                  <div className="pt-3 border-t border-porcelain-200 space-y-1.5">
                    <div className="text-xs font-bold text-ink-700">{t('doctors.weeklySchedule')}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {myDoctor.schedules.map((s) => (
                        <div
                          key={s.id}
                          className="px-2.5 py-1.5 rounded-[8px] border border-porcelain-200 bg-white text-xs"
                        >
                          <div className="font-bold text-ink-900">
                            {DAY_KEYS[s.dayOfWeek] ? t(DAY_KEYS[s.dayOfWeek]) : s.dayOfWeek}
                          </div>
                          <div className="text-[11px] text-ink-500 dcms-tabular">
                            <span dir="ltr" className="inline-block">
                              {s.startTime.slice(0, 5)} – {s.endTime.slice(0, 5)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-porcelain-200">
                  <Link to="/doctors">
                    <Button variant="outline" size="xs" fullWidth>
                      {t('docDash.manageMyProfile')}
                    </Button>
                  </Link>
                </div>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader
              title={t('dash.breakdownTitle')}
              subtitle={t('dash.breakdownSubtitle')}
              action={
                <Link
                  to="/appointments"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-clinical-700 hover:text-clinical-800"
                >
                  <span>{t('dash.viewSchedule')}</span>
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </Link>
              }
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {breakdownItems.map((item) => (
                <Link
                  key={item.status}
                  to={`/appointments?status=${item.status}`}
                  className={`rounded-[11px] border p-3.5 text-center transition-colors ${item.cls}`}
                >
                  <div className="text-2xl font-bold dcms-tabular leading-tight">
                    {formatNumber(item.val)}
                  </div>
                  <div className="text-xs font-semibold mt-1 truncate">{item.label}</div>
                </Link>
              ))}
            </div>
          </Card>
        </>
      )}

      {revenueError && (
        <Alert variant="danger" dismissible onDismiss={() => setRevenueError(null)}>
          {revenueError}
        </Alert>
      )}

      {revenue && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader
              title={t('dash.revenueTitle')}
              subtitle={
                groupBy === 'month'
                  ? t('dash.revenueSubtitleMonthly')
                  : t('dash.revenueSubtitleYearly')
              }
              action={
                <div className="flex items-center gap-1.5">
                  {collectionRate !== null && (
                    <Badge variant="success" size="xs" icon={<TrendingUp className="w-3 h-3" />}>
                      {t('dash.collectionRate')}: {formatPercent(collectionRate)}
                    </Badge>
                  )}
                  <SegmentedControl
                    ariaLabel={t('dash.revenueTitle')}
                    size="xs"
                    value={groupBy}
                    onChange={setGroupBy}
                    options={[
                      { id: 'month', label: t('dash.groupMonthly') },
                      { id: 'year', label: t('dash.groupYearly') }
                    ]}
                  />
                </div>
              }
            />

            {revenue.series.length === 0 ? (
              <EmptyState
                icon={<CreditCard className="w-5 h-5" />}
                title={t('dash.revenueEmptyTitle')}
                description={t('dash.revenueEmptyDesc')}
              />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4 text-xs text-ink-500">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                    {t('dash.billedLabel')}:{' '}
                    <strong className="text-ink-900 dcms-tabular">
                      {formatCurrency(revenue.totalBilled, currency)}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <span className="w-2.5 h-2.5 rounded-full bg-clinical-600" />
                    {t('dash.collectedLabel')}:{' '}
                    <strong className="text-clinical-700 dcms-tabular">
                      {formatCurrency(revenue.totalCollected, currency)}
                    </strong>
                  </span>
                </div>

                <div className="space-y-3">
                  {(() => {
                    const maxVal = Math.max(
                      ...revenue.series.map((s) => Math.max(s.billedAmount, s.collectedAmount)),
                      1
                    );
                    return revenue.series.map((pt) => (
                      <div key={pt.period} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span dir="ltr" className="font-mono font-semibold text-ink-900">
                            {pt.period}
                          </span>
                          <span className="text-ink-500 dcms-tabular">
                            {t('dash.billedLabel')}:{' '}
                            <strong className="text-ink-900">
                              {formatCurrency(pt.billedAmount, currency)}
                            </strong>{' '}
                            · {t('dash.collectedLabel')}:{' '}
                            <strong className="text-clinical-700">
                              {formatCurrency(pt.collectedAmount, currency)}
                            </strong>
                          </span>
                        </div>
                        <div className="space-y-1" aria-hidden="true">
                          <div className="h-2 bg-porcelain-100 rounded-full overflow-hidden">
                            <div
                              className="bg-blue-600 h-full rounded-full transition-all duration-300"
                              style={{ width: `${Math.min(100, (pt.billedAmount / maxVal) * 100)}%` }}
                            />
                          </div>
                          <div className="h-2 bg-porcelain-100 rounded-full overflow-hidden">
                            <div
                              className="bg-clinical-600 h-full rounded-full transition-all duration-300"
                              style={{ width: `${Math.min(100, (pt.collectedAmount / maxVal) * 100)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title={t('dash.methodsTitle')}
              subtitle={t('dash.methodsSubtitle')}
            />
            {revenue.byPaymentMethod.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="w-5 h-5" />}
                title={t('dash.methodsEmptyTitle')}
                description={t('dash.methodsEmptyDesc')}
              />
            ) : (
              <div className="space-y-2.5">
                {revenue.byPaymentMethod.map((m) => {
                  const share =
                    revenue.totalCollected > 0
                      ? (m.totalAmount / revenue.totalCollected) * 100
                      : 0;
                  const methodKey = PAYMENT_METHOD_KEYS[m.method];
                  return (
                    <div
                      key={m.method}
                      className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200/80 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink-950 truncate">
                            {methodKey ? t(methodKey) : `#${m.method}`}
                          </div>
                          <div className="text-xs text-ink-500">
                            {t('dash.transactionsCount', { count: formatNumber(m.transactionCount) })}
                            {revenue.totalCollected > 0 && ` · ${formatPercent(share)}`}
                          </div>
                        </div>
                        <div className="text-sm font-bold text-clinical-700 dcms-tabular shrink-0">
                          {formatCurrency(m.totalAmount, currency)}
                        </div>
                      </div>
                      <div className="h-1.5 bg-porcelain-200 rounded-full overflow-hidden" aria-hidden="true">
                        <div
                          className="h-full bg-clinical-600 rounded-full"
                          style={{ width: `${Math.min(100, share)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {canSeeDocPerf && (
        <DataTableContainer
          toolbar={
            <>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-ink-950 flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-clinical-600 shrink-0" />
                  <span>{t('dash.doctorPerfTitle')}</span>
                </h2>
                <p className="text-xs text-ink-500 mt-0.5">{t('dash.doctorPerfSubtitle')}</p>
              </div>
              <Link to="/doctors">
                <Button variant="outline" size="xs">
                  {t('dash.quickManageDoctors')}
                </Button>
              </Link>
            </>
          }
        >
          {/* Mobile Doctor Productivity Cards (< md) */}
          <div className="md:hidden divide-y divide-porcelain-200/80">
            {docPerfError ? (
              <div className="p-4">
                <Alert variant="danger">{docPerfError}</Alert>
              </div>
            ) : loadingDocPerf ? (
              <div className="p-4">
                <LoadingState label={t('dash.loading')} />
              </div>
            ) : docPerf.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-ink-500">
                {t('dash.doctorPerfEmpty')}
              </div>
            ) : (
              docPerf.map((d) => (
                <div key={d.doctorId} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-bold text-sm text-ink-950 truncate">{d.doctorName}</div>
                      <div className="text-ink-500 truncate">{translateSpecialty(t, d.specialization)}</div>
                    </div>
                    <CodePill code={d.doctorCode} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-[10px] bg-porcelain-50 border border-porcelain-200 p-2.5 dcms-tabular">
                    <div>
                      <div className="text-[11px] text-ink-500">{t('dash.colAppointments')}</div>
                      <div className="font-bold text-ink-950">{formatNumber(d.totalAppointments)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-ink-500">{t('dash.colCompleted')}</div>
                      <div className="font-bold text-healthy-700">{formatNumber(d.completedAppointments)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-ink-500">{t('dash.colNoShowRate')}</div>
                      <div className="font-bold">{formatPercent(d.noShowRatePercent)}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <span className="text-ink-500">
                      {t('dash.colProceduresDone')}: <strong className="text-ink-900">{formatNumber(d.completedProcedures)}</strong>
                    </span>
                    <span className="font-bold text-ink-950 dcms-tabular">
                      {formatCurrency(d.completedTreatmentValue, currency)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block">
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('dash.colDoctor')}</TableHeaderCell>
                <TableHeaderCell>{t('dash.colSpecialization')}</TableHeaderCell>
                <TableHeaderCell align="center">{t('dash.colAppointments')}</TableHeaderCell>
                <TableHeaderCell align="center">{t('dash.colCompleted')}</TableHeaderCell>
                <TableHeaderCell align="center">{t('dash.colNoShowRate')}</TableHeaderCell>
                <TableHeaderCell align="center">{t('dash.colProceduresDone')}</TableHeaderCell>
                <TableHeaderCell align="end">{t('dash.colTreatmentValue')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {docPerfError ? (
                <TableRow interactive={false}>
                  <TableCell colSpan={7}>
                    <Alert variant="danger">{docPerfError}</Alert>
                  </TableCell>
                </TableRow>
              ) : loadingDocPerf ? (
                <TableRow interactive={false}>
                  <TableCell colSpan={7}>
                    <LoadingState label={t('dash.loading')} />
                  </TableCell>
                </TableRow>
              ) : docPerf.length === 0 ? (
                <TableEmptyRow colSpan={7} message={t('dash.doctorPerfEmpty')} />
              ) : (
                docPerf.map((d) => (
                  <TableRow key={d.doctorId}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <CodePill code={d.doctorCode} />
                        <span className="font-semibold text-ink-950">{d.doctorName}</span>
                      </div>
                    </TableCell>
                    <TableCell muted>{translateSpecialty(t, d.specialization)}</TableCell>
                    <TableCell align="center" numeric>
                      {formatNumber(d.totalAppointments)}
                    </TableCell>
                    <TableCell align="center" numeric>
                      <span className="text-healthy-700 font-semibold">
                        {formatNumber(d.completedAppointments)}
                      </span>
                    </TableCell>
                    <TableCell align="center" numeric>
                      <Badge
                        variant={d.noShowRatePercent >= 15 ? 'danger' : 'neutral'}
                        size="xs"
                      >
                        {formatPercent(d.noShowRatePercent)}
                      </Badge>
                    </TableCell>
                    <TableCell align="center" numeric>
                      {formatNumber(d.completedProcedures)}
                    </TableCell>
                    <TableCell align="end" numeric className="text-ink-950 font-semibold">
                      {formatCurrency(d.completedTreatmentValue, currency)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          </div>
        </DataTableContainer>
      )}

      <ConfirmReasonModal
        open={rejectingApptId !== null}
        onClose={() => {
          if (!rejectSubmitting) {
            setRejectingApptId(null);
            setRejectError(null);
          }
        }}
        onConfirm={handleConfirmDoctorReject}
        error={rejectError}
        title={t('appts.rejectModalTitle')}
        description={t('appts.rejectModalDesc')}
        reasonLabel={t('appts.rejectReasonLabel')}
        reasonPlaceholder={t('appts.rejectReasonPlaceholder')}
        confirmLabel={t('appts.rejectConfirmBtn')}
        cancelLabel={t('appts.cancelKeepBtn')}
        submitting={rejectSubmitting}
      />
    </div>
  );
}
