import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  Eye,
  LogIn,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Stethoscope,
  User,
  UserPlus,
  X
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage, type TranslationKey } from '../i18n';
import type {
  AssistantAppointmentItem,
  AssistantBookingSummary,
  AssistantDentistCard,
  AssistantDoctorAppointmentDetail,
  AssistantDoctorAppointmentItem,
  AssistantDoctorScheduleSummary,
  AssistantRoleMode,
  AssistantSlotOption,
  ChatSessionInfoDto,
  ChatStructuredAction,
  ChatTurnRequest,
  ChatTurnResponse
} from '../types/api';
import { AppointmentStatusBadge, Badge, Button, DentalMarkIcon, IconButton } from './ui';

const GUEST_SESSION_STORAGE_KEY = 'dcms_chat_guest_session';

const DENTAL_SERVICE_OPTIONS = [
  'Dental Examination',
  'Teeth Cleaning',
  'Tooth Filling',
  'Root Canal Treatment',
  'Tooth Extraction',
  'Dental Crowns',
  'Dental Bridges',
  'Orthodontic Treatment',
  'Dental Implants',
  'Teeth Whitening'
] as const;

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  isError?: boolean;
  requiresLogin?: boolean;
  fallbackNavigationUrl?: string | null;
  dentists?: AssistantDentistCard[] | null;
  slots?: AssistantSlotOption[] | null;
  selectedDentistIdForSlots?: number | null;
  selectedDateForSlots?: string | null;
  pendingBooking?: AssistantBookingSummary | null;
  bookedAppointment?: AssistantAppointmentItem | null;
  appointments?: AssistantAppointmentItem[] | null;
  doctorScheduleSummary?: AssistantDoctorScheduleSummary | null;
  doctorAppointments?: AssistantDoctorAppointmentItem[] | null;
  doctorAppointmentDetail?: AssistantDoctorAppointmentDetail | null;
}

