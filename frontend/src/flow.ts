/** The first screen is login. Google or an email code. The earlier create-or-join path is not the decision. */

export type Screen = 'login' | 'app';

export type EntryAction = 'signed-in';

export function openingScreen(signedIn: boolean): Screen {
  return signedIn ? 'app' : 'login';
}

export function nextScreen(screen: Screen, action: EntryAction): Screen {
  if (screen === 'login' && action === 'signed-in') return 'app';
  throw new Error(`No path from ${screen} via ${action}.`);
}
