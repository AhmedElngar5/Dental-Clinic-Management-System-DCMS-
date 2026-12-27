import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  AUTH_EXPIRED_EVENT,
  apiFetch,
  clearStoredAuth,
  getStoredAuth,
  setStoredAuth
} from '../api/client';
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

function readStoredUser(): UserSummary | null {
  const raw = localStorage.getItem('dcms_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserSummary;
  } catch {
    clearStoredAuth();
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(() => readStoredUser());
  const [loading, setLoading] = useState(true);
  const authEpochRef = useRef(0);

  useEffect(() => {
    const { accessToken } = getStoredAuth();
    if (!accessToken) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const myEpoch = authEpochRef.current;

    apiFetch<UserSummary>('/api/auth/me', { signal: controller.signal })
      .then((me) => {
        if (controller.signal.aborted || myEpoch !== authEpochRef.current) return;
        setUser(me);
        localStorage.setItem('dcms_user', JSON.stringify(me));
      })
      .catch((err) => {
        if (controller.signal.aborted || myEpoch !== authEpochRef.current) return;
        // Clear stored session strictly on definitive auth failure; preserve on transient offline/5xx.
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clearStoredAuth();
          setUser(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && myEpoch === authEpochRef.current) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, []);

  // Listen for definitive token refresh expiration triggered by api/client.ts
  useEffect(() => {
    const onExpired = () => {
      authEpochRef.current += 1;
      setUser(null);
      setLoading(false);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  // Keep auth state synchronized across browser tabs on logout/login/localStorage.clear()
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null) {
        authEpochRef.current += 1;
        setUser(null);
        return;
      }
      if (e.key === 'dcms_access_token') {
        authEpochRef.current += 1;
        if (!e.newValue) {
          setUser(null);
        } else {
          setUser(readStoredUser());
        }
      } else if (e.key === 'dcms_user') {
        authEpochRef.current += 1;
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

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    authEpochRef.current += 1;
    setStoredAuth(res);
    setUser(res.user);
    setLoading(false);
  }, []);

  const registerPatient = useCallback(async (payload: RegisterPatientPayload) => {
    const res = await apiFetch<AuthResponse>('/api/auth/register-patient', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    authEpochRef.current += 1;
    setStoredAuth(res);
    setUser(res.user);
    setLoading(false);
  }, []);

  const logout = useCallback(async () => {
    const { refreshToken } = getStoredAuth();
    authEpochRef.current += 1;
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
      setLoading(false);
    }
  }, []);

  const hasRole = useCallback(
    (...roles: RoleName[]) => Boolean(user?.roles.some((r) => roles.includes(r))),
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, login, registerPatient, logout, hasRole }),
    [user, loading, login, registerPatient, logout, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
