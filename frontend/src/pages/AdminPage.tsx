import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  Briefcase,
  ClipboardList,
  KeyRound,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  UserPlus,
  Users
} from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  Checkbox,
  CodePill,
  DataTableContainer,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  PaginationBar,
  SearchInput,
  Select,
  StatCard,
  TabBar,
  Table,
  TableBody,
  TableCell,
  TableEmptyRow,
  TableHead,
  TableHeaderCell,
  TableLoadingRow,
  TableRow
} from '../components/ui';
import { useLanguage, type TranslationKey } from '../i18n';
import type {
  AuditLog,
  ClinicSettings,
  Employee,
  Operatory,
  PagedResult,
  Procedure,
  RoleName,
  UserSummary
} from '../types/api';

type AdminTab = 'users' | 'employees' | 'catalog' | 'settings' | 'audit';

const ALL_ROLES: RoleName[] = ['Admin', 'Receptionist', 'Doctor', 'Accountant'];

const ROLE_LABEL_KEYS: Record<RoleName, TranslationKey> = {
  Admin: 'roles.Admin',
  Receptionist: 'roles.Receptionist',
  Doctor: 'roles.Doctor',
  Accountant: 'roles.Accountant',
  Patient: 'roles.Patient'
};

const PROC_CATEGORY_KEYS: Record<number, TranslationKey> = {
  1: 'procCategory.1',
  2: 'procCategory.2',
  3: 'procCategory.3',
  4: 'procCategory.4',
  5: 'procCategory.5',
  6: 'procCategory.6',
  7: 'procCategory.7',
  8: 'procCategory.8'
};

