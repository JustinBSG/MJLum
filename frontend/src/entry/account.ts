import { accountNameError, defaultLogo } from './profile.ts';
import { forgetRoom } from './current-room.ts';

export type SignedInAccount = {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  name: string;
  logo: string;
};

type IncomingAccount = {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  name?: string;
  logo?: string;
};

const STORAGE_KEY = 'mjlum.account';

let current: SignedInAccount | null = restoreAccount();
const listeners = new Set<() => void>();

export function currentAccount(): SignedInAccount | null {
  return current;
}

/** A later sign-in for the same account keeps the name. A different account starts unnamed. */
export function signIn(account: IncomingAccount): void {
  const same = current?.userId === account.userId;
  const name = (account.name ?? (same ? current?.name : '') ?? '').trim();
  const logo = account.logo ?? (same && current?.logo ? current.logo : name === '' ? '' : defaultLogo(name));
  current = {
    userId: account.userId,
    email: account.email,
    accessToken: account.accessToken,
    refreshToken: account.refreshToken,
    expiresAt: account.expiresAt,
    name,
    logo,
  };
  persistAccount();
  publish();
}

export function saveAccountName(name: string): 'empty' | 'too-long' | null {
  if (!current) return 'empty';
  const error = accountNameError(name);
  if (error) return error;
  const trimmed = name.trim();
  current = { ...current, name: trimmed, logo: defaultLogo(trimmed) };
  persistAccount();
  publish();
  return null;
}

export function signOut(): void {
  forgetRoom();
  current = null;
  bucket()?.removeItem(STORAGE_KEY);
  publish();
}

export function resetAccount(): void {
  current = null;
  listeners.clear();
  bucket()?.removeItem(STORAGE_KEY);
}

export function subscribeAccount(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(): void {
  listeners.forEach((listener) => listener());
}

function persistAccount(): void {
  if (!current) return;
  bucket()?.setItem(STORAGE_KEY, JSON.stringify(current));
}

function restoreAccount(): SignedInAccount | null {
  const raw = bucket()?.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SignedInAccount;
    if (typeof parsed.userId !== 'string' || typeof parsed.email !== 'string' || typeof parsed.accessToken !== 'string') return null;
    return { ...parsed, name: typeof parsed.name === 'string' ? parsed.name : '', logo: typeof parsed.logo === 'string' ? parsed.logo : '' };
  } catch {
    return null;
  }
}

function bucket(): { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void } | null {
  const storage = (globalThis as { localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void } }).localStorage;
  return storage ?? null;
}
