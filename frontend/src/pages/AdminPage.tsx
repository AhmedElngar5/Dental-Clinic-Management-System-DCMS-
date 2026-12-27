import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  ConfirmDialog,
  DataTableContainer,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  PaginationBar,
  PasswordInput,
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
import {
  STRONG_PASSWORD_REGEX,
  toLocalIsoDate,
  useDebouncedValue
} from '../utils/clinical';

type AdminTab = 'users' | 'employees' | 'catalog' | 'settings' | 'audit';

type PendingToggle =
  | { kind: 'user'; item: UserSummary }
  | { kind: 'employee'; item: Employee }
  | { kind: 'operatory'; item: Operatory }
  | { kind: 'procedure'; item: Procedure };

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
  const [empLoading, setEmpLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pendingToggle, setPendingToggle] = useState<PendingToggle | null>(null);

  const settingsDirtyRef = useRef(false);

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
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditTotalCount, setAuditTotalCount] = useState(0);

  // Search & filter states
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [empSearch, setEmpSearch] = useState('');
  const debouncedEmpSearch = useDebouncedValue(empSearch, 300);
  const [procSearch, setProcSearch] = useState('');
  const [procCategoryFilter, setProcCategoryFilter] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const debouncedAuditAction = useDebouncedValue(auditActionFilter, 300);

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

  const [newEmp, setNewEmp] = useState(() => ({
    fullName: '',
    jobTitle: '',
    phone: '',
    email: '',
    hireDate: toLocalIsoDate(),
    baseSalary: '7000'
  }));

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

  const loadUsers = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const uRes = await apiFetch<UserSummary[]>('/api/users', { signal });
        if (!signal?.aborted) setUsers(uRes);
      } catch (err) {
        if (!signal?.aborted) {
          setError(err instanceof Error ? err.message : t('common.loadFailed'));
        }
      }
    },
    [t]
  );

  const loadEmployees = useCallback(
    async (targetEmpPage = empPage, searchText = debouncedEmpSearch, signal?: AbortSignal) => {
      setEmpLoading(true);
      try {
        const q = new URLSearchParams({
          pageNumber: String(targetEmpPage),
          pageSize: '20'
        });
        if (searchText.trim()) q.set('search', searchText.trim());
        const eRes = await apiFetch<PagedResult<Employee>>(`/api/employees?${q.toString()}`, {
          signal
        });
        if (!signal?.aborted) {
          setEmployees(eRes.items);
          setEmpTotalPages(Math.max(1, eRes.totalPages));
          setEmpTotalCount(eRes.totalCount);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setError(err instanceof Error ? err.message : t('common.loadFailed'));
        }
      } finally {
        if (!signal?.aborted) setEmpLoading(false);
      }
    },
    [empPage, debouncedEmpSearch, t]
  );

  const loadCatalog = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const [pRes, oRes] = await Promise.all([
          apiFetch<Procedure[]>('/api/procedures', { signal }),
          apiFetch<Operatory[]>('/api/clinic/operatories', { signal })
        ]);
        if (!signal?.aborted) {
          setProcedures(pRes);
          setOperatories(oRes);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setError(err instanceof Error ? err.message : t('common.loadFailed'));
        }
      }
    },
    [t]
  );

  const loadSettings = useCallback(
    async (force = false, signal?: AbortSignal) => {
      try {
        const sRes = await apiFetch<ClinicSettings>('/api/clinic/settings', { signal });
        if (signal?.aborted) return;
        setSettings(sRes);
        if (force || !settingsDirtyRef.current) {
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
          settingsDirtyRef.current = false;
        }
      } catch (err) {
        if (!signal?.aborted) {
          setError(err instanceof Error ? err.message : t('common.loadFailed'));
        }
      }
    },
    [t]
  );

  const loadAuditLogs = useCallback(
    async (pageNum = auditPage, actionFilter = debouncedAuditAction, signal?: AbortSignal) => {
      setAuditLoading(true);
      setAuditError(null);
      try {
        const q = new URLSearchParams({ pageNumber: String(pageNum), pageSize: '25' });
        if (actionFilter.trim()) q.set('action', actionFilter.trim());
        const res = await apiFetch<PagedResult<AuditLog>>(`/api/clinic/audit-logs?${q.toString()}`, {
          signal
        });
        if (!signal?.aborted) {
          setAuditLogs(res.items);
          setAuditTotalPages(Math.max(1, res.totalPages));
          setAuditTotalCount(res.totalCount);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setAuditError(err instanceof Error ? err.message : t('common.loadFailed'));
        }
      } finally {
        if (!signal?.aborted) setAuditLoading(false);
      }
    },
    [auditPage, debouncedAuditAction, t]
  );

  const refreshAll = useCallback(
    async (forceSettings = false, signal?: AbortSignal) => {
      setLoading(true);
      await Promise.all([
        loadUsers(signal),
        loadCatalog(signal),
        loadSettings(forceSettings, signal)
      ]);
      if (!signal?.aborted) setLoading(false);
    },
    [loadUsers, loadCatalog, loadSettings]
  );

  useEffect(() => {
    const controller = new AbortController();
    void refreshAll(false, controller.signal);
    return () => controller.abort();
  }, [refreshAll]);

  useEffect(() => {
    const controller = new AbortController();
    void loadEmployees(empPage, debouncedEmpSearch, controller.signal);
    return () => controller.abort();
  }, [empPage, debouncedEmpSearch, loadEmployees]);

  useEffect(() => {
    if (tab !== 'audit') return;
    const controller = new AbortController();
    void loadAuditLogs(auditPage, debouncedAuditAction, controller.signal);
    return () => controller.abort();
  }, [tab, auditPage, debouncedAuditAction, loadAuditLogs]);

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
    setModalError(null);
    setError(null);
    setSuccessMsg(null);
    if (!STRONG_PASSWORD_REGEX.test(newUser.password)) {
      setModalError(t('admin.fieldPasswordHint'));
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          email: newUser.email.trim(),
          fullName: newUser.fullName.trim(),
          password: newUser.password,
          roles: [newUser.role]
        })
      });
      setNewUser({ email: '', fullName: '', password: '', role: 'Receptionist' });
      setShowCreateUser(false);
      setSuccessMsg(t('admin.userCreated'));
      await loadUsers();
      if (tab === 'audit') await loadAuditLogs();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('admin.userCreateFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!pendingToggle || submitting) return;
    setModalError(null);
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      if (pendingToggle.kind === 'user') {
        const u = pendingToggle.item;
        await apiFetch(`/api/users/${u.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ isActive: !u.isActive })
        });
        setSuccessMsg(t('admin.userStatusUpdated', { name: u.fullName }));
        await loadUsers();
        if (tab === 'audit') await loadAuditLogs();
      } else if (pendingToggle.kind === 'employee') {
        const emp = pendingToggle.item;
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
        await loadEmployees(empPage, debouncedEmpSearch);
      } else if (pendingToggle.kind === 'operatory') {
        const op = pendingToggle.item;
        await apiFetch(`/api/clinic/operatories/${op.id}`, {
          method: 'PUT',
          body: JSON.stringify({ roomCode: op.roomCode, name: op.name, isActive: !op.isActive })
        });
        setSuccessMsg(t('admin.chairUpdated', { code: op.roomCode }));
        await loadCatalog();
      } else {
        const proc = pendingToggle.item;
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
        await loadCatalog();
      }
      setPendingToggle(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('common.somethingWentWrong'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingUser || !resetPasswordValue || submitting) return;
    setModalError(null);
    setError(null);
    setSuccessMsg(null);
    if (!STRONG_PASSWORD_REGEX.test(resetPasswordValue)) {
      setModalError(t('account.newPasswordHint'));
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/users/${resettingUser.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPasswordValue })
      });
      setSuccessMsg(t('admin.resetPwSuccess', { email: resettingUser.email }));
      setResettingUser(null);
      setResetPasswordValue('');
      if (tab === 'audit') await loadAuditLogs();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('admin.resetPwFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmUpdateRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRolesUser || selectedRoles.length === 0 || submitting) return;
    setModalError(null);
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
      await loadUsers();
      if (tab === 'audit') await loadAuditLogs();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('admin.rolesFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setModalError(null);
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/employees', {
        method: 'POST',
        body: JSON.stringify({
          userId: null,
          fullName: newEmp.fullName.trim(),
          jobTitle: newEmp.jobTitle.trim(),
          phone: newEmp.phone.trim(),
          email: newEmp.email.trim() || null,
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
        hireDate: toLocalIsoDate(),
        baseSalary: '7000'
      });
      setShowCreateEmp(false);
      setSuccessMsg(t('admin.empCreated'));
      await loadEmployees(empPage, debouncedEmpSearch);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('admin.empCreateFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateOperatory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setModalError(null);
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/clinic/operatories', {
        method: 'POST',
        body: JSON.stringify({
          roomCode: newOp.roomCode.trim(),
          name: newOp.name.trim(),
          isActive: true
        })
      });
      setNewOp({ roomCode: '', name: '' });
      setShowCreateChair(false);
      setSuccessMsg(t('admin.chairCreated'));
      await loadCatalog();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('admin.chairCreateFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateProcedure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setModalError(null);
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/procedures', {
        method: 'POST',
        body: JSON.stringify({
          code: newProc.code.trim(),
          name: newProc.name.trim(),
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
      await loadCatalog();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('admin.procCreateFailed'));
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
          clinicName: settingsForm.clinicName.trim(),
          phone: settingsForm.phone.trim(),
          email: settingsForm.email.trim() || null,
          address: settingsForm.address.trim(),
          taxRegistrationNumber: settingsForm.taxRegistrationNumber.trim() || null,
          timeZoneId: settingsForm.timeZoneId.trim(),
          defaultSlotMinutes: Number(settingsForm.defaultSlotMinutes),
          currencyCode: settingsForm.currencyCode.trim(),
          defaultTaxRatePercent: Number(settingsForm.defaultTaxRatePercent)
        })
      });
      settingsDirtyRef.current = false;
      setSuccessMsg(t('admin.settingsSaved'));
      await loadSettings(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.settingsFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleDialogMeta = pendingToggle
    ? pendingToggle.kind === 'user'
      ? {
          label: pendingToggle.item.fullName,
          nextActive: !pendingToggle.item.isActive
        }
      : pendingToggle.kind === 'employee'
      ? {
          label: pendingToggle.item.fullName,
          nextActive: !pendingToggle.item.isActive
        }
      : pendingToggle.kind === 'operatory'
      ? {
          label: `${pendingToggle.item.roomCode} — ${pendingToggle.item.name}`,
          nextActive: !pendingToggle.item.isActive
        }
      : {
          label: `${pendingToggle.item.code} — ${pendingToggle.item.name}`,
          nextActive: !pendingToggle.item.isActive
        }
    : null;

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
              void refreshAll(false);
              void loadEmployees(empPage, debouncedEmpSearch);
              if (tab === 'audit') void loadAuditLogs(auditPage, debouncedAuditAction);
            }}
          >
            {t('common.refresh')}
          </Button>
        }
      />

      {/* Real Admin KPI Summary Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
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
                  aria-label={t('admin.usersRoleFilterAll')}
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
                  aria-label={t('admin.usersStatusFilterAll')}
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
          <div className="md:hidden divide-y divide-porcelain-200">
            {loading ? (
              <div className="p-4 text-sm text-ink-500 text-center">{t('common.loading')}</div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-6 text-sm text-ink-500 text-center">{t('admin.usersEmpty')}</div>
            ) : (
              filteredUsers.map((u) => (
                <div key={u.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-ink-950 truncate">{u.fullName}</div>
                      <div dir="ltr" className="text-xs text-ink-500 truncate">
                        {u.email}
                      </div>
                    </div>
                    <Badge variant={u.isActive ? 'success' : 'danger'} dot size="xs">
                      {u.isActive ? t('common.active') : t('common.deactivated')}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {u.roles.map((r) => (
                      <Badge key={r} variant={r === 'Admin' ? 'primary' : 'info'} size="xs">
                        {t(ROLE_LABEL_KEYS[r])}
                      </Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button
                      size="xs"
                      variant="outline"
                      leftIcon={<Shield className="w-3 h-3" />}
                      onClick={() => {
                        setModalError(null);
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
                        setModalError(null);
                        setResettingUser(u);
                        setResetPasswordValue('');
                      }}
                    >
                      {t('admin.btnResetPassword')}
                    </Button>
                    <Button
                      size="xs"
                      variant={u.isActive ? 'ghost' : 'success'}
                      onClick={() => {
                        setModalError(null);
                        setPendingToggle({ kind: 'user', item: u });
                      }}
                    >
                      {u.isActive ? t('common.deactivate') : t('common.activate')}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="hidden md:block">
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
                            setModalError(null);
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
                            setModalError(null);
                            setResettingUser(u);
                            setResetPasswordValue('');
                          }}
                        >
                          {t('admin.btnResetPassword')}
                        </Button>
                        <Button
                          size="xs"
                          variant={u.isActive ? 'ghost' : 'success'}
                          onClick={() => {
                            setModalError(null);
                            setPendingToggle({ kind: 'user', item: u });
                          }}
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
          </div>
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
                onChange={(e) => {
                  setEmpSearch(e.target.value);
                  setEmpPage(1);
                }}
                onClear={() => {
                  setEmpSearch('');
                  setEmpPage(1);
                }}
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
          <div className="md:hidden divide-y divide-porcelain-200">
            {empLoading ? (
              <div className="p-4 text-sm text-ink-500 text-center">{t('common.loading')}</div>
            ) : filteredEmployees.length === 0 ? (
              <div className="p-6 text-sm text-ink-500 text-center">{t('admin.empEmpty')}</div>
            ) : (
              filteredEmployees.map((emp) => (
                <div key={emp.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <CodePill code={emp.employeeCode} />
                      <div className="font-semibold text-ink-950 truncate">{emp.fullName}</div>
                      <div className="text-xs text-ink-500">{emp.jobTitle}</div>
                    </div>
                    <Button
                      size="xs"
                      variant={emp.isActive ? 'outline' : 'ghost'}
                      onClick={() => {
                        setModalError(null);
                        setPendingToggle({ kind: 'employee', item: emp });
                      }}
                    >
                      <Badge variant={emp.isActive ? 'success' : 'danger'} dot size="xs">
                        {emp.isActive ? t('common.active') : t('common.inactive')}
                      </Badge>
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-600">
                    <span dir="ltr" className="dcms-tabular">
                      {emp.phone}
                    </span>
                    <span className="dcms-tabular font-semibold text-ink-900">
                      {formatCurrency(emp.baseSalary, currency)}
                    </span>
                  </div>
                  <div className="text-xs text-ink-500 dcms-tabular">
                    {formatDate(emp.hireDate)}
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="hidden md:block">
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
              {empLoading ? (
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
                        onClick={() => {
                          setModalError(null);
                          setPendingToggle({ kind: 'employee', item: emp });
                        }}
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
          </div>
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
                      onClick={() => {
                        setModalError(null);
                        setPendingToggle({ kind: 'operatory', item: op });
                      }}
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
                      aria-label={t('admin.procsCategoryAll')}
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
              <div className="md:hidden divide-y divide-porcelain-200">
                {loading ? (
                  <div className="p-4 text-sm text-ink-500 text-center">{t('common.loading')}</div>
                ) : filteredProcedures.length === 0 ? (
                  <div className="p-6 text-sm text-ink-500 text-center">{t('admin.procsEmpty')}</div>
                ) : (
                  filteredProcedures.map((proc) => {
                    const catKey = PROC_CATEGORY_KEYS[proc.category];
                    return (
                      <div key={proc.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <CodePill code={proc.code} />
                            <div className="font-semibold text-ink-950 truncate">{proc.name}</div>
                          </div>
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => {
                              setModalError(null);
                              setPendingToggle({ kind: 'procedure', item: proc });
                            }}
                          >
                            <Badge variant={proc.isActive ? 'success' : 'danger'} dot size="xs">
                              {proc.isActive ? t('common.active') : t('common.inactive')}
                            </Badge>
                          </Button>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <Badge variant="neutral" size="xs">
                            {catKey ? t(catKey) : `#${proc.category}`}
                          </Badge>
                          <span className="text-ink-500 dcms-tabular">
                            {t('common.minutesShort', { count: formatNumber(proc.defaultDurationMinutes) })}
                          </span>
                          <span className="font-semibold text-ink-900 dcms-tabular">
                            {formatCurrency(proc.defaultPrice, currency)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="hidden md:block">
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
                              onClick={() => {
                                setModalError(null);
                                setPendingToggle({ kind: 'procedure', item: proc });
                              }}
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
              </div>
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
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setSettingsForm({ ...settingsForm, clinicName: e.target.value });
                  }}
                />
              </FormField>

              <FormField label={t('admin.fieldClinicPhone')} htmlFor="set-phone" required>
                <Input
                  id="set-phone"
                  type="tel"
                  dir="ltr"
                  required
                  value={settingsForm.phone}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setSettingsForm({ ...settingsForm, phone: e.target.value });
                  }}
                />
              </FormField>

              <FormField label={t('admin.fieldClinicEmail')} htmlFor="set-email">
                <Input
                  id="set-email"
                  type="email"
                  dir="ltr"
                  value={settingsForm.email}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setSettingsForm({ ...settingsForm, email: e.target.value });
                  }}
                  placeholder="clinic@example.com"
                />
              </FormField>

              <FormField label={t('admin.fieldTaxNumber')} htmlFor="set-tax-id">
                <Input
                  id="set-tax-id"
                  dir="ltr"
                  value={settingsForm.taxRegistrationNumber}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setSettingsForm({ ...settingsForm, taxRegistrationNumber: e.target.value });
                  }}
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
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setSettingsForm({ ...settingsForm, address: e.target.value });
                  }}
                />
              </FormField>

              <FormField label={t('admin.fieldCurrencyCode')} htmlFor="set-currency" required>
                <Input
                  id="set-currency"
                  dir="ltr"
                  required
                  maxLength={10}
                  value={settingsForm.currencyCode}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setSettingsForm({ ...settingsForm, currencyCode: e.target.value });
                  }}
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
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setSettingsForm({
                      ...settingsForm,
                      defaultTaxRatePercent: Number(e.target.value)
                    });
                  }}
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
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setSettingsForm({
                      ...settingsForm,
                      defaultSlotMinutes: Number(e.target.value)
                    });
                  }}
                />
              </FormField>

              <FormField label={t('admin.fieldTimeZone')} htmlFor="set-tz" required>
                <Input
                  id="set-tz"
                  dir="ltr"
                  required
                  value={settingsForm.timeZoneId}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setSettingsForm({ ...settingsForm, timeZoneId: e.target.value });
                  }}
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
          {auditError && (
            <div className="p-3 border-b border-porcelain-200">
              <Alert variant="danger">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{auditError}</span>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => void loadAuditLogs(auditPage, debouncedAuditAction)}
                  >
                    {t('common.retry')}
                  </Button>
                </div>
              </Alert>
            </div>
          )}
          <div className="md:hidden divide-y divide-porcelain-200">
            {auditLoading ? (
              <div className="p-4 text-sm text-ink-500 text-center">{t('common.loading')}</div>
            ) : auditLogs.length === 0 ? (
              <div className="p-6 text-sm text-ink-500 text-center">{t('admin.auditEmpty')}</div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="primary" size="xs" className="font-mono">
                      <span dir="ltr">{log.action}</span>
                    </Badge>
                    <span className="text-xs text-ink-500 dcms-tabular">
                      {formatDateTime(log.timestampUtc)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-700">
                    <span dir="ltr">
                      {log.entityName}
                      {log.entityId ? ` #${log.entityId}` : ''}
                    </span>
                    {log.userId !== null ? (
                      <CodePill code={`#${log.userId}`} />
                    ) : (
                      <span className="text-ink-500">{t('admin.auditAnon')}</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="hidden md:block">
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
          </div>
        </DataTableContainer>
      )}

      {/* ====================================================================
          MODALS (CREATE USER, RESET PASSWORD, MANAGE ROLES, EMPLOYEE, CHAIR, PROCEDURE)
         ==================================================================== */}
      <Modal
        open={showCreateUser}
        onClose={() => {
          if (!submitting) {
            setShowCreateUser(false);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={t('admin.createUserTitle')}
        description={t('admin.createUserDesc')}
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => {
                setShowCreateUser(false);
                setModalError(null);
              }}
            >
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
              dir="ltr"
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
            <PasswordInput
              id="nu-pw"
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
        onClose={() => {
          if (!submitting) {
            setResettingUser(null);
            setResetPasswordValue('');
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={t('admin.resetPwTitle')}
        description={
          resettingUser ? t('admin.resetPwDesc', { email: resettingUser.email }) : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => {
                setResettingUser(null);
                setResetPasswordValue('');
                setModalError(null);
              }}
            >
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
            <PasswordInput
              id="admin-reset-pw-input"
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
        onClose={() => {
          if (!submitting) {
            setEditingRolesUser(null);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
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
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => {
                setEditingRolesUser(null);
                setModalError(null);
              }}
            >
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
          {selectedRoles.includes('Patient') && (
            <div className="p-2.5 rounded-[10px] border border-porcelain-200 bg-porcelain-50 flex items-center justify-between gap-2">
              <Badge variant="info" size="xs">
                {t(ROLE_LABEL_KEYS.Patient)}
              </Badge>
              <span className="text-xs text-ink-500">{t('admin.patientRoleReadOnly')}</span>
            </div>
          )}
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
        onClose={() => {
          if (!submitting) {
            setShowCreateEmp(false);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={t('admin.createEmpTitle')}
        description={t('admin.createEmpDesc')}
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => {
                setShowCreateEmp(false);
                setModalError(null);
              }}
            >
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
              type="tel"
              dir="ltr"
              required
              value={newEmp.phone}
              onChange={(e) => setNewEmp({ ...newEmp, phone: e.target.value })}
            />
          </FormField>
          <FormField label={t('admin.fieldEmail')} htmlFor="ne-email">
            <Input
              id="ne-email"
              type="email"
              dir="ltr"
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
        onClose={() => {
          if (!submitting) {
            setShowCreateChair(false);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={t('admin.createChairTitle')}
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => {
                setShowCreateChair(false);
                setModalError(null);
              }}
            >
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
              dir="ltr"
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
        onClose={() => {
          if (!submitting) {
            setShowCreateProc(false);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={t('admin.createProcTitle')}
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => {
                setShowCreateProc(false);
                setModalError(null);
              }}
            >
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
                dir="ltr"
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

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        onClose={() => {
          if (!submitting) {
            setPendingToggle(null);
            setModalError(null);
          }
        }}
        onConfirm={handleConfirmToggle}
        title={
          toggleDialogMeta
            ? `${toggleDialogMeta.nextActive ? t('common.activate') : t('common.deactivate')} — ${toggleDialogMeta.label}`
            : ''
        }
        description={
          toggleDialogMeta
            ? toggleDialogMeta.nextActive
              ? `${t('common.activate')}: ${toggleDialogMeta.label}`
              : `${t('common.deactivate')}: ${toggleDialogMeta.label}`
            : undefined
        }
        confirmLabel={
          toggleDialogMeta?.nextActive ? t('common.activate') : t('common.deactivate')
        }
        confirmVariant={toggleDialogMeta?.nextActive ? 'success' : 'warning'}
        submitting={submitting}
        error={modalError}
      />
    </div>
  );
}
