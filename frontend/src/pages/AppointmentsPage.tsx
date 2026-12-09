import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarClock, CalendarPlus, Check, Clock, XCircle } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  APPOINTMENT_STATUS,
  type Appointment,
  type Doctor,
  type Operatory,
  type PagedResult,
  type PatientSummary
} from '../types/api';

export function AppointmentsPage() {
  const { user, hasRole } = useAuth();
  const [searchParams] = useSearchParams();
  const canBook = hasRole('Admin', 'Receptionist');
  const isDoctor = hasRole('Doctor');

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [operatories, setOperatories] = useState<Operatory[]>([]);
  const [filterDoctorId, setFilterDoctorId] = useState<string>(searchParams.get('doctorId') ?? '');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterDate, setFilterDate] = useState<string>('');
  const [showCreate, setShowCreate] = useState(false);
  const [rescheduling, setRescheduling] = useState<Appointment | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState('Patient requested reschedule');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    patientId: '',
    doctorId: '',
    operatoryId: '',
    date: new Date().toISOString().slice(0, 10),
    time: '10:00',
    durationMinutes: 30,
    visitType: 'Consultation',
    notes: ''
  });

  const [rescheduleForm, setRescheduleForm] = useState({
    doctorId: '',
    operatoryId: '',
    date: '',
    time: '',
    durationMinutes: 30,
    visitType: '',
    notes: ''
  });

  const [availableSlots, setAvailableSlots] = useState<{ startAtUtc: string; endAtUtc: string; suggestedOperatoryId: number | null }[]>([]);
  const [slotsSearched, setSlotsSearched] = useState(false);

  const parseUtc = (iso: string) =>
    new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`);

  const loadAppointments = (targetPage = page) => {
    const q = new URLSearchParams({ pageNumber: String(targetPage), pageSize: '20' });
    if (filterDoctorId) q.set('doctorId', filterDoctorId);
    if (filterStatus) q.set('status', filterStatus);
    if (filterDate) {
      q.set('fromUtc', new Date(`${filterDate}T00:00:00`).toISOString());
      q.set('toUtc', new Date(`${filterDate}T23:59:59`).toISOString());
    }
    apiFetch<PagedResult<Appointment>>(`/api/appointments?${q.toString()}`)
      .then((res) => {
        setAppointments(res.items);
        setTotalPages(Math.max(1, res.totalPages));
        setTotalCount(res.totalCount);
      })
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    loadAppointments(page);
  }, [page, filterDoctorId, filterStatus, filterDate]);

  useEffect(() => {
    apiFetch<Doctor[]>('/api/doctors?isActive=true').then(setDoctors).catch(() => {});
    apiFetch<Operatory[]>('/api/clinic/operatories?isActive=true').then(setOperatories).catch(() => {});
    apiFetch<PagedResult<PatientSummary>>('/api/patients?pageSize=100').then((r) => setPatients(r.items)).catch(() => {});
  }, []);

  const loadSlots = () => {
    if (!form.doctorId || !form.date) return;
    setSlotsSearched(true);
    apiFetch<{ startAtUtc: string; endAtUtc: string; suggestedOperatoryId: number | null }[]>(
      `/api/doctors/${form.doctorId}/availability?date=${form.date}&durationMinutes=${form.durationMinutes}`
    )
      .then(setAvailableSlots)
      .catch((e) => setError(e.message));
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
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
      setAvailableSlots([]);
      setSlotsSearched(false);
      loadAppointments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  const openReschedule = (a: Appointment) => {
    const dt = parseUtc(a.startAtUtc);
    const localDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const localTime = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    setRescheduling(a);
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
    setSubmitting(true);
    try {
      const startIso = new Date(`${rescheduleForm.date}T${rescheduleForm.time}:00`).toISOString();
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
      loadAppointments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reschedule failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const changeStatus = async (id: number, newStatus: number) => {
    if (newStatus === 5) {
      setCancelReason('Patient requested reschedule');
      setCancellingId(id);
      return;
    }
    setError(null);
    try {
      await apiFetch(`/api/appointments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ newStatus, cancellationReason: null })
      });
      loadAppointments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingId || !cancelReason.trim() || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/appointments/${cancellingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ newStatus: 5, cancellationReason: cancelReason.trim() })
      });
      setCancellingId(null);
      loadAppointments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Appointments & Schedule</h1>
          <p className="text-sm text-slate-500">Concurrency-safe doctor and operatory scheduling with check-in & rescheduling.</p>
        </div>
        {canBook && (
          <button
            type="button"
            onClick={() => setShowCreate(!showCreate)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            Book Appointment
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>
      )}

      {showCreate && (
        <form onSubmit={handleBook} className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <h2 className="text-sm font-bold text-slate-800">Schedule New Appointment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              required
              value={form.patientId}
              onChange={(e) => setForm({ ...form, patientId: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">Select Patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>{p.patientCode} — {p.fullName}</option>
              ))}
            </select>

            <select
              required
              value={form.doctorId}
              onChange={(e) => {
                setForm({ ...form, doctorId: e.target.value, time: form.time.includes('T') ? '10:00' : form.time });
                setAvailableSlots([]);
                setSlotsSearched(false);
              }}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">Select Doctor...</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.fullName} ({d.specialization})</option>
              ))}
            </select>

            <select
              value={form.operatoryId}
              onChange={(e) => setForm({ ...form, operatoryId: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">Operatory / Chair (Optional)</option>
              {operatories.map((o) => (
                <option key={o.id} value={o.id}>{o.roomCode} — {o.name}</option>
              ))}
            </select>

            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => {
                setForm({ ...form, date: e.target.value, time: form.time.includes('T') ? '10:00' : form.time });
                setAvailableSlots([]);
                setSlotsSearched(false);
              }}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="time"
              required
              value={form.time.includes('T') ? new Date(form.time).toTimeString().slice(0, 5) : form.time}
              onChange={(e) => setForm({ ...form, time: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <select
              value={form.durationMinutes}
              onChange={(e) => {
                setForm({ ...form, durationMinutes: Number(e.target.value), time: form.time.includes('T') ? '10:00' : form.time });
                setAvailableSlots([]);
                setSlotsSearched(false);
              }}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              {[15, 30, 45, 60, 90].map((m) => (
                <option key={m} value={m}>{m} minutes</option>
              ))}
            </select>

            <input
              required
              placeholder="Visit Type (e.g. Consultation, Filling)"
              value={form.visitType}
              onChange={(e) => setForm({ ...form, visitType: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              placeholder="Scheduling notes (optional)"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="sm:col-span-2 border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadSlots}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                Find Open Doctor Slots
              </button>
              {slotsSearched && availableSlots.length === 0 && (
                <span className="text-xs text-amber-700 font-medium">
                  No open slots on this date (doctor off-duty or fully booked).
                </span>
              )}
            </div>
            {availableSlots.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1">
                {availableSlots.map((slot) => (
                  <button
                    key={slot.startAtUtc}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        time: slot.startAtUtc,
                        operatoryId: slot.suggestedOperatoryId ? String(slot.suggestedOperatoryId) : form.operatoryId
                      })
                    }
                    className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer ${
                      form.time === slot.startAtUtc
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-teal-400'
                    }`}
                  >
                    {parseUtc(slot.startAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-2">
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-teal-600 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
              {submitting ? 'Booking...' : 'Confirm Booking'}
            </button>
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-semibold cursor-pointer">
              Cancel
            </button>
          </div>
        </form>
      )}

      {rescheduling && (
        <form onSubmit={handleReschedule} className="bg-indigo-50 p-5 rounded-xl border border-indigo-300 space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-bold text-slate-900">Reschedule Appointment — {rescheduling.patientName}</h2>
            <button type="button" onClick={() => setRescheduling(null)} className="text-xs underline cursor-pointer">Cancel</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Doctor</label>
              <select required value={rescheduleForm.doctorId} onChange={(e) => setRescheduleForm({ ...rescheduleForm, doctorId: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white">
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Chair / Operatory</label>
              <select value={rescheduleForm.operatoryId} onChange={(e) => setRescheduleForm({ ...rescheduleForm, operatoryId: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white">
                <option value="">Any Chair</option>
                {operatories.map((o) => <option key={o.id} value={o.id}>{o.roomCode}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Duration</label>
              <select value={rescheduleForm.durationMinutes} onChange={(e) => setRescheduleForm({ ...rescheduleForm, durationMinutes: Number(e.target.value) })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white">
                {[15, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Date</label>
              <input type="date" required value={rescheduleForm.date} onChange={(e) => setRescheduleForm({ ...rescheduleForm, date: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Time</label>
              <input type="time" required value={rescheduleForm.time} onChange={(e) => setRescheduleForm({ ...rescheduleForm, time: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Visit Type</label>
              <input required value={rescheduleForm.visitType} onChange={(e) => setRescheduleForm({ ...rescheduleForm, visitType: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white" />
            </div>
          </div>
          <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-indigo-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
            {submitting ? 'Saving...' : 'Save New Time'}
          </button>
        </form>
      )}

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
        <select
          value={filterDoctorId}
          onChange={(e) => {
            setFilterDoctorId(e.target.value);
            setPage(1);
          }}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
        >
          <option value="">All Doctors</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>{d.fullName}</option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => {
            setFilterStatus(e.target.value);
            setPage(1);
          }}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
        >
          <option value="">All Statuses</option>
          {Object.entries(APPOINTMENT_STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>

        <input
          type="date"
          value={filterDate}
          onChange={(e) => {
            setFilterDate(e.target.value);
            setPage(1);
          }}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
        />
        <button
          type="button"
          onClick={() => {
            setFilterDate(new Date().toISOString().slice(0, 10));
            setPage(1);
          }}
          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
        >
          Today
        </button>
        {filterDate && (
          <button
            type="button"
            onClick={() => {
              setFilterDate('');
              setPage(1);
            }}
            className="text-xs text-teal-700 font-semibold hover:underline cursor-pointer"
          >
            All Dates
          </button>
        )}
        <span className="text-xs text-slate-500 ml-auto">{totalCount} total</span>
      </div>

      {/* Appointments Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-4 py-3">Date & Time</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Doctor / Chair</th>
              <th className="px-4 py-3">Visit Type</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Workflow Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {appointments.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No appointments match the current filter.
                </td>
              </tr>
            ) : (
              appointments.map((a) => {
                const st = APPOINTMENT_STATUS[a.status];
                const isActive = a.status <= 3;
                return (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {parseUtc(a.startAtUtc).toLocaleDateString()}
                      </div>
                      <div className="text-xs text-slate-500">
                        {parseUtc(a.startAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({a.durationMinutes}m)
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/patients/${a.patientId}`} className="font-semibold text-teal-700 hover:underline">
                        {a.patientName}
                      </Link>
                      <div className="text-xs text-slate-500">{a.patientCode} · {a.patientPhone}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{a.doctorName}</div>
                      <div className="text-xs text-slate-500">{a.operatoryName ?? 'Unassigned Chair'}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{a.visitType}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st?.color}`}>
                        {st?.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      {isActive && canBook && a.status <= 2 && (
                        <button
                          onClick={() => openReschedule(a)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <CalendarClock className="w-3 h-3" /> Reschedule
                        </button>
                      )}
                      {isActive && canBook && a.status === 1 && (
                        <button
                          onClick={() => changeStatus(a.id, 2)}
                          className="px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold cursor-pointer"
                        >
                          Confirm
                        </button>
                      )}
                      {isActive && canBook && (a.status === 1 || a.status === 2) && (
                        <button
                          onClick={() => changeStatus(a.id, 3)}
                          className="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold cursor-pointer"
                        >
                          Check In
                        </button>
                      )}
                      {a.status === 3 && (hasRole('Admin') || (isDoctor && user?.doctorId === a.doctorId)) && (
                        <button
                          onClick={() => changeStatus(a.id, 4)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold cursor-pointer"
                        >
                          <Check className="w-3 h-3" /> Complete
                        </button>
                      )}
                      {(a.status === 1 || a.status === 2) && (canBook || (isDoctor && user?.doctorId === a.doctorId)) && (
                        <button
                          onClick={() => changeStatus(a.id, 6)}
                          className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                        >
                          No-Show
                        </button>
                      )}
                      {isActive && canBook && (
                        <button
                          onClick={() => changeStatus(a.id, 5)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" /> Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {totalPages > 1 && (
          <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <span>Page {page} of {totalPages}</span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {cancellingId !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setCancellingId(null)}>
          <form onSubmit={handleConfirmCancel} onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl border border-slate-200 p-6 w-full max-w-sm space-y-3 shadow-xl">
            <h2 className="text-base font-bold text-slate-900">Cancel Appointment</h2>
            <p className="text-xs text-slate-500">Provide a reason for cancelling this appointment. The slot will be freed immediately.</p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cancellation Reason</label>
              <input
                required
                maxLength={300}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                placeholder="e.g., Patient requested reschedule"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCancellingId(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">
                Keep Appointment
              </button>
              <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-rose-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
                {submitting ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
