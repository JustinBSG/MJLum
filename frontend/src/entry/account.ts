export type SignedInAccount = {
  userId: string;
  email: string;
  accessToken: string;
};

let current: SignedInAccount | null = null;
const listeners = new Set<() => void>();

export function currentAccount(): SignedInAccount | null {
  return current;
}

export function signIn(account: SignedInAccount): void {
  current = account;
  listeners.forEach((listener) => listener());
}

export function signOut(): void {
  current = null;
  listeners.forEach((listener) => listener());
}

export function subscribeAccount(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
