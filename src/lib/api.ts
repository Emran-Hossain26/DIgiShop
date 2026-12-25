import { auth } from './firebase.ts';

// In-memory session token for Email/Password login (never stored in localStorage/sessionStorage).
let inMemoryAuthToken: string | null = null;

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export async function resolveBearerToken(): Promise<string | null> {
  if (inMemoryAuthToken) return inMemoryAuthToken;
  try {
    await auth.authStateReady();
    if (auth.currentUser) {
      return await auth.currentUser.getIdToken();
    }
  } catch {
    return null;
  }
  return null;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = await resolveBearerToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const message =
      typeof data.error === 'string'
        ? data.error
        : res.status === 404
          ? 'Authentication service route not found.'
          : `Request failed (${res.status})`;
    const err = new Error(message) as Error & { status?: number; requires2FA?: boolean };
    err.status = res.status;
    if (data.requires2FA === true) err.requires2FA = true;
    throw err;
  }
  return data as T;
}
