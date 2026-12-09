import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Plus, Search, User } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { PagedResult, PatientSummary } from '../types/api';

export function PatientsPage() {
  const { hasRole } = useAuth();
  const canCreate = hasRole('Admin', 'Receptionist');
  const canSeeAlerts = !hasRole('Accountant') || hasRole('Admin');

  const [data, setData] = useState<PagedResult<PatientSummary> | null>(null);
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '1994-01-15',
    gender: 1,
    phone: '',
    email: '',
    address: '',
    allergies: '',
    chronicConditions: ''
  });

  const load = () => {
    const q = new URLSearchParams({ pageNumber: String(page), pageSize: '15' });
    if (search.trim()) q.set('search', search.trim());
    if (genderFilter) q.set('gender', genderFilter);
    if (alertsOnly && canSeeAlerts) q.set('hasAlerts', 'true');
    apiFetch<PagedResult<PatientSummary>>(`/api/patients?${q.toString()}`)
      .then(setData)
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    load();
  }, [page, search, genderFilter, alertsOnly]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/patients', {
        method: 'POST',
        body: JSON.stringify({
          firstName: form.firstName,
          lastName: form.lastName,
          dateOfBirth: form.dateOfBirth,
          gender: form.gender,
          phone: form.phone,
          email: form.email || null,
          address: form.address || null,
          allergies: form.allergies || null,
          chronicConditions: form.chronicConditions || null
        })
      });
      setShowCreate(false);
      setSuccessMsg(`Patient "${form.firstName.trim()} ${form.lastName.trim()}" registered successfully.`);
      setForm({
        firstName: '',
        lastName: '',
        dateOfBirth: '1994-01-15',
        gender: 1,
        phone: '',
        email: '',
        address: '',
        allergies: '',
        chronicConditions: ''
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed creating patient.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patients Registry</h1>
          <p className="text-sm text-slate-500">Search clinic patients, inspect medical alert flags, and open full clinical profiles.</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setShowCreate(!showCreate)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Register Patient
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{successMsg}</div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <h2 className="text-sm font-bold text-slate-800">New Patient Registration</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="First Name"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Last Name"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Phone (+20...)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="date"
              required
              value={form.dateOfBirth}
              onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: Number(e.target.value) })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value={1}>Male</option>
              <option value={2}>Female</option>
            </select>
            <input
              type="email"
              placeholder="Email (optional)"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              placeholder="Address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              placeholder="Allergies (e.g. Penicillin)"
              value={form.allergies}
              onChange={(e) => setForm({ ...form, allergies: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              placeholder="Chronic Conditions"
              value={form.chronicConditions}
              onChange={(e) => setForm({ ...form, chronicConditions: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-teal-600 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
              {submitting ? 'Saving...' : 'Save Patient'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, code (PAT-0001), or phone..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <select
            value={genderFilter}
            onChange={(e) => {
              setGenderFilter(e.target.value);
              setPage(1);
            }}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="">All Genders</option>
            <option value="1">Male</option>
            <option value="2">Female</option>
          </select>
          {canSeeAlerts && (
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={alertsOnly}
                onChange={(e) => {
                  setAlertsOnly(e.target.checked);
                  setPage(1);
                }}
              />
              Medical Alerts Only
            </label>
          )}
          {data && <span className="text-xs text-slate-500 ml-auto">{data.totalCount} total</span>}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">DOB / Gender</th>
                <th className="px-4 py-3">Phone</th>
                {canSeeAlerts && <th className="px-4 py-3">Alerts</th>}
                <th className="px-4 py-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!data ? (
                <tr>
                  <td colSpan={canSeeAlerts ? 6 : 5} className="px-4 py-8 text-center text-slate-400">
                    Loading patients...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={canSeeAlerts ? 6 : 5} className="px-4 py-8 text-center text-slate-400">
                    No patients match your current search or filter.
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-700">{p.patientCode}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 flex items-center gap-2">
                      <User className="w-4 h-4 text-slate-400" />
                      {p.fullName}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.dateOfBirth} · {p.gender === 1 ? 'Male' : 'Female'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.phone}</td>
                    {canSeeAlerts && (
                      <td className="px-4 py-3">
                        {p.hasMedicalAlerts ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
                            <AlertTriangle className="w-3 h-3" /> Medical Alert
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">None</span>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/patients/${p.id}`}
                        className="inline-flex px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-teal-600 text-white text-xs font-semibold transition-colors"
                      >
                        Open 360°
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {data && data.totalPages > 1 && (
          <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <span>Page {data.pageNumber} of {data.totalPages}</span>
            <button
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
