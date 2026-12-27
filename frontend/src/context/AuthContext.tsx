import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, clearStoredAuth, getStoredAuth, setStoredAuth } from '../api/client';
import type { AuthResponse, RoleName, UserSummary } from '../types/api';

export interface RegisterPatientPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  dateOfBirth?: string | null;
  gender?: number | null;
}

interface AuthContextValue {
  user: UserSummary | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  registerPatient: (payload: RegisterPatientPayload) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (...roles: RoleName[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(() => {
    const raw = localStorage.getItem('dcms_user');
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserSummary;
    } catch {
      clearStoredAuth();
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { accessToken } = getStoredAuth();
    if (!accessToken) {
      setLoading(false);
      return;
    }
    apiFetch<UserSummary>('/api/auth/me')
      .then((me) => {
        setUser(me);
        localStorage.setItem('dcms_user', JSON.stringify(me));
      })
      .catch(() => {
        clearStoredAuth();
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  // Keep auth state synchronized across browser tabs on logout/login
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'dcms_access_token' && !e.newValue) {
        setUser(null);
      } else if (e.key === 'dcms_user') {
        if (!e.newValue) {
          setUser(null);
        } else {
          try {
            setUser(JSON.parse(e.newValue) as UserSummary);
          } catch {
            setUser(null);
          }
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    setStoredAuth(res);
    setUser(res.user);
  };

  const registerPatient = async (payload: RegisterPatientPayload) => {
    const res = await apiFetch<AuthResponse>('/api/auth/register-patient', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    setStoredAuth(res);
    setUser(res.user);
  };

  const logout = async () => {
    const { refreshToken } = getStoredAuth();
    try {
      if (refreshToken) {
        await apiFetch<void>('/api/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken })
        });
      }
    } catch {
      // ignore logout network errors
    } finally {
      clearStoredAuth();
      setUser(null);
    }
  };

  const hasRole = (...roles: RoleName[]) =>
    Boolean(user?.roles.some((r) => roles.includes(r)));

  return (
    <AuthContext.Provider value={{ user, loading, login, registerPatient, logout, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
