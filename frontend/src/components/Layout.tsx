import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  Calendar,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Stethoscope,
  Users
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { RoleName } from '../types/api';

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
  const [showPwModal, setShowPwModal] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.roles || hasRole(...item.roles)
  );

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm)
      });
      setPwMsg({ type: 'ok', text: 'Password updated successfully.' });
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setPwMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to change password.' });
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="no-print w-64 bg-slate-900 text-slate-100 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-teal-500 flex items-center justify-center text-white font-bold">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-sm tracking-wide">DCMS Clinic</div>
            <div className="text-xs text-slate-400">Dental Management</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2.5">
          <div className="text-xs">
            <div className="font-semibold text-white truncate">{user?.fullName}</div>
            <div className="text-slate-400 truncate">{user?.email}</div>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {user?.roles.map((r) => (
                <span
                  key={r}
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-900/80 text-teal-200 border border-teal-700"
                >
                  {r}
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPwMsg(null);
              setShowPwModal(true);
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Change Password
          </button>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-rose-600 text-slate-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-6 lg:p-8 overflow-y-auto">
        <Outlet />
      </main>

      {showPwModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={handleChangePassword} className="bg-white rounded-xl border border-slate-200 p-6 w-full max-w-sm space-y-3 shadow-xl">
            <h2 className="text-base font-bold text-slate-900">Change Account Password</h2>
            {pwMsg && (
              <div className={`p-2.5 rounded-lg text-xs ${pwMsg.type === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
                {pwMsg.text}
              </div>
            )}
            <input
              type="password"
              required
              placeholder="Current Password"
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="New Password (8+ chars, upper/lower/digit/symbol)"
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowPwModal(false)} className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold cursor-pointer">
                Close
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer">
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
