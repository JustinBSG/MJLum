/** One JSON document per room: the open game, past games, rules, and the latest dice roll. */

export type RoomDocument = {
  open: unknown | null;
  archived: unknown[];
  rules: { saved: unknown[]; active: unknown | null };
  dice: unknown | null;
};

export type GmAccount = {
  userId: string;
  email: string;
  name: string;
};

export type RoomMember = {
  userId: string;
  email: string;
  name: string;
  role: 'gm' | 'player';
  joinedAt: string;
  leftAt: string | null;
};

export type RoomRow = {
  id: string;
  name: string;
  code: string | null;
  shareToken: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  document: RoomDocument;
  gms: GmAccount[];
  members: RoomMember[];
};

export function emptyDocument(): RoomDocument {
  return { open: null, archived: [], rules: { saved: [], active: null }, dice: null };
}

/** Calendar year in UTC. 29 February lands on 28 February in a non-leap year. */
export function addOneYear(from: Date): Date {
  const next = new Date(from.getTime());
  const month = next.getUTCMonth();
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  if (next.getUTCMonth() !== month) next.setUTCDate(0);
  return next;
}

export function isRoomDocument(value: unknown): value is RoomDocument {
  if (!isRecord(value)) return false;
  if (!('open' in value) || !Array.isArray(value.archived)) return false;
  if (!isRecord(value.rules) || !Array.isArray(value.rules.saved) || !('active' in value.rules)) return false;
  return 'dice' in value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
