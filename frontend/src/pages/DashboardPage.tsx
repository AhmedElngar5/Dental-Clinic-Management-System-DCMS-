import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  Users
} from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  CodePill,
  DataTableContainer,
  EmptyState,
  LoadingState,
  PageHeader,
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
  DashboardSummary,
  DoctorPerformance,
  RevenueReport
} from '../types/api';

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
  const { t, formatCurrency, formatNumber, formatPercent } = useLanguage();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [revenue, setRevenue] = useState<RevenueReport | null>(null);
  const [groupBy, setGroupBy] = useState<'month' | 'year'>('month');
  const [docPerf, setDocPerf] = useState<DoctorPerformance[]>([]);
  const [loadingDocPerf, setLoadingDocPerf] = useState(false);
  const [currency, setCurrency] = useState('EGP');
  const [error, setError] = useState<string | null>(null);

  const canSeeRevenue = hasRole('Admin', 'Accountant');
  const canSeeDocPerf = hasRole('Admin', 'Doctor');
  const isAdmin = hasRole('Admin');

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
      apiFetch<DoctorPerformance[]>('/api/reports/doctors')
        .then((dp) => active && setDocPerf(dp))
        .catch(() => {})
        .finally(() => active && setLoadingDocPerf(false));
    }

    return () => {
      active = false;
    };
  }, [canSeeDocPerf]);

  useEffect(() => {
    let active = true;
    if (canSeeRevenue) {
      apiFetch<RevenueReport>(`/api/reports/revenue?groupBy=${groupBy}`)
        .then((r) => active && setRevenue(r))
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [canSeeRevenue, groupBy]);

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
          cls: 'bg-alert-50 border-alert-200 text-alert-700 hover:border-rose-400'
        }
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('dash.title')}
        subtitle={t('dash.subtitle', { name: user?.fullName ?? '' })}
        actions={
          <>
            <Link to="/appointments">
              <Button variant="primary" size="sm" leftIcon={<Calendar className="w-4 h-4" />}>
                {t('dash.viewSchedule')}
              </Button>
            </Link>
            <Link to="/patients">
              <Button variant="outline" size="sm" leftIcon={<Users className="w-4 h-4" />}>
                {t('dash.quickManagePatients')}
              </Button>
            </Link>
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

      {!summary && !error && (
        <Card>
          <LoadingState label={t('dash.loading')} />
        </Card>
      )}

      {summary && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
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
          </div>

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
                  <div className="inline-flex rounded-[9px] bg-porcelain-100 p-0.5 border border-porcelain-200">
                    <button
                      type="button"
                      onClick={() => setGroupBy('month')}
                      className={`px-2.5 py-1 rounded-[7px] text-xs font-semibold transition-colors cursor-pointer ${
                        groupBy === 'month'
                          ? 'bg-cypress-900 text-white shadow-xs'
                          : 'text-ink-700 hover:text-ink-950'
                      }`}
                    >
                      {t('dash.groupMonthly')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroupBy('year')}
                      className={`px-2.5 py-1 rounded-[7px] text-xs font-semibold transition-colors cursor-pointer ${
                        groupBy === 'year'
                          ? 'bg-cypress-900 text-white shadow-xs'
                          : 'text-ink-700 hover:text-ink-950'
                      }`}
                    >
                      {t('dash.groupYearly')}
                    </button>
                  </div>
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
                  {revenue.series.map((pt) => {
                    const maxVal = Math.max(
                      ...revenue.series.map((s) => Math.max(s.billedAmount, s.collectedAmount)),
                      1
                    );
                    return (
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
                        <div className="space-y-1">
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
                    );
                  })}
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
                      <div className="h-1.5 bg-porcelain-200 rounded-full overflow-hidden">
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
              {loadingDocPerf ? (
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
                    <TableCell muted>{d.specialization}</TableCell>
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
        </DataTableContainer>
      )}
    </div>
  );
}
