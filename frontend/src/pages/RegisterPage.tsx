import React, { Suspense, lazy, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  CalendarCheck2,
  ClipboardCheck,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Stethoscope,
  User,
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
  LanguageSwitcher,
  Select
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n';
import { PHONE_REGEX, STRONG_PASSWORD_REGEX, toLocalIsoDate } from '../utils/clinical';

interface RegisterErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
}

export function RegisterPage() {
  const { user, loading: authLoading, registerPatient } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: '',
    password: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!authLoading && user) {
    return <Navigate to="/" replace />;
  }

  const todayIso = toLocalIsoDate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const nextErrors: RegisterErrors = {};
    const fullName = form.fullName.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();

    if (fullName.length < 2) {
      nextErrors.fullName = t('register.valFullName');
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = t('register.valEmail');
    }
    if (!phone || !PHONE_REGEX.test(phone)) {
      nextErrors.phone = t('register.valPhone');
    }
    if (!STRONG_PASSWORD_REGEX.test(form.password)) {
      nextErrors.password = t('register.valPassword');
    }
    if (form.confirmPassword !== form.password) {
      nextErrors.confirmPassword = t('register.valConfirm');
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await registerPatient({
        fullName,
        email,
        phone,
        password: form.password,
        confirmPassword: form.confirmPassword,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender ? Number(form.gender) : null
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('register.failedFallback'));
    } finally {
      setSubmitting(false);
    }
  };

  const benefits = [
    {
      icon: <Stethoscope className="w-4 h-4 text-clinical-200" />,
      title: t('register.benefit1Title'),
      desc: t('register.benefit1Desc')
    },
    {
      icon: <CalendarCheck2 className="w-4 h-4 text-clinical-200" />,
      title: t('register.benefit2Title'),
      desc: t('register.benefit2Desc')
    },
    {
      icon: <ClipboardCheck className="w-4 h-4 text-clinical-200" />,
      title: t('register.benefit3Title'),
      desc: t('register.benefit3Desc')
    },
    {
      icon: <ShieldCheck className="w-4 h-4 text-clinical-200" />,
      title: t('register.benefit4Title'),
      desc: t('register.benefit4Desc')
    }
  ];

  return (
    <div className="min-h-[100dvh] bg-porcelain-50 grid grid-cols-1 lg:grid-cols-12">
      {/* Deep Cypress Dental Brand Panel */}
      <section className="lg:col-span-5 xl:col-span-6 bg-cypress-900 text-white relative overflow-hidden flex flex-col justify-between px-4 py-4 sm:p-8 lg:p-10 xl:p-14">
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
              {t('register.heroTitle')}
            </h1>
            <p className="hidden sm:block text-sm sm:text-base text-porcelain-200/85 leading-relaxed">
              {t('register.heroSubtitle')}
            </p>
          </div>

          <div className="hidden sm:grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
            {benefits.map((b) => (
              <div
                key={b.title}
                className="p-4 rounded-[12px] bg-cypress-800/75 border border-cypress-700/80 space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-[8px] bg-clinical-600/25 border border-clinical-500/30 flex items-center justify-center shrink-0">
                    {b.icon}
                  </span>
                  <h2 className="text-xs font-bold text-white leading-snug">{b.title}</h2>
                </div>
                <p className="text-xs text-porcelain-300/80 leading-relaxed">{b.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden lg:flex relative z-10 pt-4 pb-16 border-t border-cypress-800 items-center gap-2 text-xs text-porcelain-300/75">
          <ShieldCheck className="w-4 h-4 text-clinical-200 shrink-0" />
          <span>{t('register.roleNotice')}</span>
        </div>
      </section>

      {/* Patient Registration Form Workspace */}
      <main className="lg:col-span-7 xl:col-span-6 flex flex-col justify-between px-4 pt-4 pb-24 sm:p-8 sm:pb-24 lg:p-10">
        <div className="hidden lg:flex items-center justify-end">
          <LanguageSwitcher variant="surface" />
        </div>

        <div className="w-full max-w-lg mx-auto my-auto py-2 sm:py-4">
          <div className="bg-white rounded-[16px] border border-porcelain-200 shadow-[var(--shadow-card)] p-5 sm:p-8 space-y-5">
            <div className="space-y-2">
              <Badge variant="primary" size="xs" icon={<UserPlus className="w-3 h-3" />}>
                {t('register.badge')}
              </Badge>
              <h2 className="text-xl sm:text-2xl font-bold text-ink-950 tracking-tight">
                {t('register.title')}
              </h2>
              <p className="text-sm text-ink-500 leading-relaxed">{t('register.subtitle')}</p>
            </div>

            {error && (
              <Alert variant="danger" dismissible onDismiss={() => setError(null)}>
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <FormField
                label={t('register.fullNameLabel')}
                htmlFor="reg-fullname"
                required
                error={fieldErrors.fullName}
              >
                <div className="relative">
                  <User
                    aria-hidden="true"
                    className="w-4 h-4 text-ink-400 pointer-events-none absolute start-3 top-1/2 -translate-y-1/2"
                  />
                  <Input
                    id="reg-fullname"
                    type="text"
                    autoComplete="name"
                    required
                    hasError={Boolean(fieldErrors.fullName)}
                    value={form.fullName}
                    onChange={(e) => {
                      setForm({ ...form, fullName: e.target.value });
                      if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: undefined }));
                    }}
                    placeholder={t('register.fullNamePlaceholder')}
                    className="ps-9"
                  />
                </div>
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormField
                  label={t('register.emailLabel')}
                  htmlFor="reg-email"
                  required
                  error={fieldErrors.email}
                >
                  <div dir="ltr" className="relative">
                    <Mail
                      aria-hidden="true"
                      className="w-4 h-4 text-ink-400 pointer-events-none absolute start-3 top-1/2 -translate-y-1/2"
                    />
                    <Input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      required
                      hasError={Boolean(fieldErrors.email)}
                      value={form.email}
                      onChange={(e) => {
                        setForm({ ...form, email: e.target.value });
                        if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                      }}
                      placeholder={t('register.emailPlaceholder')}
                      className="ps-9"
                    />
                  </div>
                </FormField>

                <FormField
                  label={t('register.phoneLabel')}
                  htmlFor="reg-phone"
                  required
                  error={fieldErrors.phone}
                >
                  <div dir="ltr" className="relative">
                    <Phone
                      aria-hidden="true"
                      className="w-4 h-4 text-ink-400 pointer-events-none absolute start-3 top-1/2 -translate-y-1/2"
                    />
                    <Input
                      id="reg-phone"
                      type="tel"
                      autoComplete="tel"
                      required
                      hasError={Boolean(fieldErrors.phone)}
                      value={form.phone}
                      onChange={(e) => {
                        setForm({ ...form, phone: e.target.value });
                        if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: undefined }));
                      }}
                      placeholder={t('register.phonePlaceholder')}
                      className="ps-9"
                    />
                  </div>
                </FormField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormField label={t('register.dobLabel')} htmlFor="reg-dob">
                  <Input
                    id="reg-dob"
                    type="date"
                    max={todayIso}
                    value={form.dateOfBirth}
                    onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                  />
                </FormField>

                <FormField label={t('register.genderLabel')} htmlFor="reg-gender">
                  <Select
                    id="reg-gender"
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  >
                    <option value="">{t('patients.optionalGender')}</option>
                    <option value="1">{t('gender.1')}</option>
                    <option value="2">{t('gender.2')}</option>
                  </Select>
                </FormField>
              </div>

              <FormField
                label={t('register.passwordLabel')}
                htmlFor="reg-password"
                required
                hint={t('register.passwordHint')}
                error={fieldErrors.password}
              >
                <div dir="ltr" className="relative">
                  <Lock
                    aria-hidden="true"
                    className="w-4 h-4 text-ink-400 pointer-events-none absolute start-3 top-1/2 -translate-y-1/2"
                  />
                  <Input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    hasError={Boolean(fieldErrors.password)}
                    value={form.password}
                    onChange={(e) => {
                      setForm({ ...form, password: e.target.value });
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                    }}
                    placeholder={t('register.passwordPlaceholder')}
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

              <FormField
                label={t('register.confirmPasswordLabel')}
                htmlFor="reg-confirm-password"
                required
                error={fieldErrors.confirmPassword}
              >
                <div dir="ltr" className="relative">
                  <Lock
                    aria-hidden="true"
                    className="w-4 h-4 text-ink-400 pointer-events-none absolute start-3 top-1/2 -translate-y-1/2"
                  />
                  <Input
                    id="reg-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    hasError={Boolean(fieldErrors.confirmPassword)}
                    value={form.confirmPassword}
                    onChange={(e) => {
                      setForm({ ...form, confirmPassword: e.target.value });
                      if (fieldErrors.confirmPassword) {
                        setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
                      }
                    }}
                    placeholder={t('register.confirmPasswordPlaceholder')}
                    className="ps-9 pe-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? t('login.hidePassword') : t('login.showPassword')}
                    className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[8px] inline-flex items-center justify-center text-ink-400 hover:text-ink-700 hover:bg-porcelain-100 transition-colors cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </FormField>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                leftIcon={<UserPlus className="w-4 h-4" />}
              >
                {submitting ? t('register.submittingBtn') : t('register.submitBtn')}
              </Button>
            </form>

            <div className="pt-3 border-t border-porcelain-200 flex flex-wrap items-center justify-center gap-1.5 text-sm text-ink-600">
              <span>{t('register.alreadyHaveAccount')}</span>
              <Link
                to="/login"
                className="font-bold text-clinical-700 hover:text-clinical-800 hover:underline"
              >
                {t('register.signInLink')}
              </Link>
            </div>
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