export function AdminPage() {
  const { t, formatCurrency, formatDate, formatDateTime, formatNumber } = useLanguage();

  const [tab, setTab] = useState<AdminTab>('users');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Core datasets
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [empPage, setEmpPage] = useState(1);
  const [empTotalPages, setEmpTotalPages] = useState(1);
  const [empTotalCount, setEmpTotalCount] = useState(0);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [operatories, setOperatories] = useState<Operatory[]>([]);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditTotalCount, setAuditTotalCount] = useState(0);

  // Search & filter states
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [empSearch, setEmpSearch] = useState('');
  const [procSearch, setProcSearch] = useState('');
  const [procCategoryFilter, setProcCategoryFilter] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('');

  // Modal states
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [showCreateEmp, setShowCreateEmp] = useState(false);
  const [showCreateChair, setShowCreateChair] = useState(false);
  const [showCreateProc, setShowCreateProc] = useState(false);
  const [resettingUser, setResettingUser] = useState<UserSummary | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [editingRolesUser, setEditingRolesUser] = useState<UserSummary | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<RoleName[]>([]);

  // Form states
  const [newUser, setNewUser] = useState<{
    email: string;
    fullName: string;
    password: string;
    role: RoleName;
  }>({ email: '', fullName: '', password: '', role: 'Receptionist' });

  const [newEmp, setNewEmp] = useState({
    fullName: '',
    jobTitle: '',
    phone: '',
    email: '',
    hireDate: new Date().toISOString().slice(0, 10),
    baseSalary: '7000'
  });

  const [newOp, setNewOp] = useState({ roomCode: '', name: '' });

  const [newProc, setNewProc] = useState({
    code: '',
    name: '',
    category: 3,
    defaultDurationMinutes: 30,
    defaultPrice: '1000',
    requiresTooth: true,
    requiresSurface: false
  });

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

  const currency = settings?.currencyCode ?? 'EGP';

  const load = useCallback(
    async (targetEmpPage = empPage) => {
      setLoading(true);
      try {
        const [uRes, eRes, pRes, oRes, sRes] = await Promise.all([
          apiFetch<UserSummary[]>('/api/users'),
          apiFetch<PagedResult<Employee>>(`/api/employees?pageNumber=${targetEmpPage}&pageSize=20`),
          apiFetch<Procedure[]>('/api/procedures'),
          apiFetch<Operatory[]>('/api/clinic/operatories'),
          apiFetch<ClinicSettings>('/api/clinic/settings')
        ]);
        setUsers(uRes);
        setEmployees(eRes.items);
        setEmpTotalPages(Math.max(1, eRes.totalPages));
        setEmpTotalCount(eRes.totalCount);
        setProcedures(pRes);
        setOperatories(oRes);
        setSettings(sRes);
        setSettingsForm({
          clinicName: sRes.clinicName,
          phone: sRes.phone,
          email: sRes.email ?? '',
          address: sRes.address,
          taxRegistrationNumber: sRes.taxRegistrationNumber ?? '',
          timeZoneId: sRes.timeZoneId,
          defaultSlotMinutes: sRes.defaultSlotMinutes,
          currencyCode: sRes.currencyCode,
          defaultTaxRatePercent: sRes.defaultTaxRatePercent
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : t('common.somethingWentWrong'));
      } finally {
        setLoading(false);
      }
    },
    [empPage, t]
  );

  const loadAuditLogs = useCallback(
    async (pageNum = auditPage, actionFilter = auditActionFilter) => {
      setAuditLoading(true);
      try {
        const q = new URLSearchParams({ pageNumber: String(pageNum), pageSize: '25' });
        if (actionFilter.trim()) q.set('action', actionFilter.trim());
        const res = await apiFetch<PagedResult<AuditLog>>(`/api/clinic/audit-logs?${q.toString()}`);
        setAuditLogs(res.items);
        setAuditTotalPages(Math.max(1, res.totalPages));
        setAuditTotalCount(res.totalCount);
      } catch {
        // handled silently on background audit fetch
      } finally {
        setAuditLoading(false);
      }
    },
    [auditPage, auditActionFilter]
  );

  useEffect(() => {
    void load(empPage);
  }, [empPage, load]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAuditLogs(auditPage, auditActionFilter);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [auditActionFilter, auditPage, loadAuditLogs]);

  // Filtered views
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (q && !u.fullName.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) {
        return false;
      }
      if (userRoleFilter && !u.roles.includes(userRoleFilter as RoleName)) {
        return false;
      }
      if (userStatusFilter === 'active' && !u.isActive) return false;
      if (userStatusFilter === 'inactive' && u.isActive) return false;
      return true;
    });
  }, [users, userSearch, userRoleFilter, userStatusFilter]);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.jobTitle.toLowerCase().includes(q) ||
        e.phone.toLowerCase().includes(q)
    );
  }, [employees, empSearch]);

  const filteredProcedures = useMemo(() => {
    const q = procSearch.trim().toLowerCase();
    return procedures.filter((p) => {
      if (q && !p.code.toLowerCase().includes(q) && !p.name.toLowerCase().includes(q)) {
        return false;
      }
      if (procCategoryFilter && p.category !== Number(procCategoryFilter)) {
        return false;
      }
      return true;
    });
  }, [procedures, procSearch, procCategoryFilter]);

  // Real DB statistics derived strictly from loaded records
  const activeUsersCount = users.filter((u) => u.isActive).length;
  const activeChairsCount = operatories.filter((o) => o.isActive).length;
  const activeProcsCount = procedures.filter((p) => p.isActive).length;

  // Handlers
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
      setShowCreateUser(false);
      setSuccessMsg(t('admin.userCreated'));
      await load();
      await loadAuditLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.userCreateFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleUserStatus = async (u: UserSummary) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await apiFetch(`/api/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive })
      });
      setSuccessMsg(t('admin.userStatusUpdated', { name: u.fullName }));
      await load();
      await loadAuditLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.userStatusFailed'));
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
      setSuccessMsg(t('admin.resetPwSuccess', { email: resettingUser.email }));
      setResettingUser(null);
      setResetPasswordValue('');
      await loadAuditLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.resetPwFailed'));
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
      setSuccessMsg(t('admin.rolesUpdated', { name: editingRolesUser.fullName }));
      setEditingRolesUser(null);
      await load();
      await loadAuditLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.rolesFailed'));
    } finally {
      setSubmitting(false);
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
      setNewEmp({
        fullName: '',
        jobTitle: '',
        phone: '',
        email: '',
        hireDate: new Date().toISOString().slice(0, 10),
        baseSalary: '7000'
      });
      setShowCreateEmp(false);
      setSuccessMsg(t('admin.empCreated'));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.empCreateFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleEmployeeActive = async (emp: Employee) => {
    setError(null);
    setSuccessMsg(null);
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
      setSuccessMsg(t('admin.empUpdated'));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.empUpdateFailed'));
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
      setShowCreateChair(false);
      setSuccessMsg(t('admin.chairCreated'));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.chairCreateFailed'));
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
      setSuccessMsg(t('admin.chairUpdated', { code: op.roomCode }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.chairUpdateFailed'));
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
      setNewProc({
        code: '',
        name: '',
        category: 3,
        defaultDurationMinutes: 30,
        defaultPrice: '1000',
        requiresTooth: true,
        requiresSurface: false
      });
      setShowCreateProc(false);
      setSuccessMsg(t('admin.procCreated'));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.procCreateFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleProcedureActive = async (proc: Procedure) => {
    setError(null);
    setSuccessMsg(null);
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
      setSuccessMsg(t('admin.procUpdated', { code: proc.code }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.procUpdateFailed'));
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
      setSuccessMsg(t('admin.settingsSaved'));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.settingsFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('admin.title')}
        subtitle={
          settings
            ? `${settings.clinicName} · ${settings.address} · ${settings.currencyCode}`
            : t('admin.subtitleFallback')
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="w-4 h-4" />}
            onClick={() => {
              void load();
              void loadAuditLogs();
            }}
          >
            {t('common.refresh')}
          </Button>
        }
      />

      {/* Real Admin KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label={t('admin.kpiUsers')}
          value={formatNumber(users.length)}
          helper={t('admin.kpiUsersHelper', {
            active: formatNumber(activeUsersCount),
            total: formatNumber(users.length)
          })}
          tone="clinical"
          icon={<Users className="w-5 h-5" />}
        />
        <StatCard
          label={t('admin.kpiEmployees')}
          value={formatNumber(empTotalCount)}
          helper={t('admin.kpiEmployeesHelper', {
            page: formatNumber(empPage),
            totalPages: formatNumber(empTotalPages)
          })}
          tone="info"
          icon={<Briefcase className="w-5 h-5" />}
        />
        <StatCard
          label={t('admin.kpiChairs')}
          value={formatNumber(operatories.length)}
          helper={t('admin.kpiChairsHelper', { active: formatNumber(activeChairsCount) })}
          tone="healthy"
          icon={<Armchair className="w-5 h-5" />}
        />
        <StatCard
          label={t('admin.kpiProcedures')}
          value={formatNumber(procedures.length)}
          helper={t('admin.kpiProceduresHelper', { active: formatNumber(activeProcsCount) })}
          tone="neutral"
          icon={<ClipboardList className="w-5 h-5" />}
        />
      </div>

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

      <TabBar<AdminTab>
        activeId={tab}
        onChange={(next) => {
          setTab(next);
          setError(null);
          setSuccessMsg(null);
        }}
        tabs={[
          { id: 'users', label: t('admin.tabUsers'), icon: <Users className="w-4 h-4" />, count: users.length },
          { id: 'employees', label: t('admin.tabEmployees'), icon: <Briefcase className="w-4 h-4" />, count: empTotalCount },
          { id: 'catalog', label: t('admin.tabCatalog'), icon: <ClipboardList className="w-4 h-4" />, count: procedures.length },
          { id: 'settings', label: t('admin.tabSettings'), icon: <Settings className="w-4 h-4" /> },
          { id: 'audit', label: t('admin.tabAudit'), icon: <ShieldCheck className="w-4 h-4" />, count: auditTotalCount }
        ]}
      />

      {/* ====================================================================
          TAB 1: USERS & ROLES
         ==================================================================== */}
      {tab === 'users' && (
        <DataTableContainer
          toolbar={
            <>
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
                <SearchInput
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  onClear={() => setUserSearch('')}
                  placeholder={t('admin.usersSearchPlaceholder')}
                  className="w-full sm:w-64"
                />
                <Select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className="w-full sm:w-44"
                >
                  <option value="">{t('admin.usersRoleFilterAll')}</option>
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t(ROLE_LABEL_KEYS[r])}
                    </option>
                  ))}
                </Select>
                <Select
                  value={userStatusFilter}
                  onChange={(e) =>
                    setUserStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
                  }
                  className="w-full sm:w-40"
                >
                  <option value="all">{t('admin.usersStatusFilterAll')}</option>
                  <option value="active">{t('common.active')}</option>
                  <option value="inactive">{t('common.deactivated')}</option>
                </Select>
                {(userSearch || userRoleFilter || userStatusFilter !== 'all') && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setUserSearch('');
                      setUserRoleFilter('');
                      setUserStatusFilter('all');
                    }}
                  >
                    {t('common.clearFilters')}
                  </Button>
                )}
              </div>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<UserPlus className="w-4 h-4" />}
                onClick={() => setShowCreateUser(true)}
              >
                {t('admin.usersAddButton')}
              </Button>
            </>
          }
        >
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('admin.colName')}</TableHeaderCell>
                <TableHeaderCell>{t('admin.colEmail')}</TableHeaderCell>
                <TableHeaderCell>{t('admin.colRoles')}</TableHeaderCell>
                <TableHeaderCell>{t('common.status')}</TableHeaderCell>
                <TableHeaderCell align="end">{t('common.actions')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableLoadingRow colSpan={5} rows={4} />
              ) : filteredUsers.length === 0 ? (
                <TableEmptyRow colSpan={5} message={t('admin.usersEmpty')} />
              ) : (
                filteredUsers.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-semibold text-ink-950">{u.fullName}</TableCell>
                    <TableCell muted>
                      <span dir="ltr" className="inline-block">
                        {u.email}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {u.roles.map((r) => (
                          <Badge key={r} variant={r === 'Admin' ? 'primary' : 'info'} size="xs">
                            {t(ROLE_LABEL_KEYS[r])}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.isActive ? 'success' : 'danger'} dot size="xs">
                        {u.isActive ? t('common.active') : t('common.deactivated')}
                      </Badge>
                    </TableCell>
                    <TableCell align="end">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <Button
                          size="xs"
                          variant="outline"
                          leftIcon={<Shield className="w-3 h-3" />}
                          onClick={() => {
                            setEditingRolesUser(u);
                            setSelectedRoles([...u.roles]);
                          }}
                        >
                          {t('admin.btnManageRoles')}
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          leftIcon={<KeyRound className="w-3 h-3" />}
                          onClick={() => {
                            setResettingUser(u);
                            setResetPasswordValue('');
                          }}
                        >
                          {t('admin.btnResetPassword')}
                        </Button>
                        <Button
                          size="xs"
                          variant={u.isActive ? 'ghost' : 'success'}
                          onClick={() => void toggleUserStatus(u)}
                        >
                          {u.isActive ? t('common.deactivate') : t('common.activate')}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </DataTableContainer>
      )}

      {/* ====================================================================
          TAB 2: EMPLOYEES
         ==================================================================== */}
      {tab === 'employees' && (
        <DataTableContainer
          toolbar={
            <>
              <SearchInput
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                onClear={() => setEmpSearch('')}
                placeholder={t('admin.empSearchPlaceholder')}
                className="w-full sm:w-80"
              />
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={() => setShowCreateEmp(true)}
              >
                {t('admin.empAddButton')}
              </Button>
            </>
          }
          footer={
            <PaginationBar
              pageNumber={empPage}
              totalPages={empTotalPages}
              totalCount={empTotalCount}
              pageSize={20}
              onPageChange={setEmpPage}
            />
          }
        >
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('admin.colCode')}</TableHeaderCell>
                <TableHeaderCell>{t('admin.colName')}</TableHeaderCell>
                <TableHeaderCell>{t('admin.colJobTitle')}</TableHeaderCell>
                <TableHeaderCell>{t('admin.colPhone')}</TableHeaderCell>
                <TableHeaderCell>{t('admin.colHireDate')}</TableHeaderCell>
                <TableHeaderCell align="end">{t('admin.colBaseSalary')}</TableHeaderCell>
                <TableHeaderCell align="end">{t('common.status')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableLoadingRow colSpan={7} rows={4} />
              ) : filteredEmployees.length === 0 ? (
                <TableEmptyRow colSpan={7} message={t('admin.empEmpty')} />
              ) : (
                filteredEmployees.map((emp) => (
                  <TableRow key={emp.id}>
                    <TableCell>
                      <CodePill code={emp.employeeCode} />
                    </TableCell>
                    <TableCell className="font-semibold text-ink-950">{emp.fullName}</TableCell>
                    <TableCell muted>{emp.jobTitle}</TableCell>
                    <TableCell muted>
                      <span dir="ltr" className="inline-block dcms-tabular">
                        {emp.phone}
                      </span>
                    </TableCell>
                    <TableCell muted className="dcms-tabular">
                      {formatDate(emp.hireDate)}
                    </TableCell>
                    <TableCell align="end" numeric>
                      {formatCurrency(emp.baseSalary, currency)}
                    </TableCell>
                    <TableCell align="end">
                      <Button
                        size="xs"
                        variant={emp.isActive ? 'outline' : 'ghost'}
                        onClick={() => void toggleEmployeeActive(emp)}
                      >
                        <Badge variant={emp.isActive ? 'success' : 'danger'} dot size="xs">
                          {emp.isActive ? t('common.active') : t('common.inactive')}
                        </Badge>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </DataTableContainer>
      )}

      {/* ====================================================================
          TAB 3: PROCEDURES & CHAIRS CATALOG
         ==================================================================== */}
      {tab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Operatory Chairs */}
          <Card className="lg:col-span-4">
            <CardHeader
              title={t('admin.chairsTitle')}
              subtitle={t('admin.chairsSubtitle')}
              action={
                <Button
                  size="xs"
                  variant="primary"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setShowCreateChair(true)}
                >
                  {t('admin.chairsAddButton')}
                </Button>
              }
            />
            {operatories.length === 0 ? (
              <EmptyState
                icon={<Armchair className="w-5 h-5" />}
                title={t('admin.chairsEmpty')}
              />
            ) : (
              <div className="space-y-2">
                {operatories.map((op) => (
                  <div
                    key={op.id}
                    className="p-3 rounded-[10px] bg-porcelain-50 border border-porcelain-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-semibold text-ink-950 truncate">{op.name}</div>
                      <CodePill code={op.roomCode} />
                    </div>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => void toggleOperatoryActive(op)}
                    >
                      <Badge variant={op.isActive ? 'success' : 'danger'} dot size="xs">
                        {op.isActive ? t('common.active') : t('common.inactive')}
                      </Badge>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Procedure Fee Catalog */}
          <div className="lg:col-span-8">
            <DataTableContainer
              toolbar={
                <>
                  <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
                    <SearchInput
                      value={procSearch}
                      onChange={(e) => setProcSearch(e.target.value)}
                      onClear={() => setProcSearch('')}
                      placeholder={t('admin.procsSearchPlaceholder')}
                      className="w-full sm:w-60"
                    />
                    <Select
                      value={procCategoryFilter}
                      onChange={(e) => setProcCategoryFilter(e.target.value)}
                      className="w-full sm:w-44"
                    >
                      <option value="">{t('admin.procsCategoryAll')}</option>
                      {Object.entries(PROC_CATEGORY_KEYS).map(([val, key]) => (
                        <option key={val} value={val}>
                          {t(key)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<Plus className="w-4 h-4" />}
                    onClick={() => setShowCreateProc(true)}
                  >
                    {t('admin.procsAddButton')}
                  </Button>
                </>
              }
            >
              <Table>
                <TableHead>
                  <tr>
                    <TableHeaderCell>{t('admin.colCode')}</TableHeaderCell>
                    <TableHeaderCell>{t('admin.colProcedure')}</TableHeaderCell>
                    <TableHeaderCell>{t('admin.colCategory')}</TableHeaderCell>
                    <TableHeaderCell align="center">{t('admin.colDuration')}</TableHeaderCell>
                    <TableHeaderCell align="end">{t('admin.colDefaultFee')}</TableHeaderCell>
                    <TableHeaderCell align="end">{t('common.status')}</TableHeaderCell>
                  </tr>
                </TableHead>
                <TableBody>
                  {loading ? (
                    <TableLoadingRow colSpan={6} rows={4} />
                  ) : filteredProcedures.length === 0 ? (
                    <TableEmptyRow colSpan={6} message={t('admin.procsEmpty')} />
                  ) : (
                    filteredProcedures.map((proc) => {
                      const catKey = PROC_CATEGORY_KEYS[proc.category];
                      return (
                        <TableRow key={proc.id}>
                          <TableCell>
                            <CodePill code={proc.code} />
                          </TableCell>
                          <TableCell className="font-semibold text-ink-950">{proc.name}</TableCell>
                          <TableCell>
                            <Badge variant="neutral" size="xs">
                              {catKey ? t(catKey) : `#${proc.category}`}
                            </Badge>
                          </TableCell>
                          <TableCell align="center" numeric muted>
                            {t('common.minutesShort', { count: formatNumber(proc.defaultDurationMinutes) })}
                          </TableCell>
                          <TableCell align="end" numeric>
                            {formatCurrency(proc.defaultPrice, currency)}
                          </TableCell>
                          <TableCell align="end">
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() => void toggleProcedureActive(proc)}
                            >
                              <Badge variant={proc.isActive ? 'success' : 'danger'} dot size="xs">
                                {proc.isActive ? t('common.active') : t('common.inactive')}
                              </Badge>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </DataTableContainer>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 4: CLINIC SETTINGS
         ==================================================================== */}
      {tab === 'settings' && (
        <Card className="max-w-3xl">
          <CardHeader
            title={t('admin.settingsTitle')}
            subtitle={t('admin.settingsSubtitle')}
          />
          <form onSubmit={handleSaveSettings} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label={t('admin.fieldClinicName')} htmlFor="set-name" required>
                <Input
                  id="set-name"
                  required
                  value={settingsForm.clinicName}
                  onChange={(e) => setSettingsForm({ ...settingsForm, clinicName: e.target.value })}
                />
              </FormField>

              <FormField label={t('admin.fieldClinicPhone')} htmlFor="set-phone" required>
                <Input
                  id="set-phone"
                  required
                  value={settingsForm.phone}
                  onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                />
              </FormField>

              <FormField label={t('admin.fieldClinicEmail')} htmlFor="set-email">
                <Input
                  id="set-email"
                  type="email"
                  value={settingsForm.email}
                  onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                  placeholder="clinic@example.com"
                />
              </FormField>

              <FormField label={t('admin.fieldTaxNumber')} htmlFor="set-tax-id">
                <Input
                  id="set-tax-id"
                  value={settingsForm.taxRegistrationNumber}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, taxRegistrationNumber: e.target.value })
                  }
                />
              </FormField>

              <FormField
                label={t('admin.fieldClinicAddress')}
                htmlFor="set-address"
                required
                className="sm:col-span-2"
              >
                <Input
                  id="set-address"
                  required
                  value={settingsForm.address}
                  onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                />
              </FormField>

              <FormField label={t('admin.fieldCurrencyCode')} htmlFor="set-currency" required>
                <Input
                  id="set-currency"
                  required
                  maxLength={10}
                  value={settingsForm.currencyCode}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, currencyCode: e.target.value })
                  }
                />
              </FormField>

              <FormField label={t('admin.fieldTaxRate')} htmlFor="set-tax-rate">
                <Input
                  id="set-tax-rate"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={settingsForm.defaultTaxRatePercent}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      defaultTaxRatePercent: Number(e.target.value)
                    })
                  }
                />
              </FormField>

              <FormField label={t('admin.fieldSlotMinutes')} htmlFor="set-slot" required>
                <Input
                  id="set-slot"
                  type="number"
                  min={10}
                  max={120}
                  required
                  value={settingsForm.defaultSlotMinutes}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      defaultSlotMinutes: Number(e.target.value)
                    })
                  }
                />
              </FormField>

              <FormField label={t('admin.fieldTimeZone')} htmlFor="set-tz" required>
                <Input
                  id="set-tz"
                  required
                  value={settingsForm.timeZoneId}
                  onChange={(e) => setSettingsForm({ ...settingsForm, timeZoneId: e.target.value })}
                  placeholder="Africa/Cairo"
                />
              </FormField>
            </div>

            <div className="pt-2 border-t border-porcelain-200 flex justify-end">
              <Button type="submit" variant="primary" loading={submitting}>
                {t('admin.btnSaveSettings')}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* ====================================================================
          TAB 5: SECURITY AUDIT LOG
         ==================================================================== */}
      {tab === 'audit' && (
        <DataTableContainer
          toolbar={
            <SearchInput
              value={auditActionFilter}
              onChange={(e) => {
                setAuditActionFilter(e.target.value);
                setAuditPage(1);
              }}
              onClear={() => {
                setAuditActionFilter('');
                setAuditPage(1);
              }}
              placeholder={t('admin.auditSearchPlaceholder')}
              className="w-full sm:w-96"
            />
          }
          footer={
            <PaginationBar
              pageNumber={auditPage}
              totalPages={auditTotalPages}
              totalCount={auditTotalCount}
              pageSize={25}
              onPageChange={setAuditPage}
            />
          }
        >
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('admin.colTimestamp')}</TableHeaderCell>
                <TableHeaderCell>{t('admin.colUserId')}</TableHeaderCell>
                <TableHeaderCell>{t('admin.colAction')}</TableHeaderCell>
                <TableHeaderCell>{t('admin.colEntity')}</TableHeaderCell>
                <TableHeaderCell>{t('admin.colEntityId')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {auditLoading ? (
                <TableLoadingRow colSpan={5} rows={5} />
              ) : auditLogs.length === 0 ? (
                <TableEmptyRow colSpan={5} message={t('admin.auditEmpty')} />
              ) : (
                auditLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell muted className="text-xs dcms-tabular whitespace-nowrap">
                      {formatDateTime(log.timestampUtc)}
                    </TableCell>
                    <TableCell>
                      {log.userId !== null ? (
                        <CodePill code={`#${log.userId}`} />
                      ) : (
                        <span className="text-xs text-ink-500">{t('admin.auditAnon')}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="primary" size="xs" className="font-mono">
                        <span dir="ltr">{log.action}</span>
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs font-medium text-ink-700">
                      <span dir="ltr" className="inline-block">
                        {log.entityName}
                      </span>
                    </TableCell>
                    <TableCell muted className="font-mono text-xs">
                      <span dir="ltr" className="inline-block">
                        {log.entityId ?? '—'}
                      </span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </DataTableContainer>
      )}

      {/* ====================================================================
          MODALS (CREATE USER, RESET PASSWORD, MANAGE ROLES, EMPLOYEE, CHAIR, PROCEDURE)
         ==================================================================== */}
      <Modal
        open={showCreateUser}
        onClose={() => setShowCreateUser(false)}
        title={t('admin.createUserTitle')}
        description={t('admin.createUserDesc')}
        size="md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreateUser(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="admin-create-user-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('admin.btnCreateUser')}
            </Button>
          </>
        }
      >
        <form
          id="admin-create-user-form"
          onSubmit={handleCreateUser}
          autoComplete="off"
          className="space-y-4"
        >
          <FormField label={t('admin.fieldFullName')} htmlFor="nu-name" required>
            <Input
              id="nu-name"
              required
              autoComplete="off"
              value={newUser.fullName}
              onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
            />
          </FormField>
          <FormField label={t('admin.fieldEmail')} htmlFor="nu-email" required>
            <Input
              id="nu-email"
              type="email"
              required
              autoComplete="off"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
            />
          </FormField>
          <FormField
            label={t('admin.fieldPassword')}
            htmlFor="nu-pw"
            required
            hint={t('admin.fieldPasswordHint')}
          >
            <Input
              id="nu-pw"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
            />
          </FormField>
          <FormField label={t('admin.fieldInitialRole')} htmlFor="nu-role" required>
            <Select
              id="nu-role"
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value as RoleName })}
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(ROLE_LABEL_KEYS[r])}
                </option>
              ))}
            </Select>
          </FormField>
        </form>
      </Modal>

      <Modal
        open={Boolean(resettingUser)}
        onClose={() => setResettingUser(null)}
        title={t('admin.resetPwTitle')}
        description={
          resettingUser ? t('admin.resetPwDesc', { email: resettingUser.email }) : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setResettingUser(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="admin-reset-pw-form"
              variant="warning"
              size="sm"
              loading={submitting}
            >
              {t('admin.btnResetPassword')}
            </Button>
          </>
        }
      >
        <form id="admin-reset-pw-form" onSubmit={handleConfirmResetPassword} className="space-y-3">
          <FormField
            label={t('account.newPassword')}
            htmlFor="admin-reset-pw-input"
            required
            hint={t('account.newPasswordHint')}
          >
            <Input
              id="admin-reset-pw-input"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={resetPasswordValue}
              onChange={(e) => setResetPasswordValue(e.target.value)}
              placeholder={t('account.newPasswordPlaceholder')}
            />
          </FormField>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingRolesUser)}
        onClose={() => setEditingRolesUser(null)}
        title={
          editingRolesUser
            ? t('admin.rolesModalTitle', { name: editingRolesUser.fullName })
            : ''
        }
        description={
          editingRolesUser
            ? t('admin.rolesModalDesc', { email: editingRolesUser.email })
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditingRolesUser(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="admin-roles-form"
              variant="primary"
              size="sm"
              disabled={selectedRoles.length === 0}
              loading={submitting}
            >
              {t('admin.btnSaveRoles')}
            </Button>
          </>
        }
      >
        <form id="admin-roles-form" onSubmit={handleConfirmUpdateRoles} className="space-y-2.5">
          {ALL_ROLES.map((role) => (
            <div key={role} className="p-2.5 rounded-[10px] border border-porcelain-200 bg-porcelain-50/60">
              <Checkbox
                label={t(ROLE_LABEL_KEYS[role])}
                checked={selectedRoles.includes(role)}
                onChange={(e) => {
                  setSelectedRoles((prev) =>
                    e.target.checked ? [...prev, role] : prev.filter((r) => r !== role)
                  );
                }}
              />
            </div>
          ))}
        </form>
      </Modal>

      <Modal
        open={showCreateEmp}
        onClose={() => setShowCreateEmp(false)}
        title={t('admin.createEmpTitle')}
        description={t('admin.createEmpDesc')}
        size="md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreateEmp(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="admin-create-emp-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('admin.empAddButton')}
            </Button>
          </>
        }
      >
        <form id="admin-create-emp-form" onSubmit={handleCreateEmployee} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label={t('admin.fieldFullName')} htmlFor="ne-name" required>
            <Input
              id="ne-name"
              required
              value={newEmp.fullName}
              onChange={(e) => setNewEmp({ ...newEmp, fullName: e.target.value })}
            />
          </FormField>
          <FormField label={t('admin.fieldJobTitle')} htmlFor="ne-title" required>
            <Input
              id="ne-title"
              required
              value={newEmp.jobTitle}
              onChange={(e) => setNewEmp({ ...newEmp, jobTitle: e.target.value })}
            />
          </FormField>
          <FormField label={t('admin.colPhone')} htmlFor="ne-phone" required>
            <Input
              id="ne-phone"
              required
              value={newEmp.phone}
              onChange={(e) => setNewEmp({ ...newEmp, phone: e.target.value })}
            />
          </FormField>
          <FormField label={t('admin.fieldEmail')} htmlFor="ne-email">
            <Input
              id="ne-email"
              type="email"
              value={newEmp.email}
              onChange={(e) => setNewEmp({ ...newEmp, email: e.target.value })}
            />
          </FormField>
          <FormField label={t('admin.fieldHireDate')} htmlFor="ne-date" required>
            <Input
              id="ne-date"
              type="date"
              required
              value={newEmp.hireDate}
              onChange={(e) => setNewEmp({ ...newEmp, hireDate: e.target.value })}
            />
          </FormField>
          <FormField label={`${t('admin.fieldBaseSalary')} (${currency})`} htmlFor="ne-salary" required>
            <Input
              id="ne-salary"
              type="number"
              min={0}
              required
              value={newEmp.baseSalary}
              onChange={(e) => setNewEmp({ ...newEmp, baseSalary: e.target.value })}
            />
          </FormField>
        </form>
      </Modal>

      <Modal
        open={showCreateChair}
        onClose={() => setShowCreateChair(false)}
        title={t('admin.createChairTitle')}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreateChair(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="admin-create-chair-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('admin.chairsAddButton')}
            </Button>
          </>
        }
      >
        <form id="admin-create-chair-form" onSubmit={handleCreateOperatory} className="space-y-4">
          <FormField label={t('admin.fieldRoomCode')} htmlFor="nc-code" required>
            <Input
              id="nc-code"
              required
              placeholder={t('admin.fieldRoomCodePlaceholder')}
              value={newOp.roomCode}
              onChange={(e) => setNewOp({ ...newOp, roomCode: e.target.value })}
            />
          </FormField>
          <FormField label={t('admin.fieldChairName')} htmlFor="nc-name" required>
            <Input
              id="nc-name"
              required
              placeholder={t('admin.fieldChairNamePlaceholder')}
              value={newOp.name}
              onChange={(e) => setNewOp({ ...newOp, name: e.target.value })}
            />
          </FormField>
        </form>
      </Modal>

      <Modal
        open={showCreateProc}
        onClose={() => setShowCreateProc(false)}
        title={t('admin.createProcTitle')}
        size="md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreateProc(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="admin-create-proc-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('admin.procsAddButton')}
            </Button>
          </>
        }
      >
        <form id="admin-create-proc-form" onSubmit={handleCreateProcedure} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={t('admin.fieldProcCode')} htmlFor="np-code" required>
              <Input
                id="np-code"
                required
                placeholder={t('admin.fieldProcCodePlaceholder')}
                value={newProc.code}
                onChange={(e) => setNewProc({ ...newProc, code: e.target.value })}
              />
            </FormField>
            <FormField label={t('admin.fieldProcCategory')} htmlFor="np-cat" required>
              <Select
                id="np-cat"
                value={newProc.category}
                onChange={(e) => setNewProc({ ...newProc, category: Number(e.target.value) })}
              >
                {Object.entries(PROC_CATEGORY_KEYS).map(([val, key]) => (
                  <option key={val} value={val}>
                    {t(key)}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField
              label={t('admin.fieldProcName')}
              htmlFor="np-name"
              required
              className="sm:col-span-2"
            >
              <Input
                id="np-name"
                required
                value={newProc.name}
                onChange={(e) => setNewProc({ ...newProc, name: e.target.value })}
              />
            </FormField>
            <FormField label={t('admin.fieldProcDuration')} htmlFor="np-dur" required>
              <Input
                id="np-dur"
                type="number"
                min={5}
                required
                value={newProc.defaultDurationMinutes}
                onChange={(e) =>
                  setNewProc({ ...newProc, defaultDurationMinutes: Number(e.target.value) })
                }
              />
            </FormField>
            <FormField label={`${t('admin.fieldProcPrice')} (${currency})`} htmlFor="np-price" required>
              <Input
                id="np-price"
                type="number"
                min={0}
                required
                value={newProc.defaultPrice}
                onChange={(e) => setNewProc({ ...newProc, defaultPrice: e.target.value })}
              />
            </FormField>
          </div>
          <div className="flex flex-wrap gap-5 pt-2 border-t border-porcelain-200">
            <Checkbox
              label={t('admin.fieldRequiresTooth')}
              checked={newProc.requiresTooth}
              onChange={(e) => setNewProc({ ...newProc, requiresTooth: e.target.checked })}
            />
            <Checkbox
              label={t('admin.fieldRequiresSurface')}
              checked={newProc.requiresSurface}
              onChange={(e) => setNewProc({ ...newProc, requiresSurface: e.target.checked })}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
