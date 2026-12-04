/** Login comes first. The name is asked only when this account does not have one yet. */

export type Screen = 'login' | 'profile' | 'app';

export type EntryAction = 'signed-in' | 'named';

export function openingScreen(account: { name: string } | null): Screen {
  if (!account) return 'login';
  if (account.name.trim() === '') return 'profile';
  return 'app';
}

export function nextScreen(screen: Screen, action: EntryAction): Screen {
  if (screen === 'login' && action === 'signed-in') return 'profile';
  if (screen === 'profile' && action === 'named') return 'app';
  throw new Error(`No path from ${screen} via ${action}.`);
}
