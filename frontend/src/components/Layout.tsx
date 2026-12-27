import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import {
  Calendar,
  CreditCard,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  ShieldCheck,
  Stethoscope,
  User,
  Users,
  X
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage, type TranslationKey } from '../i18n';
import type { RoleName } from '../types/api';
import { STRONG_PASSWORD_REGEX } from '../utils/clinical';
const SmartDentalAssistant = lazy(() =>
  import('./SmartDentalAssistant').then((m) => ({ default: m.SmartDentalAssistant }))
);
import {
  Alert,
  Badge,
  Button,
  FormField,
  IconButton,
  LanguageSwitcher,
  Modal,
  PasswordInput,
  SidebarBrand,
  SidebarNavItem
} from './ui';

interface NavItem {
  to: string;
  labelKey: TranslationKey;
  icon: React.ReactNode;
  roles?: RoleName[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'nav.dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { to: '/appointments', labelKey: 'nav.appointments', icon: <Calendar className="w-4 h-4" /> },
  { to: '/patients', labelKey: 'nav.patients', icon: <Users className="w-4 h-4" /> },
  { to: '/doctors', labelKey: 'nav.doctors', icon: <Stethoscope className="w-4 h-4" /> },
  {
    to: '/billing',
    labelKey: 'nav.billing',
    icon: <CreditCard className="w-4 h-4" />,
    roles: ['Admin', 'Accountant', 'Receptionist']
  },
  {
    to: '/admin',
    labelKey: 'nav.admin',
    icon: <ShieldCheck className="w-4 h-4" />,
    roles: ['Admin']
  }
];

const PATIENT_NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'nav.patientDashboard', icon: <Calendar className="w-4 h-4" /> },
  { to: '/find-dentist', labelKey: 'nav.findDentist', icon: <Stethoscope className="w-4 h-4" /> },
  { to: '/my-records', labelKey: 'nav.myDentalRecords', icon: <FileText className="w-4 h-4" /> },
  { to: '/my-profile', labelKey: 'nav.myProfile', icon: <User className="w-4 h-4" /> }
];

const ROLE_LABEL_KEYS: Record<RoleName, TranslationKey> = {
  Admin: 'roles.Admin',
  Receptionist: 'roles.Receptionist',
  Doctor: 'roles.Doctor',
  Accountant: 'roles.Accountant',
  Patient: 'roles.Patient'
};