function getOrCreateGuestSessionKey(): string {
  try {
    let key = sessionStorage.getItem(GUEST_SESSION_STORAGE_KEY);
    if (!key) {
      const rand =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      key = `g_${rand}`;
      sessionStorage.setItem(GUEST_SESSION_STORAGE_KEY, key);
    }
    return key;
  } catch {
    return 'g_fallback_session';
  }
}

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getNextWorkingDayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  if (d.getDay() === 5) {
    d.setDate(d.getDate() + 1);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function SmartDentalAssistant({
  desktopPlacement = 'end'
}: {
  desktopPlacement?: 'end' | 'start';
} = {}) {
  const { user, hasRole } = useAuth();
  const { lang: language, t } = useLanguage();

  // Initial local UI hint — ALWAYS superseded by server-authoritative /api/chat/session-info & turn responses
  const localRoleHint = useMemo<AssistantRoleMode>(() => {
    if (!user) return 'Guest';
    if (hasRole('Admin')) return 'Disabled';
    if (hasRole('Doctor') && user.doctorId) return 'Doctor';
    if (hasRole('Patient') && user.patientId) return 'Patient';
    return 'Disabled';
  }, [hasRole, user]);

  const [serverRoleMode, setServerRoleMode] = useState<AssistantRoleMode>(localRoleHint);
  const [serverSessionInfo, setServerSessionInfo] = useState<ChatSessionInfoDto | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [geminiDegraded, setGeminiDegraded] = useState(false);
  const [activeDentistId, setActiveDentistId] = useState<number | null>(null);
  const [activeDate, setActiveDate] = useState<string>(getNextWorkingDayIso());
  const [draftService, setDraftService] = useState<string>('Dental Examination');
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [quickSuggestions, setQuickSuggestions] = useState<string[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const effectiveRoleMode: AssistantRoleMode = serverSessionInfo?.roleMode ?? serverRoleMode;
  const isEnabled = effectiveRoleMode !== 'Disabled';

  // Reset conversation state immediately on user/role switch (strict cross-user & cross-role isolation)
  useEffect(() => {
    setServerRoleMode(localRoleHint);
    setServerSessionInfo(null);
    setConversationId(null);
    setMessages([]);
    setGeminiDegraded(false);
    setActiveDentistId(null);
    setQuickSuggestions([]);
    setDraftNotes('');
    if (localRoleHint === 'Disabled') {
      setIsOpen(false);
    }
  }, [user?.id, localRoleHint]);

  // Refresh localized quick chips immediately whenever the UI language switches
  useEffect(() => {
    setQuickSuggestions([]);
  }, [language]);

  // Fetch authoritative role mode, welcome message & quick suggestions from server ClaimsPrincipal
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const info = await apiFetch<ChatSessionInfoDto>(
          `/api/chat/session-info?lang=${encodeURIComponent(language)}`
        );
        if (!cancelled) {
          setServerSessionInfo(info);
          setServerRoleMode(info.roleMode);
          if (!info.isEnabled) {
            setIsOpen(false);
          }
        }
      } catch {
        // Non-fatal: falls back to localRoleHint until next turn
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, language]);

  // Auto-scroll to newest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, isOpen]);

  // Focus input on drawer open & close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 100);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const welcomeMessage = useMemo<ChatMessageItem>(() => {
    const fallbackText =
      effectiveRoleMode === 'Doctor'
        ? t('assistant.welcomeDoctor')
        : effectiveRoleMode === 'Patient'
          ? t('assistant.welcomePatient')
          : t('assistant.welcomeGuest');
    const text =
      serverSessionInfo && serverSessionInfo.language === language
        ? serverSessionInfo.welcomeMessage
        : fallbackText;

    return {
      id: `welcome-${effectiveRoleMode}-${language}-${user?.id ?? 'guest'}`,
      role: 'assistant',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  }, [effectiveRoleMode, language, serverSessionInfo, t, user?.id]);

  const defaultChips = useMemo<string[]>(() => {
    if (
      serverSessionInfo &&
      serverSessionInfo.language === language &&
      serverSessionInfo.quickSuggestions.length > 0
    ) {
      return serverSessionInfo.quickSuggestions;
    }

    if (effectiveRoleMode === 'Doctor') {
      return [
        t('assistant.chipDoctorToday'),
        t('assistant.chipDoctorUpcoming'),
        t('assistant.chipDoctorPending'),
        t('assistant.chipDoctorSummary')
      ];
    }

    if (effectiveRoleMode === 'Patient') {
      return [
        t('assistant.chipFindDentist'),
        t('assistant.chipOrtho'),
        t('assistant.chipShowSlots'),
        t('assistant.chipBook'),
        t('assistant.chipMyStatus')
      ];
    }

    return [
      t('assistant.chipFindDentist'),
      t('assistant.chipGuestSpecialties'),
      t('assistant.chipRegisterHelp'),
      t('assistant.chipGuestContact')
    ];
  }, [effectiveRoleMode, language, serverSessionInfo, t]);

  const localizeSpecialty = useCallback(
    (spec: string) => {
      const key = `dentalSpecialty.${spec}` as TranslationKey;
      const translated = t(key);
      return translated === key ? spec : translated;
    },
    [t]
  );

  const localizeService = useCallback(
    (svc: string) => {
      const key = `dentalService.${svc}` as TranslationKey;
      const translated = t(key);
      return translated === key ? svc : translated;
    },
    [t]
  );

  const sendTurn = useCallback(
    async (opts: {
      message?: string | null;
      displayUserLabel?: string;
      action?: ChatStructuredAction | null;
    }) => {
      if (isSending) return;
      const trimmed = opts.message?.trim() ?? null;
      if (!trimmed && !opts.action) return;

      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const userBubbleText = opts.displayUserLabel ?? trimmed;

      if (userBubbleText) {
        setMessages((prev) => [
          ...prev,
          {
            id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: 'user',
            text: userBubbleText,
            timestamp: nowStr
          }
        ]);
      }

      setIsSending(true);
      try {
        const payload: ChatTurnRequest = {
          conversationId,
          message: trimmed,
          language,
          action: opts.action ?? null
        };

        const headers: Record<string, string> = {};
        if (!user) {
          headers['X-Chat-Session-Key'] = getOrCreateGuestSessionKey();
        }

        const resp = await apiFetch<ChatTurnResponse>('/api/chat/message', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        });

        setConversationId(resp.conversationId || null);
        if (resp.roleMode) {
          setServerRoleMode(resp.roleMode);
        }
        if (resp.geminiDegraded) setGeminiDegraded(true);
        if (resp.quickSuggestions && resp.quickSuggestions.length > 0) {
          setQuickSuggestions(resp.quickSuggestions);
        }

        if (resp.slots && resp.slots.length > 0) {
          setActiveDentistId(resp.slots[0].dentistId);
          setActiveDate(resp.slots[0].clinicDate);
        } else if (opts.action?.dentistId) {
          setActiveDentistId(opts.action.dentistId);
        }

        if (resp.pendingBooking) {
          setDraftService(resp.pendingBooking.service || 'Dental Examination');
          setDraftNotes(resp.pendingBooking.notes ?? '');
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: resp.reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            requiresLogin: resp.requiresLogin,
            fallbackNavigationUrl: resp.fallbackNavigationUrl,
            dentists: resp.dentists,
            slots: resp.slots,
            selectedDentistIdForSlots:
              resp.slots?.[0]?.dentistId ?? opts.action?.dentistId ?? activeDentistId,
            selectedDateForSlots:
              resp.slots?.[0]?.clinicDate ?? opts.action?.date ?? activeDate,
            pendingBooking: resp.pendingBooking,
            bookedAppointment: resp.bookedAppointment,
            appointments: resp.appointments,
            doctorScheduleSummary: resp.doctorScheduleSummary,
            doctorAppointments: resp.doctorAppointments,
            doctorAppointmentDetail: resp.doctorAppointmentDetail
          }
        ]);
      } catch (err) {
        const errMsg =
          err instanceof Error && err.message ? err.message : t('assistant.errorFallback');
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: errMsg,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            isError: true,
            fallbackNavigationUrl: effectiveRoleMode === 'Doctor' ? '/appointments' : '/find-dentist'
          }
        ]);
      } finally {
        setIsSending(false);
      }
    },
    [activeDate, activeDentistId, conversationId, effectiveRoleMode, isSending, language, t, user]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = inputText.trim();
    if (!val || isSending) return;
    setInputText('');
    void sendTurn({ message: val });
  };

  const handleReset = async () => {
    const oldId = conversationId;
    setConversationId(null);
    setMessages([]);
    setGeminiDegraded(false);
    setActiveDentistId(null);
    setQuickSuggestions([]);
    setDraftNotes('');

    if (oldId) {
      try {
        const headers: Record<string, string> = {};
        if (!user) headers['X-Chat-Session-Key'] = getOrCreateGuestSessionKey();
        await apiFetch(`/api/chat/conversations/${encodeURIComponent(oldId)}`, {
          method: 'DELETE',
          headers
        });
      } catch {
        // Ignore if already expired
      }
    }
  };

  const visibleMessages = useMemo(
    () => [welcomeMessage, ...messages],
    [welcomeMessage, messages]
  );

  // Admin / unapproved staff roles: hide assistant completely until separate admin scope is approved
  if (!isEnabled) {
    return null;
  }

  const activeChips = quickSuggestions.length > 0 ? quickSuggestions : defaultChips;
  const latestMessageId = visibleMessages[visibleMessages.length - 1]?.id;
  const isDoctorMode = effectiveRoleMode === 'Doctor';
  const isGuestMode = effectiveRoleMode === 'Guest';

  const headerSubtitle = isDoctorMode
    ? t('assistant.subtitleDoctor')
    : isGuestMode
      ? t('assistant.subtitleGuest')
      : t('assistant.subtitle');

  const roleBadgeLabel = isDoctorMode
    ? t('assistant.modeBadgeDoctor')
    : isGuestMode
      ? t('assistant.modeBadgeGuest')
      : t('assistant.modeBadgePatient');

  const inputPlaceholder = isDoctorMode
    ? t('assistant.placeholderDoctor')
    : isGuestMode
      ? t('assistant.placeholderGuest')
      : t('assistant.placeholder');

  return (
    <>
      {/* Floating Ceramic & Deep Cypress Launcher */}
      {!isOpen && (
        <button
          type="button"
          data-testid="assistant-launcher"
          data-role-mode={effectiveRoleMode}
          aria-label={t('assistant.openLabel')}
          aria-expanded={false}
          onClick={() => setIsOpen(true)}
          className={`no-print fixed bottom-3 end-3 sm:bottom-5 sm:end-5 ${
            desktopPlacement === 'start' ? 'lg:end-auto lg:start-6 lg:bottom-6' : ''
          } z-50 inline-flex items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-4 sm:py-3 rounded-full bg-cypress-900 hover:bg-cypress-800 text-porcelain-50 border border-cypress-700/80 shadow-xl transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer`}
        >
          <span className="relative flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-clinical-600/25 border border-clinical-400/40 shrink-0">
            <DentalMarkIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-clinical-200" />
            <Sparkles className="w-2.5 h-2.5 text-amber-300 absolute -top-0.5 -end-0.5" />
          </span>
          <span className="text-xs sm:text-sm font-semibold tracking-tight whitespace-nowrap">
            {t('assistant.shortName')}
          </span>
        </button>
      )}

      {/* Responsive Bilingual Role-Aware Chat Drawer */}
      {isOpen && (
        <section
          role="dialog"
          aria-label={t('assistant.name')}
          data-testid="assistant-drawer"
          data-role-mode={effectiveRoleMode}
          className={`no-print fixed bottom-2.5 inset-x-2.5 sm:inset-x-auto sm:bottom-5 sm:end-5 ${
            desktopPlacement === 'start' ? 'lg:end-auto lg:start-6 lg:bottom-6' : ''
          } z-50 sm:w-[420px] max-w-[calc(100vw-1.25rem)] h-[min(82dvh,650px)] flex flex-col bg-white rounded-[18px] border border-porcelain-200 shadow-2xl overflow-hidden`}
        >
          {/* Deep Cypress Header */}
          <header className="bg-cypress-900 text-porcelain-50 px-4 py-3.5 flex items-center justify-between gap-2 border-b border-cypress-800 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[11px] bg-clinical-600/20 border border-clinical-400/30 flex items-center justify-center shrink-0">
                <DentalMarkIcon className="w-5 h-5 text-clinical-200" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="text-sm font-bold text-white truncate leading-tight">
                    {t('assistant.name')}
                  </h2>
                </div>
                <p className="text-[11px] text-porcelain-300/85 truncate mt-0.5 flex items-center gap-1.5">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                  <span className="truncate">{headerSubtitle}</span>
                  <span
                    data-testid="assistant-role-badge"
                    className="px-1.5 py-0.2 rounded bg-cypress-800 border border-cypress-700 text-[10px] font-semibold text-clinical-200 shrink-0"
                  >
                    {roleBadgeLabel}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <IconButton
                label={t('assistant.resetLabel')}
                variant="dark"
                size="sm"
                onClick={handleReset}
                disabled={isSending}
                data-testid="assistant-reset"
              >
                <RotateCcw className="w-4 h-4" />
              </IconButton>
              <IconButton
                label={t('assistant.closeLabel')}
                variant="dark"
                size="sm"
                onClick={() => setIsOpen(false)}
                data-testid="assistant-close"
              >
                <X className="w-4 h-4" />
              </IconButton>
            </div>
          </header>

          {/* Graceful Degraded Notice */}
          {geminiDegraded && (
            <div className="bg-amber-50 border-b border-amber-200 px-3.5 py-2 text-[11px] text-amber-900 flex items-start gap-2 shrink-0">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>{t('assistant.degradedNotice')}</span>
            </div>
          )}

          {/* Scrollable Message Stream */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3 bg-porcelain-50/70">
            {visibleMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const isLatest = msg.id === latestMessageId;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-2 ${isUser ? 'items-end' : 'items-start'}`}
                >
                  {/* Safe Text Bubble */}
                  <div
                    className={`max-w-[92%] rounded-[14px] px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line break-words ${
                      isUser
                        ? 'bg-cypress-900 text-porcelain-50 rounded-ee-[4px]'
                        : msg.isError
                          ? 'bg-rose-50 text-rose-900 border border-rose-200 rounded-es-[4px]'
                          : 'bg-white text-ink-900 border border-porcelain-200 shadow-xs rounded-es-[4px]'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {/* ── DOCTOR MODE CARDS (READ-ONLY SCHEDULE & APPOINTMENTS) ── */}
                  {!isUser && isDoctorMode && msg.doctorScheduleSummary && (
                    <div
                      className="w-full bg-white rounded-[13px] border border-porcelain-200 p-3 space-y-2.5 shadow-xs"
                      data-testid="assistant-doctor-summary"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-cypress-900">
                          <ClipboardList className="w-3.5 h-3.5 text-clinical-700 shrink-0" />
                          <span>{t('assistant.doctorSummaryTitle')}</span>
                        </div>
                        <Badge variant="primary" size="xs">
                          <span dir="ltr">{msg.doctorScheduleSummary.clinicDate}</span>
                        </Badge>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 text-center">
                        <div className="rounded-[9px] bg-porcelain-50 border border-porcelain-200 p-1.5">
                          <div className="text-sm font-bold text-ink-950 tabular-nums">
                            {msg.doctorScheduleSummary.totalCount}
                          </div>
                          <div className="text-[10px] text-ink-500">
                            {t('assistant.doctorStatTotal')}
                          </div>
                        </div>
                        <div className="rounded-[9px] bg-amber-50/70 border border-amber-200/80 p-1.5">
                          <div className="text-sm font-bold text-amber-900 tabular-nums">
                            {msg.doctorScheduleSummary.pendingCount}
                          </div>
                          <div className="text-[10px] text-amber-700">
                            {t('assistant.doctorStatPending')}
                          </div>
                        </div>
                        <div className="rounded-[9px] bg-clinical-50 border border-clinical-200 p-1.5">
                          <div className="text-sm font-bold text-clinical-900 tabular-nums">
                            {msg.doctorScheduleSummary.confirmedCount}
                          </div>
                          <div className="text-[10px] text-clinical-700">
                            {t('assistant.doctorStatConfirmed')}
                          </div>
                        </div>
                        <div className="rounded-[9px] bg-emerald-50 border border-emerald-200 p-1.5">
                          <div className="text-sm font-bold text-emerald-900 tabular-nums">
                            {msg.doctorScheduleSummary.completedCount}
                          </div>
                          <div className="text-[10px] text-emerald-700">
                            {t('assistant.doctorStatCompleted')}
                          </div>
                        </div>
                      </div>

                      {msg.doctorScheduleSummary.workingHours.length > 0 && (
                        <div className="text-[11px] text-ink-600 flex flex-wrap items-center gap-1.5 pt-0.5">
                          <Clock className="w-3 h-3 text-clinical-700 shrink-0" />
                          <span className="font-semibold">{t('assistant.doctorWorkingHours')}:</span>
                          <span dir="ltr">{msg.doctorScheduleSummary.workingHours.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {!isUser &&
                    isDoctorMode &&
                    msg.doctorAppointments &&
                    msg.doctorAppointments.length > 0 && (
                      <div className="w-full space-y-2" data-testid="assistant-doctor-appointments">
                        {msg.doctorAppointments.map((appt) => (
                          <div
                            key={appt.appointmentId}
                            className="bg-white rounded-[12px] border border-porcelain-200 p-3 space-y-2 shadow-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-ink-950">
                                  <User className="w-3.5 h-3.5 text-clinical-700 shrink-0" />
                                  <span className="truncate">{appt.patientDisplayName}</span>
                                </div>
                                <div className="text-[11px] text-ink-600 mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                  <span dir="ltr" className="font-semibold text-ink-800">
                                    {appt.clinicDate}
                                  </span>
                                  <span dir="ltr">
                                    {appt.startTimeDisplay} – {appt.endTimeDisplay}
                                  </span>
                                </div>
                              </div>
                              <AppointmentStatusBadge status={appt.status} />
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-porcelain-100">
                              <div className="text-[11px] text-ink-600 truncate">
                                {localizeService(appt.service)}
                                {appt.operatoryName ? ` · ${appt.operatoryName}` : ''}
                              </div>
                              <button
                                type="button"
                                disabled={isSending}
                                data-testid={`assistant-doctor-detail-btn-${appt.appointmentId}`}
                                onClick={() =>
                                  void sendTurn({
                                    displayUserLabel: `#${appt.appointmentId} · ${appt.patientDisplayName}`,
                                    action: {
                                      type: 'doctor_appointment_details',
                                      appointmentId: appt.appointmentId
                                    }
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-clinical-200 bg-clinical-50 hover:bg-clinical-600 hover:text-white text-clinical-800 text-[11px] font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                              >
                                <Eye className="w-3 h-3" />
                                <span>{t('assistant.doctorViewDetails')}</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                  {!isUser && isDoctorMode && msg.doctorAppointmentDetail && (
                    <div
                      className="w-full bg-white rounded-[13px] border border-clinical-300 p-3.5 space-y-2.5 shadow-xs"
                      data-testid="assistant-doctor-detail"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-cypress-900">
                          {t('assistant.doctorDetailTitle')} · #{msg.doctorAppointmentDetail.appointmentId}
                        </h3>
                        <AppointmentStatusBadge status={msg.doctorAppointmentDetail.status} />
                      </div>
                      <dl className="grid grid-cols-2 gap-2 text-xs bg-porcelain-50 rounded-[10px] p-2.5 border border-porcelain-200">
                        <div className="col-span-2">
                          <dt className="text-[10px] text-ink-500">
                            {t('assistant.doctorFieldPatient')}
                          </dt>
                          <dd className="font-bold text-ink-950">
                            {msg.doctorAppointmentDetail.patientDisplayName}{' '}
                            <span dir="ltr" className="text-[11px] font-normal text-ink-500">
                              ({msg.doctorAppointmentDetail.patientCode})
                            </span>
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-ink-500">{t('assistant.fieldDate')}</dt>
                          <dd dir="ltr" className="font-semibold text-ink-900 text-start">
                            {msg.doctorAppointmentDetail.clinicDate}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-ink-500">{t('assistant.fieldTime')}</dt>
                          <dd dir="ltr" className="font-semibold text-ink-900 text-start">
                            {msg.doctorAppointmentDetail.startTimeDisplay} –{' '}
                            {msg.doctorAppointmentDetail.endTimeDisplay}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-[10px] text-ink-500">{t('assistant.fieldService')}</dt>
                          <dd className="font-medium text-ink-900">
                            {localizeService(msg.doctorAppointmentDetail.service)}
                            {msg.doctorAppointmentDetail.operatoryName
                              ? ` · ${msg.doctorAppointmentDetail.operatoryName}`
                              : ''}
                          </dd>
                        </div>
                        {msg.doctorAppointmentDetail.notes && (
                          <div className="col-span-2">
                            <dt className="text-[10px] text-ink-500">
                              {t('assistant.doctorFieldNotes')}
                            </dt>
                            <dd className="text-ink-800">{msg.doctorAppointmentDetail.notes}</dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  )}

                  {/* ── PATIENT & GUEST PUBLIC DENTIST CARDS (NEVER SHOWN IN DOCTOR MODE) ── */}
                  {!isUser && !isDoctorMode && msg.dentists && msg.dentists.length > 0 && (
                    <div className="w-full space-y-2" data-testid="assistant-dentist-cards">
                      {msg.dentists.map((doc) => (
                        <div
                          key={doc.dentistId}
                          className="bg-white rounded-[12px] border border-porcelain-200 p-3 shadow-xs space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <Stethoscope className="w-3.5 h-3.5 text-clinical-700 shrink-0" />
                                <span className="font-bold text-xs sm:text-sm text-ink-950 truncate">
                                  {doc.fullName}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <Badge variant="primary" size="xs">
                                  {localizeSpecialty(doc.specialization)}
                                </Badge>
                                <span className="text-[11px] font-semibold text-ink-700 tabular-nums">
                                  {doc.consultationFee} {doc.currencyCode}
                                </span>
                              </div>
                            </div>
                          </div>

                          {doc.workingDaysSummary.length > 0 && (
                            <div className="text-[11px] text-ink-500 flex flex-wrap gap-1">
                              {doc.workingDaysSummary.slice(0, 4).map((w) => (
                                <span
                                  key={w}
                                  className="px-1.5 py-0.5 rounded bg-porcelain-100 text-ink-700 text-[10px]"
                                >
                                  {w}
                                </span>
                              ))}
                            </div>
                          )}

                          <Button
                            size="xs"
                            variant="primary"
                            fullWidth
                            disabled={isSending}
                            leftIcon={<Calendar className="w-3.5 h-3.5" />}
                            data-testid={`assistant-select-dentist-${doc.dentistId}`}
                            onClick={() => {
                              const dateToUse = activeDate || getNextWorkingDayIso();
                              setActiveDentistId(doc.dentistId);
                              setActiveDate(dateToUse);
                              void sendTurn({
                                displayUserLabel: `${doc.fullName} (${dateToUse})`,
                                action: {
                                  type: 'select_dentist',
                                  dentistId: doc.dentistId,
                                  date: dateToUse
                                }
                              });
                            }}
                          >
                            {t('assistant.selectDentist')}
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Interactive Date Picker & Live Available Slot Pills (Patient & Guest Preview Only) */}
                  {!isUser &&
                    !isDoctorMode &&
                    isLatest &&
                    ((msg.slots && msg.slots.length > 0) ||
                      (activeDentistId &&
                        !msg.dentists &&
                        !msg.pendingBooking &&
                        !msg.bookedAppointment &&
                        !msg.appointments &&
                        !msg.requiresLogin)) && (
                      <div
                        className="w-full bg-white rounded-[12px] border border-porcelain-200 p-3 space-y-2.5 shadow-xs"
                        data-testid="assistant-slots-panel"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="assistant-date-picker"
                            className="text-[11px] font-bold text-ink-700 flex items-center gap-1.5"
                          >
                            <Calendar className="w-3.5 h-3.5 text-clinical-700" />
                            <span>{t('assistant.chooseDateLabel')}</span>
                          </label>
                          <input
                            id="assistant-date-picker"
                            data-testid="assistant-date-picker"
                            type="date"
                            dir="ltr"
                            min={getTodayIso()}
                            value={msg.selectedDateForSlots ?? activeDate}
                            disabled={isSending}
                            onChange={(e) => {
                              const newDate = e.target.value;
                              if (!newDate) return;
                              setActiveDate(newDate);
                              const targetDentist =
                                msg.selectedDentistIdForSlots ?? activeDentistId;
                              if (targetDentist) {
                                void sendTurn({
                                  displayUserLabel: newDate,
                                  action: {
                                    type: 'change_date',
                                    dentistId: targetDentist,
                                    date: newDate
                                  }
                                });
                              }
                            }}
                            className="text-xs px-2 py-1 rounded-[8px] border border-porcelain-300 bg-porcelain-50 text-ink-900 focus:outline-none focus:ring-2 focus:ring-clinical-500/30"
                          />
                        </div>

                        {msg.slots && msg.slots.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-semibold text-ink-500">
                              {t('assistant.availableSlotsTitle')} ({msg.slots.length})
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {msg.slots.slice(0, 12).map((slot, idx) => (
                                <button
                                  key={slot.slotToken}
                                  type="button"
                                  disabled={isSending}
                                  data-testid={`assistant-slot-${idx}`}
                                  onClick={() =>
                                    void sendTurn({
                                      displayUserLabel: `${slot.clinicDate} · ${slot.displayTime}`,
                                      action: {
                                        type: 'select_slot',
                                        dentistId: slot.dentistId,
                                        slotToken: slot.slotToken,
                                        service: draftService
                                      }
                                    })
                                  }
                                  className="px-2.5 py-2 rounded-[9px] border border-clinical-200 bg-clinical-50/60 hover:bg-clinical-600 hover:text-white hover:border-clinical-600 text-clinical-900 text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <Clock className="w-3 h-3 shrink-0" />
                                  <span dir="ltr">{slot.displayTime}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                  {/* Explicit Booking Confirmation Card (Patient Mode Only) */}
                  {!isUser && effectiveRoleMode === 'Patient' && isLatest && msg.pendingBooking && (
                    <div
                      className="w-full bg-white rounded-[13px] border-2 border-clinical-600/60 p-3.5 space-y-3 shadow-sm"
                      data-testid="assistant-confirm-card"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-xs sm:text-sm font-bold text-cypress-900">
                            {t('assistant.confirmCardTitle')}
                          </h3>
                          <p className="text-[11px] text-ink-500 mt-0.5">
                            {t('assistant.confirmCardHint')}
                          </p>
                        </div>
                        <Badge variant="warning" size="xs">
                          {t('assistant.minutesShort', {
                            min: msg.pendingBooking.durationMinutes
                          })}
                        </Badge>
                      </div>

                      <dl className="grid grid-cols-2 gap-2 text-xs bg-porcelain-50 rounded-[10px] p-2.5 border border-porcelain-200">
                        <div className="col-span-2">
                          <dt className="text-[10px] text-ink-500">{t('assistant.fieldDentist')}</dt>
                          <dd className="font-bold text-ink-950">
                            {msg.pendingBooking.dentistName} ·{' '}
                            <span className="font-medium text-clinical-700">
                              {localizeSpecialty(msg.pendingBooking.dentalSpecialty)}
                            </span>
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-ink-500">{t('assistant.fieldDate')}</dt>
                          <dd dir="ltr" className="font-semibold text-ink-900 text-start">
                            {msg.pendingBooking.clinicDate}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-ink-500">{t('assistant.fieldTime')}</dt>
                          <dd dir="ltr" className="font-semibold text-ink-900 text-start">
                            {msg.pendingBooking.displayTime}
                          </dd>
                        </div>
                      </dl>

                      <div className="space-y-2">
                        <div>
                          <label
                            htmlFor="assistant-service-select"
                            className="block text-[11px] font-semibold text-ink-700 mb-1"
                          >
                            {t('assistant.fieldService')}
                          </label>
                          <select
                            id="assistant-service-select"
                            value={draftService}
                            disabled={isSending}
                            onChange={(e) => setDraftService(e.target.value)}
                            className="w-full text-xs px-2.5 py-2 rounded-[9px] border border-porcelain-300 bg-white text-ink-900 focus:outline-none focus:ring-2 focus:ring-clinical-500/30"
                          >
                            {DENTAL_SERVICE_OPTIONS.map((svc) => (
                              <option key={svc} value={svc}>
                                {localizeService(svc)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="assistant-notes-input"
                            className="block text-[11px] font-semibold text-ink-700 mb-1"
                          >
                            {t('assistant.fieldNotes')}
                          </label>
                          <input
                            id="assistant-notes-input"
                            type="text"
                            maxLength={250}
                            value={draftNotes}
                            disabled={isSending}
                            onChange={(e) => setDraftNotes(e.target.value)}
                            placeholder={t('assistant.notesPlaceholder')}
                            className="w-full text-xs px-2.5 py-1.5 rounded-[9px] border border-porcelain-300 bg-white text-ink-900 focus:outline-none focus:ring-2 focus:ring-clinical-500/30"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="primary"
                          fullWidth
                          loading={isSending}
                          data-testid="assistant-confirm-booking"
                          onClick={() =>
                            void sendTurn({
                              displayUserLabel: t('assistant.confirmBookingBtn'),
                              action: {
                                type: 'confirm_booking',
                                service: draftService,
                                notes: draftNotes.trim() || undefined,
                                idempotencyKey: msg.pendingBooking!.idempotencyKey
                              }
                            })
                          }
                        >
                          {t('assistant.confirmBookingBtn')}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSending}
                          data-testid="assistant-cancel-booking"
                          onClick={() =>
                            void sendTurn({
                              displayUserLabel: t('assistant.cancelBookingBtn'),
                              action: { type: 'cancel_booking' }
                            })
                          }
                        >
                          {t('assistant.cancelBookingBtn')}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Confirmed & Persisted Booking Receipt (Patient Mode Only) */}
                  {!isUser && effectiveRoleMode === 'Patient' && msg.bookedAppointment && (
                    <div
                      className="w-full bg-emerald-50 rounded-[13px] border border-emerald-200 p-3.5 space-y-2"
                      data-testid="assistant-booked-receipt"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-emerald-900 font-bold text-xs sm:text-sm">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>{t('assistant.bookedTitle')}</span>
                        </div>
                        <AppointmentStatusBadge status={msg.bookedAppointment.status} />
                      </div>
                      <div className="text-xs text-emerald-950 space-y-0.5">
                        <div className="font-semibold">
                          {t('assistant.bookedId', {
                            id: msg.bookedAppointment.appointmentId
                          })}{' '}
                          · {msg.bookedAppointment.dentistName}
                        </div>
                        <div dir="ltr" className="text-start text-emerald-800">
                          {msg.bookedAppointment.clinicDate} · {msg.bookedAppointment.displayTime}
                        </div>
                        <div className="text-emerald-800">
                          {localizeService(msg.bookedAppointment.service)}
                        </div>
                      </div>
                      <Link
                        to="/"
                        onClick={() => setIsOpen(false)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-clinical-800 hover:underline pt-1"
                      >
                        <span>{t('assistant.viewMyAppointments')}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}

                  {/* Personal Appointment Status Cards (Patient Mode Only) */}
                  {!isUser &&
                    effectiveRoleMode === 'Patient' &&
                    msg.appointments &&
                    msg.appointments.length > 0 && (
                      <div className="w-full space-y-2" data-testid="assistant-appointments-list">
                        {msg.appointments.map((appt) => (
                          <div
                            key={appt.appointmentId}
                            className="bg-white rounded-[11px] border border-porcelain-200 p-3 space-y-1.5 shadow-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-xs text-ink-950 truncate">
                                {appt.dentistName}
                              </span>
                              <AppointmentStatusBadge status={appt.status} />
                            </div>
                            <div className="text-[11px] text-ink-600 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                              <span dir="ltr">{appt.clinicDate}</span>
                              <span dir="ltr">{appt.displayTime}</span>
                              <span>{localizeService(appt.service)}</span>
                            </div>
                            {appt.cancellationReason && (
                              <div className="text-[11px] text-rose-700">
                                {appt.cancellationReason}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                  {/* Guest Login / Registration CTA */}
                  {!isUser && msg.requiresLogin && (
                    <div
                      className="w-full flex flex-wrap items-center gap-2 pt-0.5"
                      data-testid="assistant-login-cta"
                    >
                      <Link
                        to="/login"
                        onClick={() => setIsOpen(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-cypress-900 hover:bg-cypress-800 text-porcelain-50 text-xs font-semibold transition-colors"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>{t('assistant.signInBtn')}</span>
                      </Link>
                      <Link
                        to="/register"
                        onClick={() => setIsOpen(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] border border-porcelain-300 bg-white hover:bg-porcelain-100 text-ink-800 text-xs font-semibold transition-colors"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{t('assistant.registerBtn')}</span>
                      </Link>
                    </div>
                  )}

                  {/* Graceful Direct Navigation Fallback Link */}
                  {!isUser &&
                    msg.fallbackNavigationUrl &&
                    !msg.requiresLogin &&
                    !msg.bookedAppointment &&
                    isLatest &&
                    (msg.fallbackNavigationUrl === '/find-dentist' ||
                      msg.fallbackNavigationUrl === '/appointments') && (
                      <Link
                        to={msg.fallbackNavigationUrl}
                        onClick={() => setIsOpen(false)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-clinical-700 hover:text-clinical-800 hover:underline px-1"
                      >
                        <span>
                          {msg.fallbackNavigationUrl === '/appointments'
                            ? t('assistant.openAppointmentsLink')
                            : t('assistant.openDirectoryLink')}
                        </span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                </div>
              );
            })}

            {/* Loading / Thinking Indicator */}
            {isSending && (
              <div className="flex items-start" data-testid="assistant-loading">
                <div className="bg-white border border-porcelain-200 rounded-[14px] rounded-es-[4px] px-3.5 py-2.5 flex items-center gap-2 text-xs text-ink-500 shadow-xs">
                  <MessageSquare className="w-3.5 h-3.5 text-clinical-600 animate-pulse shrink-0" />
                  <span>{t('assistant.thinking')}</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Role-Aware Quick Suggestions Strip */}
          {activeChips.length > 0 && (
            <div
              data-testid="assistant-quick-chips"
              className="px-3 py-2 bg-white border-t border-porcelain-200 flex items-center gap-1.5 overflow-x-auto shrink-0"
            >
              {activeChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isSending}
                  onClick={() => void sendTurn({ message: chip })}
                  className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-porcelain-100 hover:bg-clinical-50 hover:text-clinical-800 hover:border-clinical-300 text-ink-700 border border-porcelain-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          {/* Composer + Role-Specific Safety Disclaimer */}
          <div className="p-3 bg-white border-t border-porcelain-200 space-y-1.5 shrink-0">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                data-testid="assistant-input"
                type="text"
                maxLength={1000}
                value={inputText}
                disabled={isSending}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={inputPlaceholder}
                className="flex-1 min-w-0 px-3 py-2 rounded-[11px] border border-porcelain-300 bg-porcelain-50/70 focus:bg-white text-xs sm:text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-clinical-500/30 focus:border-clinical-600"
              />
              <button
                type="submit"
                data-testid="assistant-send"
                disabled={isSending || !inputText.trim()}
                aria-label={t('assistant.sendLabel')}
                className="w-9 h-9 rounded-[11px] bg-cypress-900 hover:bg-cypress-800 disabled:opacity-45 text-porcelain-50 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4 rtl:-scale-x-100" />
              </button>
            </form>
            <p className="text-[10px] text-ink-400 text-center leading-tight">
              {isDoctorMode ? t('assistant.disclaimerDoctor') : t('assistant.disclaimer')}
            </p>
          </div>
        </section>
      )}
    </>
  );
}
