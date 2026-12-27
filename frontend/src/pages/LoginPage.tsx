import React, { Suspense, lazy, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Activity,
  CalendarCheck2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileCheck2,
  HelpCircle,
  Lock,
  Mail,
  ShieldCheck,
  UserPlus
} from 'lucide-react';
const SmartDentalAssistant = lazy(() =>
  import('../components/SmartDentalAssistant').then((m) => ({ default: m.SmartDentalAssistant }))
);
import {
  Alert,
  Badge,
  Button,
  DentalMarkIcon,
  FormField,
  Input,
  LanguageSwitcher
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage, type TranslationKey } from '../i18n';

const SHOW_DEMO_QUICK_FILL =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';

const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD ?? '';

const DEMO_ACCOUNTS: Array<{ labelKey: TranslationKey; email: string }> = [
  { labelKey: 'login.demoAdmin', email: 'admin@dentalclinic.local' },
  { labelKey: 'login.demoReceptionist', email: 'reception@dentalclinic.local' },
  { labelKey: 'login.demoDoctorSalma', email: 'dr.salma@dentalclinic.local' },
  { labelKey: 'login.demoAccountant', email: 'accountant@dentalclinic.local' },
  { labelKey: 'login.demoPatient', email: 'patient@dentalclinic.local' }
];

