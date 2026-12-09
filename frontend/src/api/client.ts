import { getActiveLanguage } from '../i18n';
import type { AuthResponse, ProblemDetailsError } from '../types/api';

function buildAcceptLanguageHeader(): string {
  return getActiveLanguage() === 'ar' ? 'ar-EG,ar;q=0.9' : 'en-US,en;q=0.9';
}

const TOKEN_KEY = 'dcms_access_token';
const REFRESH_KEY = 'dcms_refresh_token';
const USER_KEY = 'dcms_user';

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string[]>;

  constructor(message: string, status: number, errors?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export function getStoredAuth(): { accessToken: string | null; refreshToken: string | null } {
  return {
    accessToken: localStorage.getItem(TOKEN_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY)
  };
}

export function setStoredAuth(auth: AuthResponse) {
  localStorage.setItem(TOKEN_KEY, auth.accessToken);
  localStorage.setItem(REFRESH_KEY, auth.refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(auth.user));
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

let refreshPromise: Promise<string | null> | null = null;

async function tryRefreshToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  const { refreshToken } = getStoredAuth();
  if (!refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const res = await fetch('/api/auth/refresh-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': buildAcceptLanguageHeader()
        },
        body: JSON.stringify({ refreshToken })
      });
      if (!res.ok) {
        clearStoredAuth();
        return null;
      }
      const data = (await res.json()) as AuthResponse;
      setStoredAuth(data);
      return data.accessToken;
    } catch {
      clearStoredAuth();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function fetchWithAuthRetry(path: string, init: RequestInit = {}): Promise<Response> {
  const { accessToken } = getStoredAuth();
  const headers = new Headers(init.headers);

  if (!(init.body instanceof FormData) && !headers.has('Content-Type') && init.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Accept-Language')) {
    headers.set('Accept-Language', buildAcceptLanguageHeader());
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  let res = await fetch(path, { ...init, headers });

  if (res.status === 401 && !path.includes('/api/auth/login') && !path.includes('/api/auth/refresh-token')) {
    const newToken = await tryRefreshToken();
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      res = await fetch(path, { ...init, headers });
    }
  }

  return res;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetchWithAuthRetry(path, init);

  if (res.status === 204) {
    return undefined as T;
  }

  if (!res.ok) {
    let errBody: ProblemDetailsError | null = null;
    try {
      errBody = (await res.json()) as ProblemDetailsError;
    } catch {
      // non-json error
    }
    const validationSummary = errBody?.errors
      ? Object.values(errBody.errors).flat().join(' ')
      : '';
    const msg = validationSummary || errBody?.detail || errBody?.title || `HTTP Error ${res.status}`;
    throw new ApiError(msg, res.status, errBody?.errors);
  }

  return (await res.json()) as T;
}

export async function apiDownloadBlob(path: string): Promise<Blob> {
  const res = await fetchWithAuthRetry(path);
  if (!res.ok) {
    throw new ApiError(`Download failed (${res.status})`, res.status);
  }
  return await res.blob();
}
