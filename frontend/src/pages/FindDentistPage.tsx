import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  CreditCard,
  Stethoscope
} from 'lucide-react';
import { apiFetch } from '../api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  CodePill,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  Textarea
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage, type TranslationKey } from '../i18n';
import { DENTAL_SERVICES, type Doctor } from '../types/api';

const DAY_KEYS: TranslationKey[] = [
  'days.0',
  'days.1',
  'days.2',
  'days.3',
  'days.4',
  'days.5',
  'days.6'
];

interface OpenSlot {
  startAtUtc: string;
  endAtUtc: string;
  suggestedOperatoryId: number | null;
}

function parseUtc(iso: string) {
  return new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`);
}

function toLocalIsoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function findNextWorkingDate(doc: Doctor): string {
  const activeDays = new Set(doc.schedules.filter((s) => s.isActive).map((s) => s.dayOfWeek));
  const cursor = new Date();
  cursor.setDate(cursor.getDate() + 1);
  if (activeDays.size === 0) return toLocalIsoDate(cursor);
  for (let i = 0; i < 14; i++) {
    if (activeDays.has(cursor.getDay())) {
      return toLocalIsoDate(cursor);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return toLocalIsoDate(new Date(Date.now() + 86400000));
}

export function FindDentistPage() {
  const { user } = useAuth();
  const { t, formatCurrency, formatDate, formatNumber, formatTime } = useLanguage();

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [currency, setCurrency] = useState('EGP');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookingConfirmation, setBookingConfirmation] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState('');
  const [dayFilter, setDayFilter] = useState('');

  // Booking wizard state
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [bookingDate, setBookingDate] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [slots, setSlots] = useState<OpenSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<OpenSlot | null>(null);
  const [service, setService] = useState<string>(DENTAL_SERVICES[0]);
  const [notes, setNotes] = useState('');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const translateSpecialty = useCallback(
    (spec: string) => {
      const key = `dentalSpecialty.${spec}` as TranslationKey;
      const translated = t(key);
      return translated === key ? spec : translated;
    },
    [t]
  );

  const translateService = useCallback(
    (svc: string) => {
      const key = `dentalService.${svc}` as TranslationKey;
      const translated = t(key);
      return translated === key ? svc : translated;
    },
    [t]
  );

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiFetch<Doctor[]>('/api/doctors?isActive=true'),
      apiFetch<{ currencyCode?: string }>('/api/clinic/settings').catch(() => ({ currencyCode: 'EGP' }))
    ])
      .then(([docs, settings]) => {
        setDoctors(docs);
        if (settings.currencyCode) setCurrency(settings.currencyCode);
      })
      .catch((e) => setError(e instanceof Error ? e.message : t('common.somethingWentWrong')))
      .finally(() => setLoading(false));
  }, [t]);

  const specialties = useMemo(
    () => Array.from(new Set(doctors.map((d) => d.specialization.trim()).filter(Boolean))).sort(),
    [doctors]
  );

  const filteredDoctors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return doctors.filter((doc) => {
      if (specialtyFilter && doc.specialization !== specialtyFilter) return false;
      if (dayFilter !== '') {
        const dayNum = Number(dayFilter);
        const worksDay = doc.schedules.some((s) => s.isActive && s.dayOfWeek === dayNum);
        if (!worksDay) return false;
      }
      if (!q) return true;
      const localizedSpec = translateSpecialty(doc.specialization).toLowerCase();
      return (
        doc.fullName.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        localizedSpec.includes(q)
      );
    });
  }, [doctors, search, specialtyFilter, dayFilter, translateSpecialty]);

  const fetchSlots = useCallback(
    (doctorId: number, dateStr: string, duration: number) => {
      if (!dateStr) return;
      setLoadingSlots(true);
      setSelectedSlot(null);
      setBookingError(null);
      apiFetch<OpenSlot[]>(
        `/api/doctors/${doctorId}/availability?date=${encodeURIComponent(dateStr)}&durationMinutes=${duration}`
      )
        .then(setSlots)
        .catch((e) => {
          setSlots([]);
          setBookingError(e instanceof Error ? e.message : t('appts.bookFailed'));
        })
        .finally(() => setLoadingSlots(false));
    },
    [t]
  );

  const openBookingModal = (doc: Doctor) => {
    const defaultDate = findNextWorkingDate(doc);
    setSelectedDoctor(doc);
    setBookingDate(defaultDate);
    setDurationMinutes(30);
    setService(DENTAL_SERVICES[0]);
    setNotes('');
    setSelectedSlot(null);
    setBookingError(null);
    fetchSlots(doc.id, defaultDate, 30);
  };

  useEffect(() => {
    if (selectedDoctor && bookingDate) {
      fetchSlots(selectedDoctor.id, bookingDate, durationMinutes);
    }
  }, [selectedDoctor, bookingDate, durationMinutes, fetchSlots]);

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoctor || !selectedSlot || submitting) return;
    setBookingError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patientId: user?.patientId ?? 0,
          doctorId: selectedDoctor.id,
          operatoryId: null,
          treatmentItemId: null,
          startAtUtc: selectedSlot.startAtUtc,
          durationMinutes,
          visitType: service,
          notes: notes.trim() || null
        })
      });
      const doctorName = selectedDoctor.fullName;
      setSelectedDoctor(null);
      setSelectedSlot(null);
      setBookingConfirmation(t('findDentist.bookingSuccess', { doctor: doctorName }));
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : t('appts.bookFailed'));
      // Refresh live slots in case another patient just booked this slot
      if (selectedDoctor && bookingDate) {
        fetchSlots(selectedDoctor.id, bookingDate, durationMinutes);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const todayIso = toLocalIsoDate(new Date());

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('findDentist.title')}
        subtitle={t('findDentist.subtitle')}
        actions={
          <Link to="/">
            <Button variant="outline" size="sm" leftIcon={<Calendar className="w-4 h-4" />}>
              {t('findDentist.goToMyAppointments')}
            </Button>
          </Link>
        }
      />

      {error && (
        <Alert variant="danger" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {bookingConfirmation && (
        <Alert
          variant="success"
          dismissible
          onDismiss={() => setBookingConfirmation(null)}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{bookingConfirmation}</span>
            <Link to="/">
              <Button size="xs" variant="primary" leftIcon={<CalendarCheck2 className="w-3.5 h-3.5" />}>
                {t('findDentist.goToMyAppointments')}
              </Button>
            </Link>
          </div>
        </Alert>
      )}

      {/* Search & Dental Specialty Filters */}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
          <div className="md:col-span-5">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              placeholder={t('findDentist.searchPlaceholder')}
            />
          </div>
          <div className="md:col-span-4">
            <Select
              aria-label={t('findDentist.allSpecialties')}
              value={specialtyFilter}
              onChange={(e) => setSpecialtyFilter(e.target.value)}
            >
              <option value="">{t('findDentist.allSpecialties')}</option>
              {specialties.map((spec) => (
                <option key={spec} value={spec}>
                  {translateSpecialty(spec)}
                </option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-3">
            <Select
              aria-label={t('findDentist.availabilityFilterLabel')}
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value)}
            >
              <option value="">{t('findDentist.anyDay')}</option>
              {DAY_KEYS.map((key, idx) => (
                <option key={key} value={String(idx)}>
                  {t(key)}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {loading ? (
        <Card>
          <LoadingState label={t('common.loading')} />
        </Card>
      ) : filteredDoctors.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Stethoscope className="w-6 h-6" />}
            title={t('findDentist.emptyTitle')}
            description={t('findDentist.emptyDesc')}
            action={
              (search || specialtyFilter || dayFilter) ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setSpecialtyFilter('');
                    setDayFilter('');
                  }}
                >
                  {t('common.reset')}
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredDoctors.map((doc) => {
            const activeSchedules = doc.schedules.filter((s) => s.isActive);
            const initials = doc.fullName
              .replace(/^Dr\.?\s*/i, '')
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() ?? '')
              .join('');

            return (
              <Card
                key={doc.id}
                data-doctor-code={doc.doctorCode}
                className="flex flex-col justify-between gap-4 hover:border-clinical-300 transition-colors"
              >
                <div className="space-y-4">
                  <div className="flex items-start gap-3.5">
                    <div
                      className="w-12 h-12 rounded-[12px] text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs"
                      style={{ backgroundColor: doc.colorHex || '#0F766E' }}
                    >
                      {initials || 'DR'}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-bold text-base text-ink-950 truncate">{doc.fullName}</h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="primary" size="xs">
                          {translateSpecialty(doc.specialization)}
                        </Badge>
                        <CodePill code={doc.doctorCode} />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between px-3 py-2 rounded-[10px] bg-porcelain-50 border border-porcelain-200 text-xs">
                    <span className="text-ink-600 inline-flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-clinical-600" />
                      <span>{t('findDentist.consultationFee')}</span>
                    </span>
                    <span className="font-bold text-ink-950 dcms-tabular">
                      {formatCurrency(doc.consultationFee, currency)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-ink-700 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-ink-400" />
                      <span>{t('findDentist.workingDays')}</span>
                    </div>
                    {activeSchedules.length === 0 ? (
                      <p className="text-xs text-ink-400">{t('findDentist.noScheduleYet')}</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {activeSchedules.map((s) => (
                          <span
                            key={s.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] bg-porcelain-50 border border-porcelain-200 text-[11px] text-ink-700 dcms-tabular"
                          >
                            <span className="font-semibold text-ink-900">{t(DAY_KEYS[s.dayOfWeek])}</span>
                            <span dir="ltr" className="text-ink-500">
                              {s.startTime.slice(0, 5)}–{s.endTime.slice(0, 5)}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  fullWidth
                  leftIcon={<CalendarCheck2 className="w-4 h-4" />}
                  onClick={() => openBookingModal(doc)}
                >
                  {t('findDentist.viewAndBookBtn')}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      {/* Dentist Detail & Step-by-Step Booking Modal */}
      <Modal
        open={Boolean(selectedDoctor)}
        onClose={() => !submitting && setSelectedDoctor(null)}
        title={selectedDoctor ? t('findDentist.modalTitle', { name: selectedDoctor.fullName }) : ''}
        description={t('findDentist.modalDesc')}
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedDoctor(null)}
              disabled={submitting}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="patient-dentist-booking-form"
              variant="primary"
              size="sm"
              loading={submitting}
              disabled={!selectedSlot || submitting}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
            >
              {t('findDentist.confirmBtn')}
            </Button>
          </>
        }
      >
        {selectedDoctor && (
          <form id="patient-dentist-booking-form" onSubmit={handleConfirmBooking} className="space-y-5">
            {bookingError && (
              <Alert variant="danger" dismissible onDismiss={() => setBookingError(null)}>
                {bookingError}
              </Alert>
            )}

            {/* Selected Dentist Summary Banner */}
            <div className="p-3.5 rounded-[12px] bg-porcelain-50 border border-porcelain-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-3 h-10 rounded-full shrink-0"
                  style={{ backgroundColor: selectedDoctor.colorHex || '#0F766E' }}
                />
                <div className="min-w-0">
                  <div className="font-bold text-sm text-ink-950">{selectedDoctor.fullName}</div>
                  <div className="text-xs text-ink-600 mt-0.5">
                    {translateSpecialty(selectedDoctor.specialization)} ·{' '}
                    <span className="font-semibold text-ink-900">
                      {formatCurrency(selectedDoctor.consultationFee, currency)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {selectedDoctor.schedules
                  .filter((s) => s.isActive)
                  .map((s) => (
                    <Badge key={s.id} variant="neutral" size="xs">
                      {t(DAY_KEYS[s.dayOfWeek])}{' '}
                      <span dir="ltr">
                        {s.startTime.slice(0, 5)}–{s.endTime.slice(0, 5)}
                      </span>
                    </Badge>
                  ))}
              </div>
            </div>

            {/* Step 1: Date & Duration */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-clinical-700">
                {t('findDentist.step1Date')}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label={t('appts.fieldDate')} htmlFor="patient-book-date" required>
                  <Input
                    id="patient-book-date"
                    type="date"
                    min={todayIso}
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    required
                  />
                </FormField>
                <FormField label={t('findDentist.durationLabel')} htmlFor="patient-book-duration">
                  <Select
                    id="patient-book-duration"
                    value={String(durationMinutes)}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  >
                    <option value="30">{t('common.minutesShort', { count: formatNumber(30) })}</option>
                    <option value="45">{t('common.minutesShort', { count: formatNumber(45) })}</option>
                    <option value="60">{t('common.minutesShort', { count: formatNumber(60) })}</option>
                  </Select>
                </FormField>
              </div>
            </div>

            {/* Step 2: Live Open Slots */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-clinical-700">
                {t('findDentist.step2Slot')}
              </h4>
              {loadingSlots ? (
                <div className="p-4 rounded-[10px] border border-porcelain-200 bg-porcelain-50 text-xs text-ink-500">
                  {t('findDentist.loadingSlots')}
                </div>
              ) : slots.length === 0 ? (
                <Alert variant="warning">{t('findDentist.noSlotsForDate')}</Alert>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto p-1">
                  {slots.map((slot) => {
                    const isPicked = selectedSlot?.startAtUtc === slot.startAtUtc;
                    const dt = parseUtc(slot.startAtUtc);
                    return (
                      <button
                        key={slot.startAtUtc}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={`px-3 py-2 rounded-[9px] border text-xs font-semibold transition-all dcms-tabular cursor-pointer ${
                          isPicked
                            ? 'bg-clinical-600 text-white border-clinical-700 shadow-xs'
                            : 'bg-white text-ink-800 border-porcelain-200 hover:border-clinical-500 hover:bg-clinical-50/50'
                        }`}
                      >
                        {formatTime(dt)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Step 3: Dental Service & Notes */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-clinical-700">
                {t('findDentist.step3Details')}
              </h4>
              <FormField label={t('findDentist.serviceLabel')} htmlFor="patient-book-service" required>
                <Select
                  id="patient-book-service"
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                >
                  {DENTAL_SERVICES.map((svc) => (
                    <option key={svc} value={svc}>
                      {translateService(svc)}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label={t('findDentist.notesLabel')} htmlFor="patient-book-notes">
                <Textarea
                  id="patient-book-notes"
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('findDentist.notesPlaceholder')}
                />
              </FormField>
            </div>

            {/* Step 4: Booking Review Summary */}
            <div className="p-4 rounded-[12px] bg-clinical-50/60 border border-clinical-200 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-clinical-800">
                {t('findDentist.step4Review')}
              </div>
              {selectedSlot ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div>
                    <div className="text-ink-500">{t('findDentist.summaryDentist')}</div>
                    <div className="font-bold text-ink-950 mt-0.5">{selectedDoctor.fullName}</div>
                    <div className="text-ink-600">{translateSpecialty(selectedDoctor.specialization)}</div>
                  </div>
                  <div>
                    <div className="text-ink-500">{t('findDentist.summaryDateTime')}</div>
                    <div className="font-bold text-ink-950 mt-0.5 dcms-tabular">
                      {formatDate(parseUtc(selectedSlot.startAtUtc))}
                    </div>
                    <div className="text-ink-600 dcms-tabular">
                      {formatTime(parseUtc(selectedSlot.startAtUtc))} ·{' '}
                      {t('common.minutesShort', { count: formatNumber(durationMinutes) })}
                    </div>
                  </div>
                  <div>
                    <div className="text-ink-500">{t('findDentist.summaryService')}</div>
                    <div className="font-bold text-ink-950 mt-0.5">{translateService(service)}</div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-ink-600">{t('findDentist.selectSlotPrompt')}</p>
              )}
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