export function LoginPage() {
  const { user, loading: authLoading, login } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [email, setEmail] = useState(SHOW_DEMO_QUICK_FILL ? 'admin@dentalclinic.local' : '');
  const [password, setPassword] = useState(SHOW_DEMO_QUICK_FILL ? DEMO_PASSWORD : '');
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  if (!authLoading && user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const nextFieldErrors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextFieldErrors.email = t('login.validationEmailRequired');
    }
    if (!password) {
      nextFieldErrors.password = t('login.validationPasswordRequired');
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await login(trimmedEmail, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login.failedFallback'));
    } finally {
      setSubmitting(false);
    }
  };

  const capabilities = [
    {
      icon: <Activity className="w-4 h-4 text-clinical-200" />,
      title: t('login.featureOdontogramTitle'),
      desc: t('login.featureOdontogramDesc')
    },
    {
      icon: <CalendarCheck2 className="w-4 h-4 text-clinical-200" />,
      title: t('login.featureSchedulingTitle'),
      desc: t('login.featureSchedulingDesc')
    },
    {
      icon: <FileCheck2 className="w-4 h-4 text-clinical-200" />,
      title: t('login.featureRecordsTitle'),
      desc: t('login.featureRecordsDesc')
    },
    {
      icon: <ShieldCheck className="w-4 h-4 text-clinical-200" />,
      title: t('login.featurePrivacyTitle'),
      desc: t('login.featurePrivacyDesc')
    }
  ];

  return (
    <div className="min-h-[100dvh] bg-porcelain-50 grid grid-cols-1 lg:grid-cols-12">
      {/* Clinical Brand & Capabilities Welcome Panel */}
      <section className="lg:col-span-6 xl:col-span-7 bg-cypress-900 text-white relative overflow-hidden flex flex-col justify-between px-4 py-4 sm:p-8 lg:p-10 xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -end-24 w-96 h-96 rounded-full bg-clinical-600/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -start-24 w-80 h-80 rounded-full bg-clinical-500/15 blur-3xl"
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[11px] bg-clinical-600 text-white flex items-center justify-center shrink-0 ring-1 ring-clinical-500/40 shadow-sm">
              <DentalMarkIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-base tracking-tight text-white leading-tight">
                {t('app.name')}
              </div>
              <div className="text-xs text-porcelain-300/80 leading-tight mt-0.5">
                {t('login.brandTagline')}
              </div>
            </div>
          </div>

          <div className="lg:hidden">
            <LanguageSwitcher variant="compact" />
          </div>
        </div>

        <div className="relative z-10 mt-3 mb-1 sm:my-6 lg:my-10 space-y-4 lg:space-y-6 max-w-2xl">
          <div className="space-y-1.5 sm:space-y-3">
            <h1 className="text-lg sm:text-3xl xl:text-4xl font-bold tracking-tight text-white leading-snug sm:leading-tight">
              {t('login.heroTitle')}
            </h1>
            <p className="hidden sm:block text-sm sm:text-base text-porcelain-200/85 leading-relaxed">
              {t('login.heroSubtitle')}
            </p>
          </div>

          <div className="hidden sm:grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
            {capabilities.map((cap) => (
              <div
                key={cap.title}
                className="p-4 rounded-[12px] bg-cypress-800/75 border border-cypress-700/80 space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-[8px] bg-clinical-600/25 border border-clinical-500/30 flex items-center justify-center shrink-0">
                    {cap.icon}
                  </span>
                  <h2 className="text-xs font-bold text-white leading-snug">{cap.title}</h2>
                </div>
                <p className="text-xs text-porcelain-300/80 leading-relaxed">{cap.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden lg:flex relative z-10 pt-4 pb-24 ps-60 border-t border-cypress-800 items-center gap-2 text-xs text-porcelain-300/75">
          <ShieldCheck className="w-4 h-4 text-clinical-200 shrink-0" />
          <span>{t('login.securityFooter')}</span>
        </div>
      </section>

      {/* Sign-In Form Workspace */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-4 pt-4 pb-24 sm:p-8 sm:pb-24 lg:p-10">
        <div className="hidden lg:flex items-center justify-end">
          <LanguageSwitcher variant="surface" />
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-2 sm:py-4">
          <div className="bg-white rounded-[16px] border border-porcelain-200 shadow-[var(--shadow-card)] p-5 sm:p-8 space-y-5 sm:space-y-6">
            <div className="space-y-2">
              <Badge variant="primary" size="xs" icon={<Lock className="w-3 h-3" />}>
                {t('login.cardBadge')}
              </Badge>
              <h2 className="text-xl sm:text-2xl font-bold text-ink-950 tracking-tight">
                {t('login.title')}
              </h2>
              <p className="text-sm text-ink-500 leading-relaxed">{t('login.subtitle')}</p>
            </div>

            {error && (
              <Alert variant="danger" dismissible onDismiss={() => setError(null)}>
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <FormField
                label={t('login.emailLabel')}
                htmlFor="login-email"
                required
                error={fieldErrors.email}
              >
                <div dir="ltr" className="relative">
                  <Mail
                    aria-hidden="true"
                    className="w-4 h-4 text-ink-400 pointer-events-none absolute start-3 top-1/2 -translate-y-1/2"
                  />
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    required
                    hasError={Boolean(fieldErrors.email)}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                    }}
                    placeholder={t('login.emailPlaceholder')}
                    className="ps-9"
                  />
                </div>
              </FormField>

              <FormField
                label={t('login.passwordLabel')}
                htmlFor="login-password"
                required
                error={fieldErrors.password}
              >
                <div dir="ltr" className="relative">
                  <Lock
                    aria-hidden="true"
                    className="w-4 h-4 text-ink-400 pointer-events-none absolute start-3 top-1/2 -translate-y-1/2"
                  />
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    hasError={Boolean(fieldErrors.password)}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((p) => ({ ...p, password: undefined }));
                      }
                    }}
                    placeholder={t('login.passwordPlaceholder')}
                    className="ps-9 pe-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                    className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[8px] inline-flex items-center justify-center text-ink-400 hover:text-ink-700 hover:bg-porcelain-100 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </FormField>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
              >
                {submitting ? t('login.submittingBtn') : t('login.submitBtn')}
              </Button>
            </form>

            {/* Patient Self-Registration CTA */}
            <div className="p-3.5 rounded-[12px] bg-clinical-50/70 border border-clinical-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs font-semibold text-clinical-900">
                {t('login.newPatientPrompt')}
              </div>
              <Link to="/register" className="w-full sm:w-auto shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  fullWidth
                  leftIcon={<UserPlus className="w-3.5 h-3.5" />}
                >
                  {t('login.createPatientAccount')}
                </Button>
              </Link>
            </div>

            {/* Honest Account Provisioning & Password Recovery Guidance */}
            <div className="pt-3 border-t border-porcelain-200">
              <button
                type="button"
                onClick={() => setShowHelp((prev) => !prev)}
                aria-expanded={showHelp}
                className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-clinical-700 hover:text-clinical-800 py-1 cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('login.helpToggle')}</span>
                </span>
                {showHelp ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>

              {showHelp && (
                <div className="mt-2.5 p-3.5 rounded-[10px] bg-porcelain-50 border border-porcelain-200 space-y-1.5 text-xs text-ink-700 leading-relaxed">
                  <div className="font-bold text-ink-900">{t('login.helpTitle')}</div>
                  <p>{t('login.helpBody1')}</p>
                  <p className="text-ink-500">{t('login.helpBody2')}</p>
                </div>
              )}
            </div>

            {SHOW_DEMO_QUICK_FILL && (
              <div className="pt-4 border-t border-porcelain-200 space-y-2.5">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
                    {t('login.devQuickFillTitle')}
                  </div>
                  <div className="text-[11px] text-ink-400 mt-0.5">{t('login.devQuickFillHint')}</div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword(DEMO_PASSWORD);
                        setFieldErrors({});
                        setError(null);
                      }}
                      className="text-start px-3 py-2 rounded-[10px] border border-porcelain-200 bg-porcelain-50/70 hover:border-clinical-500 hover:bg-clinical-50/60 text-xs transition-colors cursor-pointer"
                    >
                      <div className="font-bold text-ink-900">{t(acc.labelKey)}</div>
                      <div dir="ltr" className="text-[11px] text-ink-500 truncate mt-0.5 text-start">
                        {acc.email}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="text-center text-xs text-ink-400 pt-2">
          {t('app.name')} · {t('app.subtitle')}
        </div>
      </main>
      <Suspense fallback={null}>
        <SmartDentalAssistant desktopPlacement="start" />
      </Suspense>
    </div>
  );
}
