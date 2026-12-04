import type { PublicConfig } from './config.ts';
import { accountNameError, defaultLogo, graphemes } from './entry/profile.ts';

export type GmSession = {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  name?: string;
  logo?: string;
};

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{ status: number; json: () => Promise<unknown> }>;

/** Google sign-in is a separate method from the email verification code. */
export function googleSignInUrl(config: PublicConfig, redirectTo: string): string {
  const url = new URL(`${config.url}/auth/v1/authorize`);
  url.searchParams.set('provider', 'google');
  url.searchParams.set('redirect_to', redirectTo);
  return url.toString();
}

export async function requestEmailCode(config: PublicConfig, email: string, fetchImpl: FetchLike = defaultFetch): Promise<void> {
  const response = await fetchImpl(`${config.url}/auth/v1/otp`, {
    method: 'POST',
    headers: authHeaders(config),
    body: JSON.stringify({ email, create_user: true }),
  });
  if (response.status >= 400) throw new Error('The email code could not be sent.');
}

export async function verifyEmailCode(
  config: PublicConfig,
  email: string,
  code: string,
  fetchImpl: FetchLike = defaultFetch,
): Promise<GmSession> {
  const response = await fetchImpl(`${config.url}/auth/v1/verify`, {
    method: 'POST',
    headers: authHeaders(config),
    body: JSON.stringify({ email, token: code, type: 'email' }),
  });
  const body: unknown = await response.json();
  const session = readSession(body);
  if (response.status >= 400 || session === null) throw new Error('That email code was not accepted.');
  return session;
}

function authHeaders(config: PublicConfig): Record<string, string> {
  return {
    apikey: config.anonKey,
    authorization: `Bearer ${config.anonKey}`,
    'content-type': 'application/json',
  };
}

export function readSession(body: unknown): GmSession | null {
  if (!isRecord(body) || typeof body.access_token !== 'string' || !isRecord(body.user)) return null;
  if (typeof body.user.id !== 'string' || typeof body.user.email !== 'string') return null;
  const metadata = isRecord(body.user.user_metadata) ? body.user.user_metadata : {};
  return { userId: body.user.id, email: body.user.email, accessToken: body.access_token,
    ...(typeof body.refresh_token === 'string' ? { refreshToken: body.refresh_token } : {}),
    ...(typeof body.expires_at === 'number' ? { expiresAt: body.expires_at } : typeof body.expires_in === 'number' ? { expiresAt: Math.floor(Date.now() / 1000) + body.expires_in } : {}),
    name: typeof metadata.mjlum_name === 'string' ? metadata.mjlum_name : '',
    logo: typeof metadata.mjlum_logo === 'string' ? metadata.mjlum_logo : '',
  };
}

/** Validate the user with Auth; never trust a decoded JWT or browser cache alone. */
export async function validateSession(config: PublicConfig, session: GmSession, fetchImpl: FetchLike = defaultFetch): Promise<GmSession | null> {
  if (session.refreshToken && (!session.expiresAt || session.expiresAt <= Date.now() / 1000 + 60)) {
    const refreshed = await fetchImpl(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST', headers: authHeaders(config), body: JSON.stringify({ refresh_token: session.refreshToken }),
    });
    if (refreshed.status >= 400) return null;
    const result = readSession(await refreshed.json());
    if (!result) return null;
    return result;
  }
  const response = await fetchImpl(`${config.url}/auth/v1/user`, {
    method: 'GET', headers: { ...authHeaders(config), authorization: `Bearer ${session.accessToken}` },
  });
  if (response.status === 401 || response.status === 403) return null;
  if (response.status >= 400) throw new Error('Login service unavailable');
  return readSession({ access_token: session.accessToken, refresh_token: session.refreshToken, expires_at: session.expiresAt, user: await response.json() });
}

export async function oauthSession(config: PublicConfig, hash: string, fetchImpl: FetchLike = defaultFetch): Promise<GmSession | null> {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  if (!accessToken) return null;
  return validateSession(config, {
    userId: '', email: '', accessToken,
    refreshToken: params.get('refresh_token') ?? undefined,
    expiresAt: Number(params.get('expires_at')) || Math.floor(Date.now() / 1000) + Number(params.get('expires_in') ?? 3600),
  }, fetchImpl);
}

export async function saveProfile(config: PublicConfig, session: GmSession, name: string, logo = defaultLogo(name), fetchImpl: FetchLike = defaultFetch): Promise<GmSession> {
  if (accountNameError(name)) throw new Error('The name must contain 1–19 characters.');
  if (graphemes(logo.trim()).length !== 1) throw new Error('The logo must be one character or emoji.');
  const response = await fetchImpl(`${config.url}/auth/v1/user`, {
    method: 'PUT', headers: { ...authHeaders(config), authorization: `Bearer ${session.accessToken}` },
    body: JSON.stringify({ data: { mjlum_name: name.trim(), mjlum_logo: logo } }),
  });
  if (response.status >= 400) throw new Error('The profile did not save.');
  const saved = readSession({ access_token: session.accessToken, refresh_token: session.refreshToken, expires_at: session.expiresAt, user: await response.json() });
  if (!saved) throw new Error('The profile response is unreadable.');
  return saved;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const defaultFetch: FetchLike = async (url, init) => {
  const response = await fetch(url, init);
  return { status: response.status, json: () => response.json() as Promise<unknown> };
};
