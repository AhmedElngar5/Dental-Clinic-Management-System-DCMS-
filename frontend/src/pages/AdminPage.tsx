import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import type {
  AuditLog,
  ClinicSettings,
  Employee,
  Operatory,
  PagedResult,
  Procedure,
  UserSummary
} from '../types/api';

export function AdminPage() {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [empPage, setEmpPage] = useState(1);
  const [empTotalPages, setEmpTotalPages] = useState(1);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [operatories, setOperatories] = useState<Operatory[]>([]);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [tab, setTab] = useState<'users' | 'employees' | 'catalog' | 'settings' | 'audit'>('users');
  const [resettingUser, setResettingUser] = useState<UserSummary | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [editingRolesUser, setEditingRolesUser] = useState<UserSummary | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [newUser, setNewUser] = useState({ email: '', fullName: '', password: '', role: 'Receptionist' });
  const [newEmp, setNewEmp] = useState({ fullName: '', jobTitle: '', phone: '', email: '', hireDate: new Date().toISOString().slice(0, 10), baseSalary: '7000' });
  const [newOp, setNewOp] = useState({ roomCode: '', name: '' });
  const [newProc, setNewProc] = useState({ code: '', name: '', category: 3, defaultDurationMinutes: 30, defaultPrice: '1000', requiresTooth: true, requiresSurface: false });
  const [settingsForm, setSettingsForm] = useState({
    clinicName: '',
    phone: '',
    email: '',
    address: '',
    taxRegistrationNumber: '',
    timeZoneId: 'Africa/Cairo',
    defaultSlotMinutes: 30,
    currencyCode: 'EGP',
    defaultTaxRatePercent: 0
  });

  const load = (targetEmpPage = empPage) => {
    apiFetch<UserSummary[]>('/api/users').then(setUsers).catch(() => {});
    apiFetch<PagedResult<Employee>>(`/api/employees?pageNumber=${targetEmpPage}&pageSize=20`)
      .then((r) => {
        setEmployees(r.items);
        setEmpTotalPages(Math.max(1, r.totalPages));
      })
      .catch(() => {});
    apiFetch<Procedure[]>('/api/procedures').then(setProcedures).catch(() => {});
    apiFetch<Operatory[]>('/api/clinic/operatories').then(setOperatories).catch(() => {});
    apiFetch<ClinicSettings>('/api/clinic/settings')
      .then((s) => {
        setSettings(s);
        setSettingsForm({
          clinicName: s.clinicName,
          phone: s.phone,
          email: s.email ?? '',
          address: s.address,
          taxRegistrationNumber: s.taxRegistrationNumber ?? '',
          timeZoneId: s.timeZoneId,
          defaultSlotMinutes: s.defaultSlotMinutes,
          currencyCode: s.currencyCode,
          defaultTaxRatePercent: s.defaultTaxRatePercent
        });
      })
      .catch(() => {});
  };

  const loadAuditLogs = (pageNum = auditPage) => {
    const q = new URLSearchParams({ pageNumber: String(pageNum), pageSize: '25' });
    if (auditActionFilter.trim()) q.set('action', auditActionFilter.trim());
    apiFetch<PagedResult<AuditLog>>(`/api/clinic/audit-logs?${q.toString()}`)
      .then((r) => {
        setAuditLogs(r.items);
        setAuditTotalPages(Math.max(1, r.totalPages));
      })
      .catch(() => {});
  };

  useEffect(() => {
    load(empPage);
  }, [empPage]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAuditLogs(auditPage);
    }, 300);
    return () => clearTimeout(timer);
  }, [auditActionFilter, auditPage]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          email: newUser.email,
          fullName: newUser.fullName,
          password: newUser.password,
          roles: [newUser.role]
        })
      });
      setNewUser({ email: '', fullName: '', password: '', role: 'Receptionist' });
      setSuccessMsg('Staff user created successfully.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed creating user.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleUserStatus = async (u: UserSummary) => {
    setError(null);
    try {
      await apiFetch(`/api/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive })
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingUser || !resetPasswordValue || submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/users/${resettingUser.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPasswordValue })
      });
      setSuccessMsg(`Password reset successfully for ${resettingUser.email}.`);
      setResettingUser(null);
      setResetPasswordValue('');
      loadAuditLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmUpdateRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRolesUser || selectedRoles.length === 0 || submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/users/${editingRolesUser.id}/roles`, {
        method: 'PUT',
        body: JSON.stringify({ roles: selectedRoles })
      });
      setSuccessMsg(`Updated roles for ${editingRolesUser.fullName}.`);
      setEditingRolesUser(null);
      load();
      loadAuditLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating roles.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleOperatoryActive = async (op: Operatory) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await apiFetch(`/api/clinic/operatories/${op.id}`, {
        method: 'PUT',
        body: JSON.stringify({ roomCode: op.roomCode, name: op.name, isActive: !op.isActive })
      });
      setSuccessMsg(`Operatory ${op.roomCode} updated.`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating operatory.');
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/employees', {
        method: 'POST',
        body: JSON.stringify({
          userId: null,
          fullName: newEmp.fullName,
          jobTitle: newEmp.jobTitle,
          phone: newEmp.phone,
          email: newEmp.email || null,
          hireDate: newEmp.hireDate,
          baseSalary: Number(newEmp.baseSalary),
          isActive: true
        })
      });
      setNewEmp({ fullName: '', jobTitle: '', phone: '', email: '', hireDate: new Date().toISOString().slice(0, 10), baseSalary: '7000' });
      setSuccessMsg('Employee added successfully.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed adding employee.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateOperatory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/clinic/operatories', {
        method: 'POST',
        body: JSON.stringify({ roomCode: newOp.roomCode, name: newOp.name, isActive: true })
      });
      setNewOp({ roomCode: '', name: '' });
      setSuccessMsg('Operatory chair added successfully.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed creating chair.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateProcedure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/procedures', {
        method: 'POST',
        body: JSON.stringify({
          code: newProc.code,
          name: newProc.name,
          category: Number(newProc.category),
          defaultDurationMinutes: Number(newProc.defaultDurationMinutes),
          defaultPrice: Number(newProc.defaultPrice),
          requiresTooth: newProc.requiresTooth,
          requiresSurface: newProc.requiresSurface,
          isActive: true
        })
      });
      setNewProc({ code: '', name: '', category: 3, defaultDurationMinutes: 30, defaultPrice: '1000', requiresTooth: true, requiresSurface: false });
      setSuccessMsg('Dental procedure added successfully.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed adding procedure.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/clinic/settings', {
        method: 'PUT',
        body: JSON.stringify({
          clinicName: settingsForm.clinicName,
          phone: settingsForm.phone,
          email: settingsForm.email || null,
          address: settingsForm.address,
          taxRegistrationNumber: settingsForm.taxRegistrationNumber || null,
          timeZoneId: settingsForm.timeZoneId,
          defaultSlotMinutes: Number(settingsForm.defaultSlotMinutes),
          currencyCode: settingsForm.currencyCode,
          defaultTaxRatePercent: Number(settingsForm.defaultTaxRatePercent)
        })
      });
      setSuccessMsg('Clinic settings saved successfully.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating clinic settings.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleEmployeeActive = async (emp: Employee) => {
    setError(null);
    try {
      await apiFetch(`/api/employees/${emp.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          userId: emp.userId,
          fullName: emp.fullName,
          jobTitle: emp.jobTitle,
          phone: emp.phone,
          email: emp.email,
          hireDate: emp.hireDate,
          baseSalary: emp.baseSalary,
          isActive: !emp.isActive
        })
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating employee.');
    }
  };

  const toggleProcedureActive = async (proc: Procedure) => {
    setError(null);
    try {
      await apiFetch(`/api/procedures/${proc.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          code: proc.code,
          name: proc.name,
          category: proc.category,
          defaultDurationMinutes: proc.defaultDurationMinutes,
          defaultPrice: proc.defaultPrice,
          requiresTooth: proc.requiresTooth,
          requiresSurface: proc.requiresSurface,
          isActive: !proc.isActive
        })
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating procedure.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Clinic Administration & Security</h1>
        <p className="text-sm text-slate-500">
          {settings ? `${settings.clinicName} · ${settings.address} · Currency: ${settings.currencyCode}` : 'System configuration'}
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs font-bold px-1.5 cursor-pointer" aria-label="Dismiss error">×</button>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between gap-2">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-xs font-bold px-1.5 cursor-pointer" aria-label="Dismiss message">×</button>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'users' as const, label: 'Users & Roles' },
          { id: 'employees' as const, label: 'Employees' },
          { id: 'catalog' as const, label: 'Procedures & Chairs' },
          { id: 'settings' as const, label: 'Clinic Settings' },
          { id: 'audit' as const, label: 'Security Audit Log' }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id);
              setError(null);
              setSuccessMsg(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === t.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateUser} autoComplete="off" className="bg-white p-5 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input required autoComplete="off" placeholder="Full Name" value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input required type="email" autoComplete="off" placeholder="Email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input required type="password" autoComplete="new-password" placeholder="Password (8+ chars)" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white">
              <option value="Admin">Admin</option>
              <option value="Receptionist">Receptionist</option>
              <option value="Doctor">Doctor</option>
              <option value="Accountant">Accountant</option>
            </select>
            <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-semibold cursor-pointer">Create User</button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Roles</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-semibold">{u.fullName}</td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3">{u.roles.join(', ')}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${u.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                        {u.isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRolesUser(u);
                          setSelectedRoles([...u.roles]);
                        }}
                        className="px-2.5 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold cursor-pointer"
                      >
                        Roles
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResettingUser(u);
                          setResetPasswordValue('');
                        }}
                        className="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold cursor-pointer"
                      >
                        Reset Password
                      </button>
                      <button type="button" onClick={() => toggleUserStatus(u)} className="px-3 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-semibold cursor-pointer">
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {empTotalPages > 1 && (
              <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs">
                <button type="button" disabled={empPage <= 1} onClick={() => setEmpPage((p) => p - 1)} className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer">Previous</button>
                <span>Page {empPage} of {empTotalPages}</span>
                <button type="button" disabled={empPage >= empTotalPages} onClick={() => setEmpPage((p) => p + 1)} className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'employees' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateEmployee} className="bg-white p-5 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-6 gap-3">
            <input required placeholder="Full Name" value={newEmp.fullName} onChange={(e) => setNewEmp({ ...newEmp, fullName: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input required placeholder="Job Title" value={newEmp.jobTitle} onChange={(e) => setNewEmp({ ...newEmp, jobTitle: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input required placeholder="Phone" value={newEmp.phone} onChange={(e) => setNewEmp({ ...newEmp, phone: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input type="date" required value={newEmp.hireDate} onChange={(e) => setNewEmp({ ...newEmp, hireDate: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input required type="number" min="0" placeholder="Salary" value={newEmp.baseSalary} onChange={(e) => setNewEmp({ ...newEmp, baseSalary: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-semibold cursor-pointer">Add Employee</button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Job Title</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Hire Date</th>
                  <th className="px-4 py-3 text-right">Base Salary</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-mono text-xs">{e.employeeCode}</td>
                    <td className="px-4 py-3 font-semibold">{e.fullName}</td>
                    <td className="px-4 py-3">{e.jobTitle}</td>
                    <td className="px-4 py-3">{e.phone}</td>
                    <td className="px-4 py-3">{e.hireDate}</td>
                    <td className="px-4 py-3 text-right font-semibold">{e.baseSalary.toLocaleString()} {settings?.currencyCode ?? 'EGP'}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => toggleEmployeeActive(e)} className={`px-2.5 py-0.5 rounded-full text-xs font-semibold cursor-pointer ${e.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                        {e.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {empTotalPages > 1 && (
              <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs">
                <button type="button" disabled={empPage <= 1} onClick={() => setEmpPage((p) => p - 1)} className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer">Previous</button>
                <span>Page {empPage} of {empTotalPages}</span>
                <button type="button" disabled={empPage >= empTotalPages} onClick={() => setEmpPage((p) => p + 1)} className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-800">Dental Chairs / Operatories</h2>
            <form onSubmit={handleCreateOperatory} className="space-y-2">
              <input required placeholder="Code (e.g. CHR-04)" value={newOp.roomCode} onChange={(e) => setNewOp({ ...newOp, roomCode: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs" />
              <input required placeholder="Chair Name" value={newOp.name} onChange={(e) => setNewOp({ ...newOp, name: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs" />
              <button type="submit" className="w-full py-1.5 rounded bg-teal-600 text-white text-xs font-semibold cursor-pointer">+ Add Operatory</button>
            </form>
            <div className="space-y-1.5">
              {operatories.map((o) => (
                <div key={o.id} className="p-2.5 rounded-lg bg-slate-50 flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{o.name}</div>
                    <div className="font-mono text-[11px] text-teal-700">{o.roomCode}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleOperatoryActive(o)}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer ${o.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}
                  >
                    {o.isActive ? 'Active' : 'Inactive'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <form onSubmit={handleCreateProcedure} className="bg-white p-4 rounded-xl border border-slate-200 space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
                <input required placeholder="Code (D9999)" value={newProc.code} onChange={(e) => setNewProc({ ...newProc, code: e.target.value })} className="border border-slate-300 rounded px-2.5 py-1.5 text-xs" />
                <input required placeholder="Procedure Name" value={newProc.name} onChange={(e) => setNewProc({ ...newProc, name: e.target.value })} className="col-span-2 border border-slate-300 rounded px-2.5 py-1.5 text-xs" />
                <select value={newProc.category} onChange={(e) => setNewProc({ ...newProc, category: Number(e.target.value) })} className="border border-slate-300 rounded px-2 py-1.5 text-xs bg-white">
                  <option value={1}>Diagnostic</option>
                  <option value={2}>Preventive</option>
                  <option value={3}>Restorative</option>
                  <option value={4}>Endodontics</option>
                  <option value={5}>Prosthodontics</option>
                  <option value={6}>Oral Surgery</option>
                  <option value={7}>Periodontics</option>
                  <option value={8}>Orthodontics</option>
                </select>
                <input required type="number" min="5" placeholder="Min" title="Duration (minutes)" value={newProc.defaultDurationMinutes} onChange={(e) => setNewProc({ ...newProc, defaultDurationMinutes: Number(e.target.value) })} className="border border-slate-300 rounded px-2.5 py-1.5 text-xs" />
                <input required type="number" min="0" placeholder="Price" value={newProc.defaultPrice} onChange={(e) => setNewProc({ ...newProc, defaultPrice: e.target.value })} className="border border-slate-300 rounded px-2.5 py-1.5 text-xs" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={newProc.requiresTooth} onChange={(e) => setNewProc({ ...newProc, requiresTooth: e.target.checked })} /> Requires Tooth #
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={newProc.requiresSurface} onChange={(e) => setNewProc({ ...newProc, requiresSurface: e.target.checked })} /> Requires Surface
                  </label>
                </div>
                <button type="submit" className="px-4 py-1.5 rounded bg-teal-600 text-white text-xs font-semibold cursor-pointer">+ Add Procedure</button>
              </div>
            </form>

            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Procedure</th>
                    <th className="px-4 py-3">Duration</th>
                    <th className="px-4 py-3 text-right">Default Fee</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {procedures.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 font-mono text-xs font-bold">{p.code}</td>
                      <td className="px-4 py-2.5">{p.name}</td>
                      <td className="px-4 py-2.5">{p.defaultDurationMinutes} min</td>
                      <td className="px-4 py-2.5 text-right font-semibold">{p.defaultPrice.toLocaleString()} {settings?.currencyCode ?? 'EGP'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button type="button" onClick={() => toggleProcedureActive(p)} className={`px-2 py-0.5 rounded-full text-xs font-semibold cursor-pointer ${p.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                          {p.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="bg-white p-6 rounded-xl border border-slate-200 space-y-4 max-w-2xl">
          <h2 className="text-sm font-bold text-slate-800">Clinic Configuration</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Clinic Name</label>
              <input required value={settingsForm.clinicName} onChange={(e) => setSettingsForm({ ...settingsForm, clinicName: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Phone</label>
              <input required value={settingsForm.phone} onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Address</label>
              <input required value={settingsForm.address} onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tax Registration #</label>
              <input value={settingsForm.taxRegistrationNumber} onChange={(e) => setSettingsForm({ ...settingsForm, taxRegistrationNumber: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Default Tax Rate (%)</label>
              <input type="number" min="0" max="100" step="0.01" value={settingsForm.defaultTaxRatePercent} onChange={(e) => setSettingsForm({ ...settingsForm, defaultTaxRatePercent: Number(e.target.value) })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Default Slot Minutes</label>
              <input type="number" min="10" max="120" value={settingsForm.defaultSlotMinutes} onChange={(e) => setSettingsForm({ ...settingsForm, defaultSlotMinutes: Number(e.target.value) })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Currency Code</label>
              <input required value={settingsForm.currencyCode} onChange={(e) => setSettingsForm({ ...settingsForm, currencyCode: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Clinic Time Zone (IANA / Windows ID)</label>
              <input required value={settingsForm.timeZoneId} onChange={(e) => setSettingsForm({ ...settingsForm, timeZoneId: e.target.value })} placeholder="e.g., Africa/Cairo" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
            </div>
          </div>
          <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-semibold cursor-pointer">Save Clinic Settings</button>
        </form>
      )}

      {tab === 'audit' && (
        <div className="space-y-3">
          <div className="bg-white p-3 rounded-xl border border-slate-200 flex gap-3">
            <input
              placeholder="Filter by exact Action (e.g. LoginSuccess, PaymentRecorded)..."
              value={auditActionFilter}
              onChange={(e) => {
                setAuditActionFilter(e.target.value);
                setAuditPage(1);
              }}
              className="flex-1 max-w-md border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
            />
          </div>
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-4 py-3">Timestamp (UTC)</th>
                  <th className="px-4 py-3">User ID</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Entity ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                      No audit log entries match the current filter.
                    </td>
                  </tr>
                ) : auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 font-mono">{new Date(l.timestampUtc).toLocaleString()}</td>
                    <td className="px-4 py-2.5">{l.userId ?? 'Anon'}</td>
                    <td className="px-4 py-2.5 font-semibold text-teal-700">{l.action}</td>
                    <td className="px-4 py-2.5">{l.entityName}</td>
                    <td className="px-4 py-2.5">{l.entityId ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {auditTotalPages > 1 && (
              <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs">
                <button type="button" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => p - 1)} className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer">Previous</button>
                <span>Page {auditPage} of {auditTotalPages}</span>
                <button type="button" disabled={auditPage >= auditTotalPages} onClick={() => setAuditPage((p) => p + 1)} className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            )}
          </div>
        </div>
      )}

      {resettingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setResettingUser(null)}>
          <form onSubmit={handleConfirmResetPassword} onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl border border-slate-200 p-6 w-full max-w-sm space-y-3 shadow-xl">
            <h2 className="text-base font-bold text-slate-900">Reset User Password</h2>
            <p className="text-xs text-slate-500">Set a new password for <strong>{resettingUser.email}</strong>. All existing refresh sessions will be revoked.</p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={resetPasswordValue}
                onChange={(e) => setResetPasswordValue(e.target.value)}
                placeholder="8+ chars, upper/lower/digit/symbol"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setResettingUser(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-amber-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
                {submitting ? 'Resetting...' : 'Reset Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingRolesUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setEditingRolesUser(null)}>
          <form onSubmit={handleConfirmUpdateRoles} onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl border border-slate-200 p-6 w-full max-w-sm space-y-3 shadow-xl">
            <h2 className="text-base font-bold text-slate-900">Manage Roles — {editingRolesUser.fullName}</h2>
            <p className="text-xs text-slate-500">Select one or more clinic roles for {editingRolesUser.email}:</p>
            <div className="space-y-2">
              {['Admin', 'Receptionist', 'Doctor', 'Accountant'].map((role) => (
                <label key={role} className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedRoles.includes(role)}
                    onChange={(e) => {
                      setSelectedRoles((prev) =>
                        e.target.checked ? [...prev, role] : prev.filter((r) => r !== role)
                      );
                    }}
                  />
                  <span>{role}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingRolesUser(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" disabled={submitting || selectedRoles.length === 0} className="px-4 py-1.5 rounded-lg bg-teal-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">
                {submitting ? 'Saving...' : 'Save Roles'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
