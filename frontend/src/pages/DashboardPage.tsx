import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, CreditCard, Users, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  PAYMENT_METHODS,
  type DashboardSummary,
  type DoctorPerformance,
  type RevenueReport
} from '../types/api';

export function DashboardPage() {
  const { user, hasRole } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [revenue, setRevenue] = useState<RevenueReport | null>(null);
  const [groupBy, setGroupBy] = useState<'month' | 'year'>('month');
  const [docPerf, setDocPerf] = useState<DoctorPerformance[]>([]);
  const [currency, setCurrency] = useState('EGP');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ currencyCode?: string }>('/api/clinic/settings')
      .then((s) => active && s.currencyCode && setCurrency(s.currencyCode))
      .catch(() => {});
    apiFetch<DashboardSummary>('/api/reports/dashboard')
      .then((d) => active && setSummary(d))
      .catch((e) => active && setError(e.message));

    if (hasRole('Admin', 'Doctor')) {
      apiFetch<DoctorPerformance[]>('/api/reports/doctors')
        .then((dp) => active && setDocPerf(dp))
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [hasRole]);

  useEffect(() => {
    let active = true;
    if (hasRole('Admin', 'Accountant')) {
      apiFetch<RevenueReport>(`/api/reports/revenue?groupBy=${groupBy}`)
        .then((r) => active && setRevenue(r))
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [hasRole, groupBy]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Clinic Dashboard</h1>
        <p className="text-sm text-slate-500">
          Welcome back, {user?.fullName}. Showing metrics authorized for your role.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>
      )}

      {!summary && !error && (
        <div className="p-6 rounded-xl bg-white border border-slate-200 text-sm text-slate-500">
          Loading dashboard metrics...
        </div>
      )}

      {summary && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {summary.totalPatients !== null && (
              <KpiCard
                title="Active Patients"
                value={summary.totalPatients.toString()}
                subtitle={`+${summary.newPatientsThisMonth ?? 0} new this month`}
                icon={<Users className="w-5 h-5 text-teal-600" />}
              />
            )}
            <KpiCard
              title="Today's Appointments"
              value={summary.todayTotalAppointments.toString()}
              subtitle={`${summary.todayCheckedInCount} checked in · ${summary.todayCompletedCount} completed`}
              icon={<Calendar className="w-5 h-5 text-blue-600" />}
            />
            {summary.monthlyCollectedRevenue !== null && (
              <KpiCard
                title="Monthly Collected"
                value={`${summary.monthlyCollectedRevenue.toLocaleString()} ${currency}`}
                subtitle={`Billed: ${(summary.monthlyBilledRevenue ?? 0).toLocaleString()} ${currency}`}
                icon={<CreditCard className="w-5 h-5 text-emerald-600" />}
              />
            )}
            {summary.totalOutstandingBalance !== null && (
              <KpiCard
                title="Outstanding Receivables"
                value={`${summary.totalOutstandingBalance.toLocaleString()} ${currency}`}
                subtitle="Unpaid issued & partial invoices"
                icon={<AlertTriangle className="w-5 h-5 text-amber-600" />}
              />
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600" />
              Today&apos;s Appointment Breakdown
            </h2>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
              {[
                { label: 'Scheduled', val: summary.todayScheduledCount, cls: 'bg-sky-50 text-sky-700' },
                { label: 'Confirmed', val: summary.todayConfirmedCount, cls: 'bg-indigo-50 text-indigo-700' },
                { label: 'Checked In', val: summary.todayCheckedInCount, cls: 'bg-amber-50 text-amber-700' },
                { label: 'Completed', val: summary.todayCompletedCount, cls: 'bg-emerald-50 text-emerald-700' },
                { label: 'Cancelled', val: summary.todayCancelledCount, cls: 'bg-slate-100 text-slate-600' },
                { label: 'No Show', val: summary.todayNoShowCount, cls: 'bg-rose-50 text-rose-700' }
              ].map((s) => (
                <div key={s.label} className={`rounded-lg p-3 text-center ${s.cls}`}>
                  <div className="text-xl font-bold">{s.val}</div>
                  <div className="text-xs font-medium">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {revenue && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-800">Revenue vs. Collections ({groupBy === 'month' ? 'Monthly' : 'Yearly'})</h2>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setGroupBy('month')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${groupBy === 'month' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setGroupBy('year')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${groupBy === 'year' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  Yearly
                </button>
              </div>
            </div>
            {revenue.series.length === 0 ? (
              <p className="text-sm text-slate-500">No issued invoices or payments recorded yet in this period.</p>
            ) : (
              <div className="space-y-3">
                {revenue.series.map((pt) => {
                  const maxVal = Math.max(...revenue.series.map((s) => Math.max(s.billedAmount, s.collectedAmount)), 1);
                  return (
                    <div key={pt.period} className="space-y-1">
                      <div className="flex justify-between text-xs font-medium text-slate-700">
                        <span>{pt.period}</span>
                        <span>
                          Billed: {pt.billedAmount.toLocaleString()} · Collected: {pt.collectedAmount.toLocaleString()} {currency}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="bg-blue-500 h-full rounded-full"
                            style={{ width: `${Math.min(100, (pt.billedAmount / maxVal) * 100)}%` }}
                            title={`Billed: ${pt.billedAmount}`}
                          />
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="bg-emerald-500 h-full rounded-full"
                            style={{ width: `${Math.min(100, (pt.collectedAmount / maxVal) * 100)}%` }}
                            title={`Collected: ${pt.collectedAmount}`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="text-sm font-semibold text-slate-800 mb-4">Collections by Payment Method</h2>
            {revenue.byPaymentMethod.length === 0 ? (
              <p className="text-sm text-slate-500">No payments recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {revenue.byPaymentMethod.map((m) => (
                  <div key={m.method} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                    <div>
                      <div className="text-sm font-semibold text-slate-800">
                        {PAYMENT_METHODS[m.method] ?? `Method ${m.method}`}
                      </div>
                      <div className="text-xs text-slate-500">{m.transactionCount} transaction(s)</div>
                    </div>
                    <div className="text-sm font-bold text-teal-700">{m.totalAmount.toLocaleString()} {currency}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {docPerf.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 overflow-x-auto">
          <h2 className="text-sm font-semibold text-slate-800 mb-4">Doctor Productivity Summary (Current Month)</h2>
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2 pr-4">Doctor</th>
                <th className="py-2 pr-4">Specialization</th>
                <th className="py-2 pr-4">Appointments</th>
                <th className="py-2 pr-4">Completed</th>
                <th className="py-2 pr-4">No-Show %</th>
                <th className="py-2 pr-4">Procedures Done</th>
                <th className="py-2 text-right">Treatment Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {docPerf.map((d) => (
                <tr key={d.doctorId}>
                  <td className="py-2.5 pr-4 font-semibold text-slate-900">{d.doctorName}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{d.specialization}</td>
                  <td className="py-2.5 pr-4">{d.totalAppointments}</td>
                  <td className="py-2.5 pr-4 text-emerald-700 font-medium">{d.completedAppointments}</td>
                  <td className="py-2.5 pr-4">{d.noShowRatePercent}%</td>
                  <td className="py-2.5 pr-4">{d.completedProcedures}</td>
                  <td className="py-2.5 text-right font-semibold">{d.completedTreatmentValue.toLocaleString()} {currency}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</span>
        <div className="p-2 rounded-lg bg-slate-50">{icon}</div>
      </div>
      <div className="text-2xl font-bold text-slate-900">{value}</div>
      <div className="text-xs text-slate-500 mt-1">{subtitle}</div>
    </div>
  );
}
