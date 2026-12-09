import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import {
  Calendar,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  ShieldCheck,
  Stethoscope,
  Users,
  X
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { RoleName } from '../types/api';
import {
  Alert,
  Badge,
  Button,
  FormField,
  IconButton,
  Input,
  Modal,
  SidebarBrand,
  SidebarNavItem
} from './ui';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  roles?: RoleName[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { to: '/appointments', label: 'Appointments', icon: <Calendar className="w-4 h-4" /> },
  { to: '/patients', label: 'Patients', icon: <Users className="w-4 h-4" /> },
  { to: '/doctors', label: 'Doctors & Schedules', icon: <Stethoscope className="w-4 h-4" /> },
  {
    to: '/billing',
    label: 'Billing & Payments',
    icon: <CreditCard className="w-4 h-4" />,
    roles: ['Admin', 'Accountant', 'Receptionist']
  },
  {
    to: '/admin',
    label: 'Clinic Admin',
    icon: <ShieldCheck className="w-4 h-4" />,
    roles: ['Admin']
  }
];

export function Layout() {
  const { user, logout, hasRole } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showPwModal, setShowPwModal] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pwSubmitting, setPwSubmitting] = useState(false);

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.roles || hasRole(...item.roles)
  );

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwSubmitting) return;
    setPwMsg(null);
    setPwSubmitting(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm)
      });
      setPwMsg({ type: 'ok', text: 'Password updated successfully.' });
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setPwMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to change password.'
      });
    } finally {
      setPwSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-porcelain-50 text-ink-900">
      {/* Mobile Header Bar */}
      <header className="no-print lg:hidden sticky top-0 z-30 h-14 bg-cypress-900 text-porcelain-50 px-4 flex items-center justify-between border-b border-cypress-800">
        <SidebarBrand
          compact
          title="MediCare DCMS"
          subtitle={user?.fullName ?? 'Dental Clinic Suite'}
          className="max-w-[230px]"
        />
        <IconButton
          label="Toggle navigation menu"
          variant="dark"
          onClick={() => setMobileMenuOpen((v) => !v)}
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </IconButton>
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
        className={`no-print w-64 bg-cypress-900 text-porcelain-50 flex flex-col shrink-0 border-e border-cypress-800 max-lg:fixed max-lg:inset-y-0 max-lg:start-0 max-lg:z-40 max-lg:transform max-lg:transition-transform max-lg:duration-200 lg:static ${
          mobileMenuOpen ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full max-lg:rtl:translate-x-full'
        }`}
      >
        <div className="px-4 py-4 border-b border-cypress-800 flex items-center justify-between gap-2">
          <SidebarBrand title="MediCare DCMS" subtitle="Dental Clinic Suite" />
          <IconButton
            label="Close navigation menu"
            variant="dark"
            size="sm"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden"
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <nav aria-label="Clinic navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => (
            <SidebarNavItem
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              label={item.label}
              icon={item.icon}
              onClick={() => setMobileMenuOpen(false)}
            />
          ))}
          {import.meta.env.DEV && hasRole('Admin') && (
            <div className="pt-3 mt-3 border-t border-cypress-800/80">
              <SidebarNavItem
                to="/design-system"
                label="Design System"
                icon={<Palette className="w-4 h-4" />}
                badge="DEV"
                onClick={() => setMobileMenuOpen(false)}
              />
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-cypress-800 bg-cypress-950/40 space-y-2.5">
          <div className="text-xs">
            <div className="font-semibold text-white truncate">{user?.fullName}</div>
            <div className="text-porcelain-300/75 truncate">{user?.email}</div>
            <div className="flex flex-wrap gap-1 mt-2">
              {user?.roles.map((r) => (
                <Badge key={r} variant="rail" size="xs">
                  {r}
                </Badge>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPwMsg(null);
              setShowPwModal(true);
            }}
            className="w-full min-h-9 flex items-center justify-center gap-2 px-3 py-1.5 rounded-[10px] text-xs font-semibold bg-cypress-800 hover:bg-cypress-700 text-porcelain-100 border border-cypress-700/70 transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Change Password
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full min-h-9 flex items-center justify-center gap-2 px-3 py-1.5 rounded-[10px] text-xs font-semibold bg-cypress-800 hover:bg-alert-600 text-porcelain-100 border border-cypress-700/70 hover:border-alert-600 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto">
        <div className="max-w-[var(--dcms-content-max)] mx-auto">
          <Outlet />
        </div>
      </main>

      <Modal
        open={showPwModal}
        onClose={() => setShowPwModal(false)}
        title="Change Account Password"
        description="Use at least 8 characters with uppercase, lowercase, digit, and symbol."
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowPwModal(false)}
              disabled={pwSubmitting}
            >
              Close
            </Button>
            <Button
              type="submit"
              form="dcms-change-password-form"
              variant="primary"
              size="sm"
              loading={pwSubmitting}
            >
              Update Password
            </Button>
          </>
        }
      >
        <form id="dcms-change-password-form" onSubmit={handleChangePassword} className="space-y-3.5">
          {pwMsg && (
            <Alert variant={pwMsg.type === 'ok' ? 'success' : 'danger'}>
              {pwMsg.text}
            </Alert>
          )}
          <FormField label="Current Password" htmlFor="dcms-current-pw" required>
            <Input
              id="dcms-current-pw"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter current password"
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            />
          </FormField>
          <FormField label="New Password" htmlFor="dcms-new-pw" required>
            <Input
              id="dcms-new-pw"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="8+ chars, upper/lower/digit/symbol"
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
