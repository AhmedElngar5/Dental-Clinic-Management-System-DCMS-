import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Edit2, Plus, Search, Stethoscope, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Doctor, Operatory, UserSummary } from '../types/api';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface TimeOffItem {
  id: number;
  doctorId: number;
  startAtUtc: string;
  endAtUtc: string;
  reason: string;
  isApproved: boolean;
}

export function DoctorsPage() {
  const { user, hasRole } = useAuth();
  const isAdmin = hasRole('Admin');
  const isDoctor = hasRole('Doctor');
  const canViewTimeOff = hasRole('Admin', 'Doctor', 'Receptionist');

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [search, setSearch] = useState('');
  const [specializationFilter, setSpecializationFilter] = useState('');
  const [doctorUsers, setDoctorUsers] = useState<UserSummary[]>([]);
  const [operatories, setOperatories] = useState<Operatory[]>([]);
  const [timeOffMap, setTimeOffMap] = useState<Record<number, TimeOffItem[]>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [editingDoc, setEditingDoc] = useState<Doctor | null>(null);
  const [schedDoc, setSchedDoc] = useState<Doctor | null>(null);
  const [schedRows, setSchedRows] = useState<{ dayOfWeek: number; startTime: string; endTime: string; defaultOperatoryId: string; isActive: boolean }[]>([]);
  const [timeOffDoc, setTimeOffDoc] = useState<Doctor | null>(null);
  const [timeOffForm, setTimeOffForm] = useState({ startAt: '', endAt: '', reason: '' });
  const [submitting, setSubmitting] = useState(false);
  const [currency, setCurrency] = useState('EGP');
  const [error, setError] = useState<string | null>(null);

  const [addForm, setAddForm] = useState({
    userId: '',
    fullName: '',
    specialization: '',
    licenseNumber: '',
    phone: '',
    consultationFee: '400',
    colorHex: '#0D9488'
  });

  const [editForm, setEditForm] = useState({
    fullName: '',
    specialization: '',
    licenseNumber: '',
    phone: '',
    consultationFee: '0',
    colorHex: '#0D9488',
    isActive: true
  });

  const load = (searchTerm = search, specTerm = specializationFilter) => {
    const q = new URLSearchParams();
    if (searchTerm.trim()) q.set('search', searchTerm.trim());
    if (specTerm.trim()) q.set('specialization', specTerm.trim());
    const qs = q.toString() ? `?${q.toString()}` : '';
    apiFetch<Doctor[]>(`/api/doctors${qs}`)
      .then((list) => {
        setDoctors(list);
        if (canViewTimeOff) {
          list.forEach((doc) => {
            apiFetch<TimeOffItem[]>(`/api/doctors/${doc.id}/time-off`)
              .then((items) => setTimeOffMap((prev) => ({ ...prev, [doc.id]: items })))
              .catch(() => {});
          });
        }
      })
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    apiFetch<Operatory[]>('/api/clinic/operatories?isActive=true').then(setOperatories).catch(() => {});
    apiFetch<{ currencyCode?: string }>('/api/clinic/settings')
      .then((s) => s.currencyCode && setCurrency(s.currencyCode))
      .catch(() => {});
    if (isAdmin) {
      apiFetch<UserSummary[]>('/api/users?role=Doctor').then(setDoctorUsers).catch(() => {});
    }
  }, [isAdmin]);

  useEffect(() => {
    load(search, specializationFilter);
  }, [search, specializationFilter]);

  const unlinkedDoctorUsers = doctorUsers.filter((u) => !u.doctorId);

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/doctors', {
        method: 'POST',
        body: JSON.stringify({
          userId: Number(addForm.userId),
          fullName: addForm.fullName,
          specialization: addForm.specialization,
          licenseNumber: addForm.licenseNumber,
          phone: addForm.phone,
          consultationFee: Number(addForm.consultationFee),
          colorHex: addForm.colorHex
        })
      });
      setShowAdd(false);
      setAddForm({ userId: '', fullName: '', specialization: '', licenseNumber: '', phone: '', consultationFee: '400', colorHex: '#0D9488' });
      load();
      if (isAdmin) apiFetch<UserSummary[]>('/api/users?role=Doctor').then(setDoctorUsers).catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed adding doctor.');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditDoctor = (d: Doctor) => {
    setEditingDoc(d);
    setEditForm({
      fullName: d.fullName,
      specialization: d.specialization,
      licenseNumber: d.licenseNumber,
      phone: d.phone,
      consultationFee: String(d.consultationFee),
      colorHex: d.colorHex,
      isActive: d.isActive
    });
  };

  const handleEditDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/doctors/${editingDoc.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: editForm.fullName,
          specialization: editForm.specialization,
          licenseNumber: editForm.licenseNumber,
          phone: editForm.phone,
          consultationFee: Number(editForm.consultationFee),
          colorHex: editForm.colorHex,
          isActive: editForm.isActive
        })
      });
      setEditingDoc(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating doctor.');
    } finally {
      setSubmitting(false);
    }
  };

  const openScheduleEditor = (d: Doctor) => {
    setSchedDoc(d);
    setSchedRows(
      d.schedules.length > 0
        ? d.schedules.map((s) => ({
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime.slice(0, 5),
            endTime: s.endTime.slice(0, 5),
            defaultOperatoryId: s.defaultOperatoryId ? String(s.defaultOperatoryId) : '',
            isActive: s.isActive
          }))
        : [{ dayOfWeek: 1, startTime: '09:00', endTime: '17:00', defaultOperatoryId: '', isActive: true }]
    );
  };

  const handleSaveSchedules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedDoc || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/doctors/${schedDoc.id}/schedules`, {
        method: 'PUT',
        body: JSON.stringify({
          schedules: schedRows.map((r) => ({
            dayOfWeek: r.dayOfWeek,
            startTime: `${r.startTime}:00`,
            endTime: `${r.endTime}:00`,
            defaultOperatoryId: r.defaultOperatoryId ? Number(r.defaultOperatoryId) : null,
            isActive: r.isActive
          }))
        })
      });
      setSchedDoc(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating schedules.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddTimeOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeOffDoc || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/doctors/${timeOffDoc.id}/time-off`, {
        method: 'POST',
        body: JSON.stringify({
          startAtUtc: new Date(timeOffForm.startAt).toISOString(),
          endAtUtc: new Date(timeOffForm.endAt).toISOString(),
          reason: timeOffForm.reason
        })
      });
      setTimeOffDoc(null);
      setTimeOffForm({ startAt: '', endAt: '', reason: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed adding time-off.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTimeOff = async (docId: number, timeOffId: number) => {
    try {
      await apiFetch(`/api/doctors/${docId}/time-off/${timeOffId}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed removing time-off.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Doctors, Schedules & Days Off</h1>
          <p className="text-sm text-slate-500">Manage dental specialists, working hours, time-off periods, and linked user accounts.</p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Doctor Profile
          </button>
        )}
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>}

      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search doctors by name, code, or specialty..."
            className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
        <input
          type="text"
          value={specializationFilter}
          onChange={(e) => setSpecializationFilter(e.target.value)}
          placeholder="Filter by specialization..."
          className="w-full sm:w-auto border border-slate-300 rounded-lg px-3 py-1.5 text-sm min-w-[200px]"
        />
        {(search || specializationFilter) && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSpecializationFilter('');
            }}
            className="text-xs text-teal-700 font-semibold hover:underline cursor-pointer"
          >
            Clear Filters
          </button>
        )}
      </div>

      {showAdd && isAdmin && (
        <form onSubmit={handleAddDoctor} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <h2 className="text-sm font-bold text-slate-800">Link New Doctor Profile to Doctor User</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              required
              value={addForm.userId}
              onChange={(e) => {
                const u = unlinkedDoctorUsers.find((x) => x.id === Number(e.target.value));
                setAddForm({ ...addForm, userId: e.target.value, fullName: u?.fullName ?? addForm.fullName });
              }}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">Select Unlinked Doctor User...</option>
              {unlinkedDoctorUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>
              ))}
            </select>
            <input required placeholder="Full Name" value={addForm.fullName} onChange={(e) => setAddForm({ ...addForm, fullName: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input required placeholder="Specialization" value={addForm.specialization} onChange={(e) => setAddForm({ ...addForm, specialization: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input required placeholder="License Number" value={addForm.licenseNumber} onChange={(e) => setAddForm({ ...addForm, licenseNumber: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input required placeholder="Phone" value={addForm.phone} onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input required type="number" min="0" placeholder="Consultation Fee (EGP)" value={addForm.consultationFee} onChange={(e) => setAddForm({ ...addForm, consultationFee: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-teal-600 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
              {submitting ? 'Saving...' : 'Save Doctor'}
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-sm font-semibold cursor-pointer">Cancel</button>
          </div>
        </form>
      )}

      {editingDoc && (
        <form onSubmit={handleEditDoctor} className="bg-white p-5 rounded-xl border-2 border-teal-500 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Edit Doctor: {editingDoc.doctorCode}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Full Name</label>
              <input required value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Specialization</label>
              <input required value={editForm.specialization} onChange={(e) => setEditForm({ ...editForm, specialization: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Phone</label>
              <input required value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            </div>
            {isAdmin && (
              <>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">License Number</label>
                  <input required value={editForm.licenseNumber} onChange={(e) => setEditForm({ ...editForm, licenseNumber: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Consultation Fee (EGP)</label>
                  <input required type="number" min="0" value={editForm.consultationFee} onChange={(e) => setEditForm({ ...editForm, consultationFee: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                </div>
                <label className="flex items-center gap-2 text-sm self-end pb-2">
                  <input type="checkbox" checked={editForm.isActive} onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })} /> Active Doctor
                </label>
              </>
            )}
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-teal-600 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
            <button type="button" onClick={() => setEditingDoc(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-sm font-semibold cursor-pointer">Cancel</button>
          </div>
        </form>
      )}

      {schedDoc && (
        <form onSubmit={handleSaveSchedules} className="bg-white p-5 rounded-xl border-2 border-indigo-400 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Weekly Schedules — {schedDoc.fullName}</h2>
            <button
              type="button"
              onClick={() => setSchedRows([...schedRows, { dayOfWeek: 0, startTime: '09:00', endTime: '17:00', defaultOperatoryId: '', isActive: true }])}
              className="px-2.5 py-1 rounded bg-slate-100 text-xs font-semibold cursor-pointer"
            >
              + Add Day Window
            </button>
          </div>
          <div className="space-y-2">
            {schedRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                <select value={row.dayOfWeek} onChange={(e) => setSchedRows(schedRows.map((r, i) => i === idx ? { ...r, dayOfWeek: Number(e.target.value) } : r))} className="border border-slate-300 rounded px-2 py-1.5 text-xs bg-white">
                  {DAYS.map((name, dayIdx) => <option key={dayIdx} value={dayIdx}>{name}</option>)}
                </select>
                <input type="time" value={row.startTime} onChange={(e) => setSchedRows(schedRows.map((r, i) => i === idx ? { ...r, startTime: e.target.value } : r))} className="border border-slate-300 rounded px-2 py-1.5 text-xs" />
                <input type="time" value={row.endTime} onChange={(e) => setSchedRows(schedRows.map((r, i) => i === idx ? { ...r, endTime: e.target.value } : r))} className="border border-slate-300 rounded px-2 py-1.5 text-xs" />
                <select value={row.defaultOperatoryId} onChange={(e) => setSchedRows(schedRows.map((r, i) => i === idx ? { ...r, defaultOperatoryId: e.target.value } : r))} className="border border-slate-300 rounded px-2 py-1.5 text-xs bg-white">
                  <option value="">Any Chair</option>
                  {operatories.map((o) => <option key={o.id} value={o.id}>{o.roomCode}</option>)}
                </select>
                <button type="button" onClick={() => setSchedRows(schedRows.filter((_, i) => i !== idx))} className="text-xs text-rose-600 font-semibold cursor-pointer">
                  Remove
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-indigo-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
              {submitting ? 'Saving...' : 'Save Weekly Schedule'}
            </button>
            <button type="button" onClick={() => setSchedDoc(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">Cancel</button>
          </div>
        </form>
      )}

      {timeOffDoc && (
        <form onSubmit={handleAddTimeOff} className="bg-amber-50 p-5 rounded-xl border border-amber-300 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Request / Record Time Off — {timeOffDoc.fullName}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input type="datetime-local" required value={timeOffForm.startAt} onChange={(e) => setTimeOffForm({ ...timeOffForm, startAt: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white" />
            <input type="datetime-local" required value={timeOffForm.endAt} onChange={(e) => setTimeOffForm({ ...timeOffForm, endAt: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white" />
            <input required placeholder="Reason (e.g. Conference, Annual Leave)" value={timeOffForm.reason} onChange={(e) => setTimeOffForm({ ...timeOffForm, reason: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white" />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-amber-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
              {submitting ? 'Saving...' : 'Save Time Off'}
            </button>
            <button type="button" onClick={() => setTimeOffDoc(null)} className="px-4 py-2 rounded-lg bg-white text-xs font-semibold cursor-pointer">Cancel</button>
          </div>
        </form>
      )}

      {doctors.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-400">
          No doctors match your current search or specialization filter.
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {doctors.map((d) => {
          const canManageDocTimeOff = isAdmin || (isDoctor && user?.doctorId === d.id);
          const timeOffs = timeOffMap[d.id] ?? [];
          return (
            <div key={d.id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold"
                    style={{ backgroundColor: d.colorHex || '#0D9488' }}
                  >
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900">{d.fullName}</h2>
                    <p className="text-xs text-teal-700 font-semibold">{d.specialization}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!d.isActive && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 whitespace-nowrap">
                      Inactive
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 whitespace-nowrap">
                    {d.doctorCode}
                  </span>
                  {canManageDocTimeOff && (
                    <button onClick={() => openEditDoctor(d)} className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer" title="Edit Profile">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-slate-50 p-3 rounded-lg">
                <div>
                  <div className="text-slate-400">License</div>
                  <div className="font-semibold text-slate-800 break-words">{d.licenseNumber}</div>
                </div>
                <div>
                  <div className="text-slate-400">Phone</div>
                  <div className="font-semibold text-slate-800 break-all">{d.phone}</div>
                </div>
                <div>
                  <div className="text-slate-400">Consult Fee</div>
                  <div className="font-semibold text-slate-800">{d.consultationFee} {currency}</div>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-teal-600" />
                    Weekly Schedule
                  </div>
                  <div className="flex items-center gap-3 whitespace-nowrap">
                    {isAdmin && (
                      <button type="button" onClick={() => openScheduleEditor(d)} className="text-xs text-indigo-700 font-semibold hover:underline cursor-pointer">
                        Edit Hours
                      </button>
                    )}
                    <Link to={`/appointments?doctorId=${d.id}`} className="text-xs text-teal-700 font-semibold hover:underline">
                      View Appointments →
                    </Link>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {d.schedules.map((s) => (
                    <div key={s.id} className="px-2 py-1.5 rounded border border-slate-200 text-[11px]">
                      <div className="font-bold text-slate-800">{DAYS[s.dayOfWeek]}</div>
                      <div className="text-slate-600">{s.startTime.slice(0, 5)} – {s.endTime.slice(0, 5)}</div>
                      {s.defaultOperatoryName && (
                        <div className="text-[10px] text-teal-700 truncate">{s.defaultOperatoryName}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {canViewTimeOff && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-600" /> Days Off / Leave
                    </span>
                    {canManageDocTimeOff && (
                      <button type="button" onClick={() => setTimeOffDoc(d)} className="text-xs text-amber-700 font-semibold hover:underline cursor-pointer">
                        + Add Leave
                      </button>
                    )}
                  </div>
                  {timeOffs.length === 0 ? (
                    <p className="text-[11px] text-slate-400">No upcoming time-off scheduled.</p>
                  ) : (
                    <div className="space-y-1">
                      {timeOffs.map((to) => (
                        <div key={to.id} className="flex items-center justify-between px-2.5 py-1 rounded bg-amber-50/70 text-[11px] text-amber-900">
                          <span>
                            <strong>{to.reason}:</strong> {new Date(to.startAtUtc).toLocaleDateString()} – {new Date(to.endAtUtc).toLocaleDateString()}
                          </span>
                          {canManageDocTimeOff && (
                            <button type="button" onClick={() => handleDeleteTimeOff(d.id, to.id)} className="text-rose-600 cursor-pointer" title="Delete Time Off">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}
