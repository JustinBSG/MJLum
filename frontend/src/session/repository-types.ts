import type { Session } from './types.ts';
import type { RuleSetup } from '../rules/types.ts';

export type SessionRepository = {
  transition(open: Session | null, archived: Session[], activeRules?: RuleSetup, savedRules?: RuleSetup[]): Promise<void>;
  getOpen(): Promise<Session | null>;
  saveOpen(session: Session): Promise<void>;
  clearOpen(): Promise<void>;
  archiveOpen(): Promise<void>;
  listArchived(): Promise<Session[]>;
  saveArchived(session: Session): Promise<void>;
  deleteArchived(id: string): Promise<void>;
};
