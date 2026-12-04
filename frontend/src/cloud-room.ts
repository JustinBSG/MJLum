import type { RoomClient } from './api.ts';
import type { Role } from './contract.ts';
import { parseRuleSetup, serializeRuleSetup } from './rules/document.ts';
import type { RuleRepository } from './rules/repository-types.ts';
import type { RuleSetup } from './rules/types.ts';
import { parseSession, serializeSession } from './session/document.ts';
import type { SessionRepository } from './session/repository-types.ts';
import type { Session } from './session/types.ts';

export type CloudDocument = {
  open: unknown | null;
  archived: unknown[];
  rules: { saved: unknown[]; active: unknown | null };
  dice: unknown | null;
};

export class SaveConflict extends Error {
  readonly document: CloudDocument;
  readonly refused: CloudDocument | null;

  constructor(document: CloudDocument, refused: CloudDocument | null = null) {
    super('The room changed since this save was read.');
    this.name = 'SaveConflict';
    this.document = document;
    this.refused = refused;
  }
}

export type CloudRepositories = {
  sessions: SessionRepository;
  rules: RuleRepository;
  recordDice(roll: unknown): Promise<void>;
  latestDice(): unknown;
  adoptLive(updatedAt: string, document: unknown): boolean;
  roomVersion(): string;
};

export function createCloudRepositories(options: {
  client: RoomClient;
  roomId?: string;
  roomCode: string;
  role: Role;
  initial: { updatedAt: string; document: CloudDocument };
  onConflictUpdate?: () => void;
}): CloudRepositories {
  let updatedAt = options.initial.updatedAt;
  let document = options.initial.document;

  async function commit(next: CloudDocument): Promise<void> {
    if (options.role !== 'gm') throw new Error('A player cannot write.');
    const result = await options.client.saveGame({
      roomId: options.roomId,
      roomCode: options.roomCode,
      updatedAt,
      document: JSON.stringify(next),
    });
    const body = isRecord(result.body) ? result.body : {};
    if ((result.status !== 200 && result.status !== 409)
      || typeof body.updatedAt !== 'string' || !Number.isFinite(Date.parse(body.updatedAt))
      || !isCloudDocument(body.document)) {
      throw new Error('The room did not save.');
    }
    const advanced = adoptLive(body.updatedAt, body.document);
    if (result.status === 409) {
      if (advanced) options.onConflictUpdate?.();
      throw new SaveConflict(document);
    }
  }

  const sessions: SessionRepository = {
    async transition(open, archived, activeRules, savedRules) {
      await commit({ ...document, open: open ? JSON.parse(serializeSession(open)) : null,
        archived: archived.map((s) => JSON.parse(serializeSession(s))),
        rules: { active: activeRules ? JSON.parse(serializeRuleSetup(activeRules)) : document.rules.active,
          saved: savedRules ? savedRules.map((r) => JSON.parse(serializeRuleSetup(r))) : document.rules.saved },
      });
    },
    async getOpen() {
      return document.open === null ? null : parseSession(JSON.stringify(document.open));
    },
    async saveOpen(session: Session) {
      await commit({ ...document, open: JSON.parse(serializeSession(session)) });
    },
    async clearOpen() {
      await commit({ ...document, open: null });
    },
    async archiveOpen() {
      if (document.open === null) return;
      const open = parseSession(JSON.stringify(document.open));
      const archived = document.archived.map((item) => parseSession(JSON.stringify(item)));
      const index = archived.findIndex((item) => item.id === open.id);
      if (index === -1) archived.push(open);
      else archived[index] = open;
      await commit({ ...document, open: null, archived });
    },
    async listArchived() {
      return document.archived.map((item) => parseSession(JSON.stringify(item)));
    },
    async saveArchived(session: Session) {
      const stored = parseSession(serializeSession(session));
      const archived = document.archived.map((item) => parseSession(JSON.stringify(item)));
      const index = archived.findIndex((item) => item.id === stored.id);
      if (index === -1) archived.push(stored);
      else archived[index] = stored;
      await commit({ ...document, archived });
    },
    async deleteArchived(id: string) {
      const archived = document.archived
        .map((item) => parseSession(JSON.stringify(item)))
        .filter((item) => item.id !== id);
      await commit({ ...document, archived });
    },
  };

  const rules: RuleRepository = {
    async listSaved() {
      return document.rules.saved.map((item) => parseRuleSetup(JSON.stringify(item)));
    },
    async save(setup: RuleSetup) {
      const stored = parseRuleSetup(serializeRuleSetup(setup));
      const saved = document.rules.saved.map((item) => parseRuleSetup(JSON.stringify(item)));
      const index = saved.findIndex((item) => item.id === stored.id);
      if (index === -1) saved.push(stored);
      else saved[index] = stored;
      await commit({ ...document, rules: { ...document.rules, saved } });
    },
    async deleteSaved(id: string) {
      const saved = document.rules.saved.map((item) => parseRuleSetup(JSON.stringify(item))).filter((item) => item.id !== id);
      await commit({ ...document, rules: { ...document.rules, saved } });
    },
    async getActive() {
      return document.rules.active === null ? null : parseRuleSetup(JSON.stringify(document.rules.active));
    },
    async setActive(setup: RuleSetup) {
      await commit({ ...document, rules: { ...document.rules, active: parseRuleSetup(serializeRuleSetup(setup)) } });
    },
  };

  async function recordDice(roll: unknown): Promise<void> {
    if (options.role !== 'gm') return;
    await commit({ ...document, dice: roll });
  }

  function adoptLive(nextUpdatedAt: string, next: unknown): boolean {
    const nextVersion = Date.parse(nextUpdatedAt);
    if (!isCloudDocument(next) || !Number.isFinite(nextVersion) || nextVersion <= Date.parse(updatedAt)) return false;
    updatedAt = nextUpdatedAt;
    document = next;
    return true;
  }

  return {
    sessions, rules, recordDice, adoptLive,
    latestDice: () => document.dice,
    roomVersion: () => updatedAt,
  };
}

function isCloudDocument(value: unknown): value is CloudDocument {
  if (!isRecord(value) || !Array.isArray(value.archived) || !isRecord(value.rules)) return false;
  return Array.isArray(value.rules.saved) && 'open' in value && 'active' in value.rules && 'dice' in value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
