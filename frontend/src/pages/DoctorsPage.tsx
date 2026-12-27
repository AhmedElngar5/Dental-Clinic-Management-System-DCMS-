import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Calendar,
  Clock,
  Edit2,
  Plus,
  Stethoscope,
  Trash2,
  UserCheck,
  UserPlus
} from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  CodePill,
  ConfirmDialog,
  EmptyState,
  FormField,
  getContrastTextColor,
  IconButton,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  StatCard
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n';
import {
  DENTAL_SPECIALTIES,
  type Doctor,
  type DoctorTimeOff,
  type Operatory,
  type UserSummary
} from '../types/api';
import {
  DAY_KEYS,
  parseUtc,
  toLocalIsoDate,
  translateSpecialty,
  useDebouncedValue,
  type OpenSlot
} from '../utils/clinical';

export function DoctorsPage() {
  const { user, hasRole } = useAuth();
  const { t, formatCurrency, formatDate, formatNumber, formatTime } = useLanguage();

  const isAdmin = hasRole('Admin');
  const isDoctor = hasRole('Doctor');
  const canBook = hasRole('Admin', 'Receptionist');
  const canViewTimeOff = hasRole('Admin', 'Doctor', 'Receptionist');

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [allSpecializations, setAllSpecializations] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [specializationFilter, setSpecializationFilter] = useState('');
  const [doctorUsers, setDoctorUsers] = useState<UserSummary[]>([]);
  const [operatories, setOperatories] = useState<Operatory[]>([]);
  const [timeOffMap, setTimeOffMap] = useState<Record<number, DoctorTimeOff[]>>({});
  const [currency, setCurrency] = useState('EGP');

  const [showAdd, setShowAdd] = useState(false);
  const [editingDoc, setEditingDoc] = useState<Doctor | null>(null);
  const [schedDoc, setSchedDoc] = useState<Doctor | null>(null);
  const [schedRows, setSchedRows] = useState<
    {
      _rowId: string;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      defaultOperatoryId: string;
      isActive: boolean;
    }[]
  >([]);
  const [timeOffDoc, setTimeOffDoc] = useState<Doctor | null>(null);
  const [deletingTimeOff, setDeletingTimeOff] = useState<{ docId: number; item: DoctorTimeOff } | null>(null);
  const [timeOffForm, setTimeOffForm] = useState({ startAt: '', endAt: '', reason: '' });
  const [availDoc, setAvailDoc] = useState<Doctor | null>(null);
  const [availDate, setAvailDate] = useState(() => toLocalIsoDate());
  const [availDuration, setAvailDuration] = useState(30);
  const [availSlots, setAvailSlots] = useState<OpenSlot[]>([]);
  const [availLoading, setAvailLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const availAbortRef = useRef<AbortController | null>(null);
  const loadAbortRef = useRef<AbortController | null>(null);

  const [addForm, setAddForm] = useState({
    userId: '',
    fullName: '',
    specialization: '',
    licenseNumber: '',
    phone: '',
    consultationFee: '400',
    colorHex: '#0F766E'
  });

  const [editForm, setEditForm] = useState({
    fullName: '',
    specialization: '',
    licenseNumber: '',
    phone: '',
    consultationFee: '0',
    colorHex: '#0F766E',
    isActive: true
  });

  const load = useCallback(
    (searchTerm = debouncedSearch, specTerm = specializationFilter) => {
      loadAbortRef.current?.abort();
      const controller = new AbortController();
      loadAbortRef.current = controller;
      setLoading(true);
      const q = new URLSearchParams();
      if (searchTerm.trim()) q.set('search', searchTerm.trim());
      if (specTerm.trim()) q.set('specialization', specTerm.trim());
      const qs = q.toString() ? `?${q.toString()}` : '';
      apiFetch<Doctor[]>(`/api/doctors${qs}`, { signal: controller.signal })
        .then((list) => {
          if (controller.signal.aborted) return;
          setDoctors(list);
          if (!searchTerm.trim() && !specTerm.trim()) {
            const specs = Array.from(
              new Set(list.map((d) => d.specialization.trim()).filter(Boolean))
            ).sort();
            setAllSpecializations(specs);
          }
          if (canViewTimeOff) {
            list.forEach((doc) => {
              apiFetch<DoctorTimeOff[]>(`/api/doctors/${doc.id}/time-off`, {
                signal: controller.signal
              })
                .then((items) => {
                  if (!controller.signal.aborted) {
                    setTimeOffMap((prev) => ({ ...prev, [doc.id]: items }));
                  }
                })
                .catch(() => {});
            });
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e instanceof Error ? e.message : t('common.loadFailed'));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    },
    [debouncedSearch, specializationFilter, canViewTimeOff, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<Operatory[]>('/api/clinic/operatories?isActive=true', { signal: controller.signal })
      .then((res) => !controller.signal.aborted && setOperatories(res))
      .catch(() => {});
    apiFetch<{ currencyCode?: string }>('/api/clinic/settings', { signal: controller.signal })
      .then((s) => !controller.signal.aborted && s.currencyCode && setCurrency(s.currencyCode))
      .catch(() => {});
    if (isAdmin) {
      apiFetch<UserSummary[]>('/api/users?role=Doctor', { signal: controller.signal })
        .then((res) => !controller.signal.aborted && setDoctorUsers(res))
        .catch(() => {});
    }
    return () => {
      controller.abort();
      availAbortRef.current?.abort();
      loadAbortRef.current?.abort();
    };
  }, [isAdmin]);

  useEffect(() => {
    load(debouncedSearch, specializationFilter);
  }, [debouncedSearch, specializationFilter, load]);

  const unlinkedDoctorUsers = doctorUsers.filter((u) => !u.doctorId);
  const activeDoctorsCount = doctors.filter((d) => d.isActive).length;

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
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
      setAddForm({
        userId: '',
        fullName: '',
        specialization: '',
        licenseNumber: '',
        phone: '',
        consultationFee: '400',
        colorHex: '#0F766E'
      });
      setSuccessMsg(t('doctors.addedSuccess'));
      load();
      if (isAdmin) {
        apiFetch<UserSummary[]>('/api/users?role=Doctor').then(setDoctorUsers).catch(() => {});
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('doctors.addFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const openEditDoctor = (d: Doctor) => {
    setModalError(null);
    setEditingDoc(d);
    setEditForm({
      fullName: d.fullName,
      specialization: d.specialization,
      licenseNumber: d.licenseNumber,
      phone: d.phone,
      consultationFee: String(d.consultationFee),
      colorHex: d.colorHex || '#0F766E',
      isActive: d.isActive
    });
  };

  const handleEditDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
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
      setSuccessMsg(t('doctors.updatedSuccess'));
      load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('doctors.updateFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const openScheduleEditor = (d: Doctor) => {
    setModalError(null);
    setSchedDoc(d);
    setSchedRows(
      d.schedules.length > 0
        ? d.schedules.map((s) => ({
            _rowId: `s-${s.id}`,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime.slice(0, 5),
            endTime: s.endTime.slice(0, 5),
            defaultOperatoryId: s.defaultOperatoryId ? String(s.defaultOperatoryId) : '',
            isActive: s.isActive
          }))
        : [
            {
              _rowId: `new-${Date.now()}`,
              dayOfWeek: 1,
              startTime: '09:00',
              endTime: '17:00',
              defaultOperatoryId: '',
              isActive: true
            }
          ]
    );
  };

  const handleSaveSchedules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedDoc || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    const invalidRow = schedRows.some(
      (r) => !r.startTime || !r.endTime || r.endTime <= r.startTime
    );
    if (invalidRow) {
      setModalError(t('doctors.validationScheduleTime'));
      return;
    }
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
      setSuccessMsg(t('doctors.scheduleSaved'));
      load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('doctors.scheduleFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddTimeOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeOffDoc || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    const startDt = new Date(timeOffForm.startAt);
    const endDt = new Date(timeOffForm.endAt);
    if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime()) || endDt <= startDt) {
      setModalError(t('doctors.validationTimeOffRange'));
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/doctors/${timeOffDoc.id}/time-off`, {
        method: 'POST',
        body: JSON.stringify({
          startAtUtc: startDt.toISOString(),
          endAtUtc: endDt.toISOString(),
          reason: timeOffForm.reason
        })
      });
      setTimeOffDoc(null);
      setTimeOffForm({ startAt: '', endAt: '', reason: '' });
      setSuccessMsg(t('doctors.timeOffAdded'));
      load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('doctors.timeOffFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteTimeOff = async () => {
    if (!deletingTimeOff || submitting) return;
    setError(null);
    setModalError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch(
        `/api/doctors/${deletingTimeOff.docId}/time-off/${deletingTimeOff.item.id}`,
        { method: 'DELETE' }
      );
      setDeletingTimeOff(null);
      setSuccessMsg(t('doctors.timeOffDeleted'));
      load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('doctors.timeOffDeleteFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const fetchDoctorAvailability = useCallback(
    (docId: number, dateStr: string, durationMin: number) => {
      availAbortRef.current?.abort();
      const controller = new AbortController();
      availAbortRef.current = controller;
      setAvailLoading(true);
      setModalError(null);
      apiFetch<OpenSlot[]>(
        `/api/doctors/${docId}/availability?date=${dateStr}&durationMinutes=${durationMin}`,
        { signal: controller.signal }
      )
        .then((res) => {
          if (!controller.signal.aborted) setAvailSlots(res);
        })
        .catch((e) => {
          if (!controller.signal.aborted) {
            setAvailSlots([]);
            setModalError(e instanceof Error ? e.message : t('findDentist.slotsError'));
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setAvailLoading(false);
        });
    },
    [t]
  );

  const openAvailabilityModal = (d: Doctor) => {
    const todayStr = toLocalIsoDate();
    setModalError(null);
    setAvailDoc(d);
    setAvailDate(todayStr);
    setAvailDuration(30);
    fetchDoctorAvailability(d.id, todayStr, 30);
  };

  const hasFilters = Boolean(search.trim() || specializationFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('doctors.title')}
        subtitle={t('doctors.subtitle')}
        actions={
          isAdmin && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setModalError(null);
                setShowAdd(true);
              }}
            >
              {t('doctors.addButton')}
            </Button>
          )
        }
      />

      {/* Real Doctor & Specialization Summary Strip */}
      <div
        className={`grid grid-cols-2 ${
          isAdmin ? 'xl:grid-cols-4' : 'sm:grid-cols-3'
        } gap-3 sm:gap-4`}
      >
        <StatCard
          label={t('doctors.kpiTotal')}
          value={formatNumber(doctors.length)}
          tone="clinical"
          icon={<Stethoscope className="w-5 h-5" />}
        />
        <StatCard
          label={t('doctors.kpiActive')}
          value={formatNumber(activeDoctorsCount)}
          tone="healthy"
          icon={<UserCheck className="w-5 h-5" />}
        />
        <StatCard
          label={t('doctors.kpiSpecialties')}
          value={formatNumber(allSpecializations.length)}
          tone="info"
          icon={<Award className="w-5 h-5" />}
        />
        {isAdmin && (
          <StatCard
            label={t('doctors.kpiUnlinked')}
            value={formatNumber(unlinkedDoctorUsers.length)}
            helper={t('doctors.kpiUnlinkedHelper')}
            tone={unlinkedDoctorUsers.length > 0 ? 'warning' : 'neutral'}
            icon={<UserPlus className="w-5 h-5" />}
          />
        )}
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

      {/* Search & Specialization Filter Bar */}
      <Card padding="sm">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            aria-label={t('doctors.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder={t('doctors.searchPlaceholder')}
            className="w-full sm:w-80"
          />
          <Select
            aria-label={t('doctors.allSpecializations')}
            value={specializationFilter}
            onChange={(e) => setSpecializationFilter(e.target.value)}
            className="w-full sm:w-60"
          >
            <option value="">{t('doctors.allSpecializations')}</option>
            {allSpecializations.map((spec) => (
              <option key={spec} value={spec}>
                {translateSpecialty(t, spec)}
              </option>
            ))}
          </Select>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('');
                setSpecializationFilter('');
              }}
            >
              {t('common.clearFilters')}
            </Button>
          )}
        </div>
      </Card>

      {/* Doctors Grid */}
      {loading ? (
        <Card>
          <LoadingState />
        </Card>
      ) : doctors.length === 0 ? (
        <EmptyState
          icon={<Stethoscope className="w-5 h-5" />}
          title={t('doctors.emptyTitle')}
          description={t('doctors.emptyDesc')}
          action={
            hasFilters ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setSpecializationFilter('');
                }}
              >
                {t('common.clearFilters')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {doctors.map((d) => {
            const canManageDoc = isAdmin || (isDoctor && user?.doctorId === d.id);
            const timeOffs = timeOffMap[d.id] ?? [];
            return (
              <Card key={d.id} className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-[180px] flex-1">
                    <div
                      className="w-10 h-10 sm:w-11 sm:h-11 rounded-[12px] flex items-center justify-center font-bold shrink-0 shadow-xs"
                      style={{
                        backgroundColor: d.colorHex || '#0F766E',
                        color: getContrastTextColor(d.colorHex || '#0F766E')
                      }}
                    >
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-bold text-sm sm:text-base text-ink-950 truncate">
                        {d.fullName}
                      </h2>
                      <p className="text-xs text-clinical-700 font-semibold truncate">
                        {translateSpecialty(t, d.specialization)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {isDoctor && user?.doctorId === d.id && (
                      <Badge variant="primary" size="xs">
                        {t('doctors.availMyProfileBadge')}
                      </Badge>
                    )}
                    <Badge variant={d.isActive ? 'success' : 'danger'} dot size="xs">
                      {d.isActive ? t('common.active') : t('common.inactive')}
                    </Badge>
                    <CodePill code={d.doctorCode} />
                    {canManageDoc && (
                      <IconButton
                        label={t('doctors.editProfileLabel')}
                        variant="outline"
                        size="sm"
                        onClick={() => openEditDoctor(d)}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </IconButton>
                    )}
                  </div>
                </div>

                {/* Metadata Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs bg-porcelain-50 border border-porcelain-200 p-3 rounded-[10px]">
                  <div className="min-w-0">
                    <div className="text-ink-500">{t('doctors.license')}</div>
                    <div className="font-semibold text-ink-950 font-mono mt-0.5 truncate">
                      <span dir="ltr">{d.licenseNumber}</span>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-ink-500">{t('doctors.phone')}</div>
                    <div className="font-semibold text-ink-950 dcms-tabular mt-0.5 truncate">
                      <span dir="ltr">{d.phone}</span>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-ink-500">{t('doctors.consultFee')}</div>
                    <div className="font-bold text-clinical-700 dcms-tabular mt-0.5">
                      {formatCurrency(d.consultationFee, currency)}
                    </div>
                  </div>
                </div>

                {/* Weekly Schedule */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-ink-700 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-clinical-600" />
                      <span>{t('doctors.weeklySchedule')}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="xs"
                        variant="outline"
                        leftIcon={<Clock className="w-3 h-3" />}
                        onClick={() => openAvailabilityModal(d)}
                      >
                        {t('doctors.checkAvailability')}
                      </Button>
                      {isAdmin && (
                        <Button size="xs" variant="outline" onClick={() => openScheduleEditor(d)}>
                          {t('doctors.editHours')}
                        </Button>
                      )}
                      <Link to={`/appointments?doctorId=${d.id}`}>
                        <Button
                          size="xs"
                          variant="ghost"
                          rightIcon={<ArrowRight className="w-3 h-3 rtl:rotate-180" />}
                        >
                          {t('doctors.viewAppointments')}
                        </Button>
                      </Link>
                    </div>
                  </div>
                  {d.schedules.length === 0 ? (
                    <p className="text-xs text-ink-400">{t('doctors.noSchedule')}</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {d.schedules.map((s) => (
                        <div
                          key={s.id}
                          className="px-2.5 py-2 rounded-[9px] border border-porcelain-200 bg-white text-xs"
                        >
                          <div className="font-bold text-ink-900">
                            {DAY_KEYS[s.dayOfWeek] ? t(DAY_KEYS[s.dayOfWeek]) : s.dayOfWeek}
                          </div>
                          <div className="text-ink-500 dcms-tabular text-[11px] mt-0.5">
                            <span dir="ltr" className="inline-block">
                              {s.startTime.slice(0, 5)} – {s.endTime.slice(0, 5)}
                            </span>
                          </div>
                          {s.defaultOperatoryName && (
                            <div className="text-[11px] text-clinical-700 font-medium truncate mt-0.5">
                              {s.defaultOperatoryName}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Days Off */}
                {canViewTimeOff && (
                  <div className="pt-3 border-t border-porcelain-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink-700 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-caution-700" />
                        <span>{t('doctors.daysOffTitle')}</span>
                      </span>
                      {canManageDoc && (
                        <Button
                          size="xs"
                          variant="ghost"
                          leftIcon={<Plus className="w-3 h-3" />}
                          onClick={() => setTimeOffDoc(d)}
                        >
                          {t('doctors.addLeave')}
                        </Button>
                      )}
                    </div>
                    {timeOffs.length === 0 ? (
                      <p className="text-xs text-ink-400">{t('doctors.noTimeOff')}</p>
                    ) : (
                      <div className="space-y-1.5">
                        {timeOffs.map((to) => (
                          <div
                            key={to.id}
                            className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[8px] bg-caution-50 border border-caution-200 text-xs text-caution-700"
                          >
                            <span className="min-w-0 truncate">
                              <strong>{to.reason}:</strong> {formatDate(to.startAtUtc)} –{' '}
                              {formatDate(to.endAtUtc)}
                            </span>
                            {canManageDoc && (
                              <IconButton
                                label={t('doctors.deleteTimeOffLabel')}
                                variant="danger"
                                size="sm"
                                onClick={() => {
                                  setModalError(null);
                                  setDeletingTimeOff({ docId: d.id, item: to });
                                }}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </IconButton>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Hoisted shared specialties datalist so both Add & Edit modals autocomplete */}
      <datalist id="dental-specialties-datalist">
        {DENTAL_SPECIALTIES.map((spec) => (
          <option key={spec} value={spec} />
        ))}
      </datalist>

      {/* ====================================================================
          MODALS: ADD DOCTOR, EDIT DOCTOR, WEEKLY SCHEDULE, TIME OFF
         ==================================================================== */}
      <Modal
        open={showAdd && isAdmin}
        onClose={() => {
          if (!submitting) {
            setShowAdd(false);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={t('doctors.addModalTitle')}
        description={t('doctors.addModalDesc')}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowAdd(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="doctors-add-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('doctors.btnSaveDoctor')}
            </Button>
          </>
        }
      >
        <form id="doctors-add-form" onSubmit={handleAddDoctor} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label={t('doctors.fieldUserAccount')}
            htmlFor="doc-add-user"
            required
            hint={unlinkedDoctorUsers.length === 0 ? t('doctors.noUnlinkedHint') : undefined}
            className="sm:col-span-2"
          >
            <Select
              id="doc-add-user"
              required
              value={addForm.userId}
              onChange={(e) => {
                const u = unlinkedDoctorUsers.find((x) => x.id === Number(e.target.value));
                setAddForm({ ...addForm, userId: e.target.value, fullName: u?.fullName ?? addForm.fullName });
              }}
            >
              <option value="">{t('doctors.selectUnlinkedUser')}</option>
              {unlinkedDoctorUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email})
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={t('admin.fieldFullName')} htmlFor="doc-add-name" required>
            <Input
              id="doc-add-name"
              required
              value={addForm.fullName}
              onChange={(e) => setAddForm({ ...addForm, fullName: e.target.value })}
            />
          </FormField>
          <FormField label={t('doctors.fieldSpecialization')} htmlFor="doc-add-spec" required>
            <Input
              id="doc-add-spec"
              list="dental-specialties-datalist"
              required
              value={addForm.specialization}
              onChange={(e) => setAddForm({ ...addForm, specialization: e.target.value })}
            />
          </FormField>
          <FormField label={t('doctors.fieldLicense')} htmlFor="doc-add-lic" required>
            <Input
              id="doc-add-lic"
              required
              value={addForm.licenseNumber}
              onChange={(e) => setAddForm({ ...addForm, licenseNumber: e.target.value })}
            />
          </FormField>
          <FormField label={t('doctors.phone')} htmlFor="doc-add-phone" required>
            <Input
              id="doc-add-phone"
              type="tel"
              dir="ltr"
              required
              value={addForm.phone}
              onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
            />
          </FormField>
          <FormField label={`${t('doctors.fieldFee')} (${currency})`} htmlFor="doc-add-fee" required>
            <Input
              id="doc-add-fee"
              type="number"
              min={0}
              required
              value={addForm.consultationFee}
              onChange={(e) => setAddForm({ ...addForm, consultationFee: e.target.value })}
            />
          </FormField>
          <FormField label={t('doctors.fieldColor')} htmlFor="doc-add-color">
            <Input
              id="doc-add-color"
              type="color"
              value={addForm.colorHex}
              onChange={(e) => setAddForm({ ...addForm, colorHex: e.target.value })}
              className="h-9 p-1 cursor-pointer"
            />
          </FormField>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingDoc)}
        onClose={() => {
          if (!submitting) {
            setEditingDoc(null);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={editingDoc ? t('doctors.editModalTitle', { code: editingDoc.doctorCode }) : ''}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditingDoc(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="doctors-edit-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('doctors.btnSaveChanges')}
            </Button>
          </>
        }
      >
        <form id="doctors-edit-form" onSubmit={handleEditDoctor} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label={t('admin.fieldFullName')} htmlFor="doc-edit-name" required>
            <Input
              id="doc-edit-name"
              required
              value={editForm.fullName}
              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
            />
          </FormField>
          <FormField label={t('doctors.fieldSpecialization')} htmlFor="doc-edit-spec" required>
            <Input
              id="doc-edit-spec"
              list="dental-specialties-datalist"
              required
              value={editForm.specialization}
              onChange={(e) => setEditForm({ ...editForm, specialization: e.target.value })}
            />
          </FormField>
          <FormField label={t('doctors.phone')} htmlFor="doc-edit-phone" required>
            <Input
              id="doc-edit-phone"
              type="tel"
              dir="ltr"
              required
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
            />
          </FormField>
          {isAdmin && (
            <>
              <FormField label={t('doctors.fieldLicense')} htmlFor="doc-edit-lic" required>
                <Input
                  id="doc-edit-lic"
                  required
                  value={editForm.licenseNumber}
                  onChange={(e) => setEditForm({ ...editForm, licenseNumber: e.target.value })}
                />
              </FormField>
              <FormField label={`${t('doctors.fieldFee')} (${currency})`} htmlFor="doc-edit-fee" required>
                <Input
                  id="doc-edit-fee"
                  type="number"
                  min={0}
                  required
                  value={editForm.consultationFee}
                  onChange={(e) => setEditForm({ ...editForm, consultationFee: e.target.value })}
                />
              </FormField>
              <FormField label={t('doctors.fieldColor')} htmlFor="doc-edit-color">
                <Input
                  id="doc-edit-color"
                  type="color"
                  value={editForm.colorHex}
                  onChange={(e) => setEditForm({ ...editForm, colorHex: e.target.value })}
                  className="h-9 p-1 cursor-pointer"
                />
              </FormField>
              <div className="sm:col-span-2 pt-2 border-t border-porcelain-200">
                <Checkbox
                  label={t('doctors.fieldActiveDoctor')}
                  checked={editForm.isActive}
                  onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
                />
              </div>
            </>
          )}
        </form>
      </Modal>

      <Modal
        open={Boolean(schedDoc)}
        onClose={() => {
          if (!submitting) {
            setSchedDoc(null);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={schedDoc ? t('doctors.schedModalTitle', { name: schedDoc.fullName }) : ''}
        description={t('doctors.schedModalDesc')}
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() =>
                setSchedRows([
                  ...schedRows,
                  {
                    _rowId: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    dayOfWeek: 0,
                    startTime: '09:00',
                    endTime: '17:00',
                    defaultOperatoryId: '',
                    isActive: true
                  }
                ])
              }
            >
              {t('doctors.addDayWindow')}
            </Button>
            <div className="flex-1" />
            <Button variant="outline" size="sm" disabled={submitting} onClick={() => setSchedDoc(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="doctors-sched-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('doctors.btnSaveSchedule')}
            </Button>
          </>
        }
      >
        <form id="doctors-sched-form" onSubmit={handleSaveSchedules} className="space-y-2.5">
          <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2.5 text-[11px] font-bold text-ink-500">
            <span className="sm:col-span-3">{t('doctors.colDay')}</span>
            <span className="sm:col-span-3">{t('doctors.colStart')}</span>
            <span className="sm:col-span-3">{t('doctors.colEnd')}</span>
            <span className="sm:col-span-2">{t('doctors.colChair')}</span>
            <span className="sm:col-span-1" />
          </div>
          {schedRows.map((row) => (
            <div
              key={row._rowId}
              className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200"
            >
              <div className="col-span-1 sm:col-span-3">
                <Select
                  aria-label={t('doctors.colDay')}
                  value={row.dayOfWeek}
                  onChange={(e) =>
                    setSchedRows(
                      schedRows.map((r) =>
                        r._rowId === row._rowId ? { ...r, dayOfWeek: Number(e.target.value) } : r
                      )
                    )
                  }
                >
                  {DAY_KEYS.map((dayKey, dayIdx) => (
                    <option key={dayIdx} value={dayIdx}>
                      {t(dayKey)}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="col-span-1 sm:col-span-3">
                <Input
                  aria-label={t('doctors.colStart')}
                  type="time"
                  required
                  value={row.startTime}
                  onChange={(e) =>
                    setSchedRows(
                      schedRows.map((r) =>
                        r._rowId === row._rowId ? { ...r, startTime: e.target.value } : r
                      )
                    )
                  }
                />
              </div>
              <div className="col-span-1 sm:col-span-3">
                <Input
                  aria-label={t('doctors.colEnd')}
                  type="time"
                  required
                  value={row.endTime}
                  onChange={(e) =>
                    setSchedRows(
                      schedRows.map((r) =>
                        r._rowId === row._rowId ? { ...r, endTime: e.target.value } : r
                      )
                    )
                  }
                />
              </div>
              <div className="col-span-1 sm:col-span-2">
                <Select
                  aria-label={t('doctors.colChair')}
                  value={row.defaultOperatoryId}
                  onChange={(e) =>
                    setSchedRows(
                      schedRows.map((r) =>
                        r._rowId === row._rowId ? { ...r, defaultOperatoryId: e.target.value } : r
                      )
                    )
                  }
                >
                  <option value="">{t('doctors.anyChair')}</option>
                  {operatories.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.roomCode}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="col-span-2 sm:col-span-1 flex justify-end">
                <IconButton
                  label={t('common.remove')}
                  variant="danger"
                  size="sm"
                  onClick={() => setSchedRows(schedRows.filter((r) => r._rowId !== row._rowId))}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </IconButton>
              </div>
            </div>
          ))}
        </form>
      </Modal>

      <Modal
        open={Boolean(timeOffDoc)}
        onClose={() => {
          if (!submitting) {
            setTimeOffDoc(null);
            setModalError(null);
          }
        }}
        disableClose={submitting}
        error={modalError}
        title={timeOffDoc ? t('doctors.timeOffModalTitle', { name: timeOffDoc.fullName }) : ''}
        description={t('doctors.timeOffModalDesc')}
        size="md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setTimeOffDoc(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="doctors-timeoff-form"
              variant="warning"
              size="sm"
              loading={submitting}
            >
              {t('doctors.btnSaveTimeOff')}
            </Button>
          </>
        }
      >
        <form id="doctors-timeoff-form" onSubmit={handleAddTimeOff} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={t('doctors.fieldStartDateTime')} htmlFor="to-start" required>
              <Input
                id="to-start"
                type="datetime-local"
                required
                value={timeOffForm.startAt}
                onChange={(e) => setTimeOffForm({ ...timeOffForm, startAt: e.target.value })}
              />
            </FormField>
            <FormField label={t('doctors.fieldEndDateTime')} htmlFor="to-end" required>
              <Input
                id="to-end"
                type="datetime-local"
                required
                value={timeOffForm.endAt}
                onChange={(e) => setTimeOffForm({ ...timeOffForm, endAt: e.target.value })}
              />
            </FormField>
          </div>
          <FormField label={t('doctors.fieldReason')} htmlFor="to-reason" required>
            <Input
              id="to-reason"
              required
              placeholder={t('doctors.fieldReasonPlaceholder')}
              value={timeOffForm.reason}
              onChange={(e) => setTimeOffForm({ ...timeOffForm, reason: e.target.value })}
            />
          </FormField>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingTimeOff)}
        onClose={() => {
          if (!submitting) {
            setDeletingTimeOff(null);
            setModalError(null);
          }
        }}
        onConfirm={handleConfirmDeleteTimeOff}
        title={t('doctors.deleteTimeOffLabel')}
        description={deletingTimeOff?.item.reason}
        confirmLabel={t('common.delete')}
        confirmVariant="danger"
        submitting={submitting}
        error={modalError}
      />

      <Modal
        open={Boolean(availDoc)}
        onClose={() => {
          setAvailDoc(null);
          setModalError(null);
        }}
        error={modalError}
        title={availDoc ? t('doctors.availModalTitle', { name: availDoc.fullName }) : ''}
        description={t('doctors.availModalDesc')}
        size="md"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setAvailDoc(null)}>
            {t('common.close')}
          </Button>
        }
      >
        {availDoc && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <FormField label={t('appts.fieldDate')} htmlFor="av-date" className="sm:col-span-5">
                <Input
                  id="av-date"
                  type="date"
                  value={availDate}
                  onChange={(e) => {
                    setAvailDate(e.target.value);
                    if (e.target.value) {
                      fetchDoctorAvailability(availDoc.id, e.target.value, availDuration);
                    }
                  }}
                />
              </FormField>
              <FormField label={t('appts.fieldDuration')} htmlFor="av-dur" className="sm:col-span-4">
                <Select
                  id="av-dur"
                  value={availDuration}
                  onChange={(e) => {
                    const nextDur = Number(e.target.value);
                    setAvailDuration(nextDur);
                    fetchDoctorAvailability(availDoc.id, availDate, nextDur);
                  }}
                >
                  {[15, 30, 45, 60, 90].map((m) => (
                    <option key={m} value={m}>
                      {t('common.minutesFull', { count: formatNumber(m) })}
                    </option>
                  ))}
                </Select>
              </FormField>
              <div className="sm:col-span-3">
                <Button
                  size="sm"
                  variant="primary"
                  fullWidth
                  onClick={() => fetchDoctorAvailability(availDoc.id, availDate, availDuration)}
                >
                  {t('doctors.availCheckBtn')}
                </Button>
              </div>
            </div>

            {availLoading ? (
              <LoadingState label={t('doctors.availLoading')} />
            ) : availSlots.length === 0 ? (
              <EmptyState icon={<Clock className="w-5 h-5" />} title={t('doctors.availNoSlots')} />
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="success" size="sm" dot>
                    {t('doctors.availSlotsFound', { count: formatNumber(availSlots.length) })}
                  </Badge>
                </div>
                {canBook && (
                  <p className="text-xs text-ink-500">{t('doctors.availBookSlotHint')}</p>
                )}
                <div className="flex flex-wrap gap-2 max-h-60 overflow-y-auto p-1">
                  {availSlots.map((slot) => {
                    const label = `${formatTime(parseUtc(slot.startAtUtc))} – ${formatTime(
                      parseUtc(slot.endAtUtc)
                    )}`;
                    if (canBook) {
                      const bookQs = new URLSearchParams({
                        bookDoctorId: String(availDoc.id),
                        bookDate: availDate,
                        bookSlot: slot.startAtUtc,
                        bookDuration: String(availDuration)
                      });
                      if (slot.suggestedOperatoryId) {
                        bookQs.set('bookChair', String(slot.suggestedOperatoryId));
                      }
                      return (
                        <Link
                          key={slot.startAtUtc}
                          to={`/appointments?${bookQs.toString()}`}
                          onClick={() => setAvailDoc(null)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-xs font-semibold dcms-tabular bg-clinical-50 text-clinical-800 border border-clinical-200 hover:bg-clinical-600 hover:text-white hover:border-clinical-600 transition-colors"
                        >
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{label}</span>
                        </Link>
                      );
                    }
                    return (
                      <Badge
                        key={slot.startAtUtc}
                        variant="primary"
                        size="sm"
                        className="dcms-tabular"
                      >
                        {label}
                      </Badge>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
