import { accountNameError, defaultLogo } from './profile.ts';

export type SignedInAccount = {
  userId: string;
  email: string;
  accessToken: string;
  name: string;
  logo: string;
};

type IncomingAccount = {
  userId: string;
  email: string;
  accessToken: string;
  name?: string;
  logo?: string;
};

let current: SignedInAccount | null = null;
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
    name,
    logo,
  };
  publish();
}

export function saveAccountName(name: string): 'empty' | 'too-long' | null {
  if (!current) return 'empty';
  const error = accountNameError(name);
  if (error) return error;
  const trimmed = name.trim();
  current = { ...current, name: trimmed, logo: defaultLogo(trimmed) };
  publish();
  return null;
}

export function signOut(): void {
  current = null;
  publish();
}

export function resetAccount(): void {
  current = null;
  listeners.clear();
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
