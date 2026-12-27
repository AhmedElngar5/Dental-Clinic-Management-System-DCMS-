import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus, ShieldAlert, User } from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  CodePill,
  DataTableContainer,
  FormField,
  Input,
  Modal,
  PageHeader,
  PaginationBar,
  SearchInput,
  Select,
  Table,
  TableBody,
  TableCell,
  TableEmptyRow,
  TableHead,
  TableHeaderCell,
  TableLoadingRow,
  TableRow
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n';
import type { PagedResult, PatientSummary } from '../types/api';
import { PHONE_REGEX, toLocalIsoDate, useDebouncedValue } from '../utils/clinical';

export function PatientsPage() {
  const { hasRole } = useAuth();
  const { t, formatDate, formatNumber } = useLanguage();

  const canCreate = hasRole('Admin', 'Receptionist');
  const canSeeAlerts = !hasRole('Accountant') || hasRole('Admin');

  const [data, setData] = useState<PagedResult<PatientSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [genderFilter, setGenderFilter] = useState('');
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    gender: 1,
    phone: '',
    email: '',
    address: '',
    allergies: '',
    chronicConditions: ''
  });

  const todayIso = toLocalIsoDate();

  const load = useCallback(
    (signal?: AbortSignal) => {
      setLoading(true);
      const q = new URLSearchParams({ pageNumber: String(page), pageSize: '15' });
      if (debouncedSearch.trim()) q.set('search', debouncedSearch.trim());
      if (genderFilter) q.set('gender', genderFilter);
      if (alertsOnly && canSeeAlerts) q.set('hasAlerts', 'true');
      apiFetch<PagedResult<PatientSummary>>(`/api/patients?${q.toString()}`, { signal })
        .then((res) => {
          if (!signal?.aborted) setData(res);
        })
        .catch((e) => {
          if (!signal?.aborted) setError(e instanceof Error ? e.message : t('common.loadFailed'));
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [page, debouncedSearch, genderFilter, alertsOnly, canSeeAlerts, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setCreateError(null);
    setSuccessMsg(null);
    if (!PHONE_REGEX.test(form.phone.trim())) {
      setCreateError(t('patients.validationPhone'));
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/patients', {
        method: 'POST',
        body: JSON.stringify({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          dateOfBirth: form.dateOfBirth,
          gender: form.gender,
          phone: form.phone.trim(),
          email: form.email.trim() || null,
          address: form.address.trim() || null,
          allergies: form.allergies.trim() || null,
          chronicConditions: form.chronicConditions.trim() || null
        })
      });
      const createdName = `${form.firstName.trim()} ${form.lastName.trim()}`;
      setShowCreate(false);
      setSuccessMsg(t('patients.createdSuccess', { name: createdName }));
      setForm({
        firstName: '',
        lastName: '',
        dateOfBirth: '',
        gender: 1,
        phone: '',
        email: '',
        address: '',
        allergies: '',
        chronicConditions: ''
      });
      load();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : t('patients.createFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const hasFilters = Boolean(search.trim() || genderFilter || alertsOnly);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('patients.title')}
        subtitle={t('patients.subtitle')}
        actions={
          canCreate && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => setShowCreate(true)}
            >
              {t('patients.registerButton')}
            </Button>
          )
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

      <DataTableContainer
        toolbar={
          <>
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
              <SearchInput
                aria-label={t('patients.searchPlaceholder')}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                onClear={() => {
                  setSearch('');
                  setPage(1);
                }}
                placeholder={t('patients.searchPlaceholder')}
                className="w-full sm:w-72"
              />
              <Select
                aria-label={t('patients.allGenders')}
                value={genderFilter}
                onChange={(e) => {
                  setGenderFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-40"
              >
                <option value="">{t('patients.allGenders')}</option>
                <option value="1">{t('gender.1')}</option>
                <option value="2">{t('gender.2')}</option>
              </Select>
              {canSeeAlerts && (
                <Checkbox
                  label={t('patients.alertsOnly')}
                  checked={alertsOnly}
                  onChange={(e) => {
                    setAlertsOnly(e.target.checked);
                    setPage(1);
                  }}
                />
              )}
              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setGenderFilter('');
                    setAlertsOnly(false);
                    setPage(1);
                  }}
                >
                  {t('common.clearFilters')}
                </Button>
              )}
            </div>
            {data && (
              <Badge variant="neutral" size="sm" className="dcms-tabular">
                {t('common.recordsCount', { count: formatNumber(data.totalCount) })}
              </Badge>
            )}
          </>
        }
        footer={
          data && (
            <PaginationBar
              pageNumber={data.pageNumber}
              totalPages={data.totalPages}
              totalCount={data.totalCount}
              pageSize={data.pageSize}
              onPageChange={setPage}
            />
          )
        }
      >
        {/* Mobile Card View (< md) — Zero Horizontal Scroll */}
        <div className="md:hidden divide-y divide-porcelain-200/80">
          {loading && !data ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-24 rounded-[12px] bg-porcelain-100 animate-pulse" />
              ))}
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-ink-500 space-y-2.5">
              <p>{t('patients.empty')}</p>
              {hasFilters && (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setGenderFilter('');
                    setAlertsOnly(false);
                    setPage(1);
                  }}
                >
                  {t('common.clearFilters')}
                </Button>
              )}
            </div>
          ) : (
            data.items.map((p) => (
              <div key={p.id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-clinical-50 border border-clinical-200 text-clinical-700 flex items-center justify-center shrink-0">
                      <User className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-ink-950 truncate">{p.fullName}</div>
                      {p.email && (
                        <div className="text-xs text-ink-500 truncate">
                          <span dir="ltr" className="inline-block">
                            {p.email}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <CodePill code={p.patientCode} />
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500 dcms-tabular">
                  <span dir="ltr">{p.phone}</span>
                  <span>·</span>
                  <span>
                    {formatDate(p.dateOfBirth)} · {p.gender === 1 ? t('gender.1') : t('gender.2')}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {canSeeAlerts && p.hasMedicalAlerts ? (
                    <Badge variant="danger" size="xs" icon={<ShieldAlert className="w-3 h-3" />}>
                      {t('safety.medicalAlert')}
                    </Badge>
                  ) : (
                    <span />
                  )}
                  <Link to={`/patients/${p.id}`} className="w-full sm:w-auto">
                    <Button
                      size="sm"
                      variant="secondary"
                      fullWidth
                      rightIcon={<ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />}
                    >
                      {t('patients.openProfile')}
                    </Button>
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block">
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>{t('patients.colCode')}</TableHeaderCell>
              <TableHeaderCell>{t('patients.colPatient')}</TableHeaderCell>
              <TableHeaderCell>{t('patients.colDobGender')}</TableHeaderCell>
              <TableHeaderCell>{t('patients.colPhone')}</TableHeaderCell>
              {canSeeAlerts && <TableHeaderCell>{t('patients.colAlerts')}</TableHeaderCell>}
              <TableHeaderCell align="end">{t('patients.colProfile')}</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {loading && !data ? (
              <TableLoadingRow colSpan={canSeeAlerts ? 6 : 5} rows={5} />
            ) : !data || data.items.length === 0 ? (
              <TableEmptyRow
                colSpan={canSeeAlerts ? 6 : 5}
                message={t('patients.empty')}
                action={
                  hasFilters ? (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setSearch('');
                        setGenderFilter('');
                        setAlertsOnly(false);
                        setPage(1);
                      }}
                    >
                      {t('common.clearFilters')}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              data.items.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <CodePill code={p.patientCode} />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-clinical-50 border border-clinical-200 text-clinical-700 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-ink-950 truncate">{p.fullName}</div>
                        {p.email && (
                          <div className="text-xs text-ink-500 truncate">
                            <span dir="ltr" className="inline-block">
                              {p.email}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell muted className="dcms-tabular">
                    {formatDate(p.dateOfBirth)} · {p.gender === 1 ? t('gender.1') : t('gender.2')}
                  </TableCell>
                  <TableCell muted>
                    <span dir="ltr" className="inline-block dcms-tabular">
                      {p.phone}
                    </span>
                  </TableCell>
                  {canSeeAlerts && (
                    <TableCell>
                      {p.hasMedicalAlerts ? (
                        <Badge
                          variant="danger"
                          size="xs"
                          icon={<ShieldAlert className="w-3 h-3" />}
                        >
                          {t('safety.medicalAlert')}
                        </Badge>
                      ) : (
                        <span className="text-xs text-ink-400">{t('common.none')}</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell align="end">
                    <Link to={`/patients/${p.id}`}>
                      <Button
                        size="xs"
                        variant="secondary"
                        rightIcon={<ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />}
                      >
                        {t('patients.openProfile')}
                      </Button>
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        </div>
      </DataTableContainer>

      <Modal
        open={showCreate}
        onClose={() => {
          if (!submitting) {
            setShowCreate(false);
            setCreateError(null);
          }
        }}
        disableClose={submitting}
        error={createError}
        title={t('patients.createTitle')}
        description={t('patients.createDesc')}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreate(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="patients-create-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {t('patients.btnSavePatient')}
            </Button>
          </>
        }
      >
        <form id="patients-create-form" onSubmit={handleCreate} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={t('patients.fieldFirstName')} htmlFor="pt-first" required>
              <Input
                id="pt-first"
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldLastName')} htmlFor="pt-last" required>
              <Input
                id="pt-last"
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldPhone')} htmlFor="pt-phone" required>
              <Input
                id="pt-phone"
                type="tel"
                dir="ltr"
                required
                placeholder="+20 10..."
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldDob')} htmlFor="pt-dob" required>
              <Input
                id="pt-dob"
                type="date"
                max={todayIso}
                required
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              />
            </FormField>
            <FormField label={t('patients.fieldGender')} htmlFor="pt-gender" required>
              <Select
                id="pt-gender"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: Number(e.target.value) })}
              >
                <option value={1}>{t('gender.1')}</option>
                <option value={2}>{t('gender.2')}</option>
              </Select>
            </FormField>
            <FormField label={t('patients.fieldEmail')} htmlFor="pt-email">
              <Input
                id="pt-email"
                type="email"
                dir="ltr"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </FormField>
            <FormField
              label={t('patients.fieldAddress')}
              htmlFor="pt-address"
              className="sm:col-span-2"
            >
              <Input
                id="pt-address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </FormField>
          </div>

          <div className="pt-4 border-t border-porcelain-200 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-alert-700 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{t('patients.safetySectionTitle')}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label={t('patients.fieldAllergies')} htmlFor="pt-allergies">
                <Input
                  id="pt-allergies"
                  placeholder={t('patients.fieldAllergiesPlaceholder')}
                  value={form.allergies}
                  onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                />
              </FormField>
              <FormField label={t('patients.fieldConditions')} htmlFor="pt-conditions">
                <Input
                  id="pt-conditions"
                  placeholder={t('patients.fieldConditionsPlaceholder')}
                  value={form.chronicConditions}
                  onChange={(e) => setForm({ ...form, chronicConditions: e.target.value })}
                />
              </FormField>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
