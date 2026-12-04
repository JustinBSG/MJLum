import type { RuleRepository } from './rules/repository-types.ts';
import type { SessionRepository } from './session/repository-types.ts';

export type BoundRoom = {
  roomId?: string;
  role?: 'gm' | 'player';
  sessions: SessionRepository;
  rules: RuleRepository;
  recordDice?: (roll: unknown) => Promise<void>;
  latestDice?: () => unknown;
  adoptLive?: (updatedAt: string, document: unknown) => boolean;
  roomVersion?: () => string;
};

let bound: BoundRoom | null = null;
let revision = 0;
const listeners = new Set<() => void>();
export function subscribeBinding(listener: () => void): () => void {
  listeners.add(listener); return () => { listeners.delete(listener); };
}
export function bindingRevision(): number { return revision; }
export function notifyBinding(): void { revision++; listeners.forEach((listener) => listener()); }

/** `v2/features/scorekeeper` calls this after a GM or player is in a room. Unbound screens keep the in-memory stand-in. */
export function bindCloudRoom(room: BoundRoom | null): void {
  bound = room;
  notifyBinding();
}

export function boundRoom(): BoundRoom | null {
  return bound;
}