export function Layout() {
  const { user, logout, hasRole } = useAuth();
  const { t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  const [showPwModal, setShowPwModal] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwFieldErrors, setPwFieldErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
  }>({});
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pwSubmitting, setPwSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const isPatientOnly =
    hasRole('Patient') && !hasRole('Admin', 'Receptionist', 'Doctor', 'Accountant');

  const visibleNav = isPatientOnly
    ? PATIENT_NAV_ITEMS
    : NAV_ITEMS.filter((item) => !item.roles || hasRole(...item.roles));

  const openPasswordModal = () => {
    setPwForm({ currentPassword: '', newPassword: '' });
    setPwMsg(null);
    setPwFieldErrors({});
    setShowPwModal(true);
  };

  const closePasswordModal = () => {
    if (pwSubmitting) return;
    setShowPwModal(false);
    setPwForm({ currentPassword: '', newPassword: '' });
    setPwFieldErrors({});
    setPwMsg(null);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwSubmitting) return;
    setPwMsg(null);

    const nextErrors: { currentPassword?: string; newPassword?: string } = {};
    if (!pwForm.currentPassword.trim()) {
      nextErrors.currentPassword = t('account.validationCurrentRequired');
    }
    if (pwForm.newPassword.length < 8) {
      nextErrors.newPassword = t('account.validationNewTooShort');
    } else if (!STRONG_PASSWORD_REGEX.test(pwForm.newPassword)) {
      nextErrors.newPassword = t('account.validationNewComplexity');
    }
    if (Object.keys(nextErrors).length > 0) {
      setPwFieldErrors(nextErrors);
      return;
    }

    setPwFieldErrors({});
    setPwSubmitting(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm)
      });
      setPwMsg({ type: 'ok', text: t('account.passwordUpdated') });
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setPwMsg({
        type: 'err',
        text: err instanceof Error ? err.message : t('account.passwordChangeFailed')
      });
    } finally {
      setPwSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row bg-porcelain-50 text-ink-900">
      {/* Mobile Header Bar */}
      <header className="no-print lg:hidden sticky top-0 z-30 h-14 bg-cypress-900 text-porcelain-50 px-3 sm:px-4 flex items-center justify-between gap-2 border-b border-cypress-800">
        <SidebarBrand
          compact
          title={t('app.name')}
          subtitle={user?.fullName ?? t('app.subtitle')}
          className="min-w-0 flex-1"
        />
        <div className="flex items-center gap-1.5 shrink-0">
          <LanguageSwitcher variant="compact" />
          <IconButton
            label={t('nav.toggleMenu')}
            variant="dark"
            aria-expanded={mobileMenuOpen}
            aria-controls="clinic-sidebar-nav"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </IconButton>
        </div>
      </header>

      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-30 bg-cypress-950/60 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Deep Cypress Navigation Rail */}
      <aside
        id="clinic-sidebar-nav"
        aria-hidden={!isDesktop && !mobileMenuOpen ? true : undefined}
        inert={!isDesktop && !mobileMenuOpen ? true : undefined}
        className={`no-print w-[min(18rem,84vw)] lg:w-64 bg-cypress-900 text-porcelain-50 flex flex-col shrink-0 border-e border-cypress-800 max-lg:fixed max-lg:inset-y-0 max-lg:start-0 max-lg:z-40 max-lg:transform max-lg:transition-all max-lg:duration-200 lg:sticky lg:top-0 lg:h-screen ${
          mobileMenuOpen
            ? 'max-lg:translate-x-0 max-lg:visible'
            : 'max-lg:-translate-x-full max-lg:rtl:translate-x-full max-lg:invisible'
        }`}
      >
        <div className="px-4 py-4 border-b border-cypress-800 flex items-center justify-between gap-2">
          <SidebarBrand title={t('app.name')} subtitle={t('app.subtitle')} />
          <IconButton
            label={t('nav.closeMenu')}
            variant="dark"
            size="sm"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden"
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <nav aria-label={t('nav.ariaLabel')} className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => (
            <SidebarNavItem
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              label={t(item.labelKey)}
              icon={item.icon}
              onClick={() => setMobileMenuOpen(false)}
            />
          ))}
          {import.meta.env.DEV && hasRole('Admin') && (
            <div className="pt-3 mt-3 border-t border-cypress-800/80">
              <SidebarNavItem
                to="/design-system"
                label={t('nav.designSystem')}
                icon={<Palette className="w-4 h-4" />}
                badge="DEV"
                onClick={() => setMobileMenuOpen(false)}
              />
            </div>
          )}
        </nav>

        <div className="p-3.5 border-t border-cypress-800 bg-cypress-950/40 space-y-2 shrink-0">
          <div className="text-xs">
            <div className="font-semibold text-white truncate">{user?.fullName}</div>
            <div className="text-porcelain-300/75 truncate">
              <span dir="ltr" className="inline-block">
                {user?.email}
              </span>
            </div>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {user?.roles.map((r) => (
                <Badge key={r} variant="rail" size="xs">
                  {t(ROLE_LABEL_KEYS[r])}
                </Badge>
              ))}
            </div>
          </div>

          <LanguageSwitcher variant="rail" />

          <button
            type="button"
            onClick={openPasswordModal}
            className="w-full min-h-9 flex items-center justify-center gap-2 px-3 py-1.5 rounded-[10px] text-xs font-semibold bg-cypress-800 hover:bg-cypress-700 text-porcelain-100 border border-cypress-700/70 transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            <span>{t('account.changePassword')}</span>
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full min-h-9 flex items-center justify-center gap-2 px-3 py-1.5 rounded-[10px] text-xs font-semibold bg-cypress-800 hover:bg-alert-600 text-porcelain-100 border border-cypress-700/70 hover:border-alert-600 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0 rtl:rotate-180" />
            <span>{t('account.signOut')}</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 px-3.5 pt-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 overflow-y-auto">
        <div className="max-w-[var(--dcms-content-max)] mx-auto">
          <Outlet />
        </div>
      </main>

      <Modal
        open={showPwModal}
        onClose={closePasswordModal}
        disableClose={pwSubmitting}
        title={t('account.changePasswordTitle')}
        description={t('account.changePasswordDesc')}
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={closePasswordModal}
              disabled={pwSubmitting}
            >
              {t('common.close')}
            </Button>
            <Button
              type="submit"
              form="dcms-change-password-form"
              variant="primary"
              size="sm"
              loading={pwSubmitting}
            >
              {t('account.updatePassword')}
            </Button>
          </>
        }
      >
        <form
          id="dcms-change-password-form"
          noValidate
          onSubmit={handleChangePassword}
          className="space-y-3.5"
        >
          {pwMsg && (
            <Alert variant={pwMsg.type === 'ok' ? 'success' : 'danger'}>
              {pwMsg.text}
            </Alert>
          )}
          <FormField
            label={t('account.currentPassword')}
            htmlFor="dcms-current-pw"
            required
            error={pwFieldErrors.currentPassword}
          >
            <PasswordInput
              id="dcms-current-pw"
              autoComplete="current-password"
              placeholder={t('account.currentPasswordPlaceholder')}
              hasError={Boolean(pwFieldErrors.currentPassword)}
              value={pwForm.currentPassword}
              onChange={(e) => {
                setPwForm({ ...pwForm, currentPassword: e.target.value });
                if (pwFieldErrors.currentPassword) {
                  setPwFieldErrors((prev) => ({ ...prev, currentPassword: undefined }));
                }
              }}
            />
          </FormField>
          <FormField
            label={t('account.newPassword')}
            htmlFor="dcms-new-pw"
            required
            hint={t('account.newPasswordHint')}
            error={pwFieldErrors.newPassword}
          >
            <PasswordInput
              id="dcms-new-pw"
              autoComplete="new-password"
              placeholder={t('account.newPasswordPlaceholder')}
              hasError={Boolean(pwFieldErrors.newPassword)}
              value={pwForm.newPassword}
              onChange={(e) => {
                setPwForm({ ...pwForm, newPassword: e.target.value });
                if (pwFieldErrors.newPassword) {
                  setPwFieldErrors((prev) => ({ ...prev, newPassword: undefined }));
                }
              }}
            />
          </FormField>
        </form>
      </Modal>
      <Suspense fallback={null}>
        <SmartDentalAssistant />
      </Suspense>
    </div>
  );
}
