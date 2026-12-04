import type { RuleRepository } from './rules/repository-types.ts';
import type { SessionRepository } from './session/repository-types.ts';

export type BoundRoom = {
  sessions: SessionRepository;
  rules: RuleRepository;
  recordDice?: (roll: unknown) => Promise<void>;
  adoptLive?: (updatedAt: string, document: unknown) => boolean;
};

let bound: BoundRoom | null = null;

/** `v2/features/scorekeeper` calls this after a GM or player is in a room. Unbound screens keep the in-memory stand-in. */
export function bindCloudRoom(room: BoundRoom | null): void {
  bound = room;
}

export function boundRoom(): BoundRoom | null {
  return bound;
}
