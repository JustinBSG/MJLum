import type { PublicConfig } from './config.ts';

export type GmSession = {
  userId: string;
  email: string;
  accessToken: string;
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

function readSession(body: unknown): GmSession | null {
  if (!isRecord(body) || typeof body.access_token !== 'string' || !isRecord(body.user)) return null;
  if (typeof body.user.id !== 'string' || typeof body.user.email !== 'string') return null;
  return { userId: body.user.id, email: body.user.email, accessToken: body.access_token };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const defaultFetch: FetchLike = async (url, init) => {
  const response = await fetch(url, init);
  return { status: response.status, json: () => response.json() as Promise<unknown> };
};
