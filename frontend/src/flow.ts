/** First-time path. The name screen is still unwritten, so this flow does not add one. */

export type Screen = 'start' | 'login' | 'room-code' | 'role' | 'app';

export type FirstTimeAction =
  | 'create-room'
  | 'join-room'
  | 'open-link'
  | 'submit-code'
  | 'gm'
  | 'player'
  | 'signed-in';

const next: Record<Screen, Partial<Record<FirstTimeAction, Screen>>> = {
  start: { 'create-room': 'login', 'join-room': 'room-code', 'open-link': 'role' },
  login: { 'signed-in': 'app' },
  'room-code': { 'submit-code': 'role' },
  role: { gm: 'login', player: 'app' },
  app: {},
};

export function nextScreen(screen: Screen, action: FirstTimeAction): Screen {
  const target = next[screen][action];
  if (target === undefined) {
    throw new Error(`No path from ${screen} via ${action}.`);
  }
  return target;
}
