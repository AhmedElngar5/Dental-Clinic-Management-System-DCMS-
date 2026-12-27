import { getActiveLanguage } from '../i18n';
import type { AuthResponse, ProblemDetailsError } from '../types/api';

function buildAcceptLanguageHeader(): string {
  return getActiveLanguage() === 'ar' ? 'ar-EG,ar;q=0.9' : 'en-US,en;q=0.9';
}

const TOKEN_KEY = 'dcms_access_token';
const REFRESH_KEY = 'dcms_refresh_token';
const USER_KEY = 'dcms_user';

export const AUTH_EXPIRED_EVENT = 'dcms:auth-expired';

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

function expireSession() {
  clearStoredAuth();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function performRefreshRequest(staleAccessToken: string | null): Promise<string | null> {
  const latest = getStoredAuth();
  // Another tab already rotated the token while we were waiting on the lock.
  if (latest.accessToken && latest.accessToken !== staleAccessToken) {
    return latest.accessToken;
  }

  if (!latest.refreshToken) {
    if (latest.accessToken) {
      expireSession();
    }
    return null;
  }

  try {
    const res = await fetch('/api/auth/refresh-token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept-Language': buildAcceptLanguageHeader()
      },
      body: JSON.stringify({ refreshToken: latest.refreshToken })
    });

    if (res.status === 401 || res.status === 403) {
      expireSession();
      return null;
    }

    if (!res.ok) {
      // Transient 5xx/429 error — do NOT destroy stored credentials.
      return null;
    }

    const data = (await res.json()) as AuthResponse;
    setStoredAuth(data);
    return data.accessToken;
  } catch {
    // Offline / network error — do NOT destroy stored credentials.
    return null;
  }
}

async function tryRefreshToken(staleAccessToken: string | null): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.locks?.request) {
        return await navigator.locks.request('dcms_refresh', async () =>
          performRefreshRequest(staleAccessToken)
        );
      }
      return await performRefreshRequest(staleAccessToken);
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function shouldSkipRefresh(path: string): boolean {
  return (
    path.includes('/api/auth/login') ||
    path.includes('/api/auth/register-patient') ||
    path.includes('/api/auth/refresh-token') ||
    path.includes('/api/auth/logout')
  );
}

async function parseApiError(res: Response, fallbackPrefix = 'HTTP Error'): Promise<ApiError> {
  let errBody: ProblemDetailsError | null = null;
  try {
    errBody = (await res.json()) as ProblemDetailsError;
  } catch {
    // non-json error response
  }
  const validationSummary = errBody?.errors
    ? Object.values(errBody.errors).flat().join(' ')
    : '';
  const msg =
    validationSummary || errBody?.detail || errBody?.title || `${fallbackPrefix} ${res.status}`;
  return new ApiError(msg, res.status, errBody?.errors);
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

  if (res.status === 401 && !shouldSkipRefresh(path)) {
    const newToken = await tryRefreshToken(accessToken);
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      res = await fetch(path, { ...init, headers });
    }
  }

  return res;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetchWithAuthRetry(path, init);

  if (res.status === 204 || res.status === 205) {
    return undefined as T;
  }

  if (!res.ok) {
    throw await parseApiError(res);
  }

  const contentLength = res.headers.get('content-length');
  if (contentLength === '0') {
    return undefined as T;
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    const text = await res.text();
    if (!text.trim()) return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return undefined as T;
    }
  }

  const text = await res.text();
  if (!text.trim()) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

export async function apiDownloadBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  const res = await fetchWithAuthRetry(path, init);
  if (!res.ok) {
    throw await parseApiError(res, 'Download failed');
  }
  return await res.blob();
}
