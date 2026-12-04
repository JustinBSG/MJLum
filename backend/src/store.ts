import { shareToken } from './share.ts';
import { addOneYear, emptyDocument, isRoomDocument, type GmAccount, type RoomDocument, type RoomMember, type RoomRow } from './room.ts';

export type CodeLookup =
  | { state: 'active'; room: RoomRow }
  | { state: 'disabled'; roomId: string }
  | { state: 'unknown' };

export class RoomStoreError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}

export type RoomStore = {
  create(now: Date, name?: string): Promise<RoomRow>;
  getById(id: string): Promise<RoomRow | null>;
  list(): Promise<RoomRow[]>;
  issueCode(roomId: string, code: string, now: Date, actorId?: string): Promise<RoomRow>;
  closeCode(roomId: string, now: Date, actorId?: string): Promise<RoomRow>;
  lookupCode(code: string): Promise<CodeLookup>;
  setShareToken(roomId: string, token: string): Promise<RoomRow>;
  clearShareToken(roomId: string): Promise<RoomRow>;
  lookupShare(token: string): Promise<CodeLookup>;
  addGm(roomId: string, gm: GmAccount): Promise<void>;
  joinPlayer(roomId: string, gm: GmAccount, now: Date): Promise<'gm' | 'player'>;
  listFor(userId: string, roomId?: string): Promise<{ room: RoomRow; role: 'gm' | 'player' }[]>;
  renameAccount(userId: string, name: string): Promise<void>;
  leaveAll(userId: string, now: Date): Promise<void>;
  leaveRoom(roomId: string, userId: string, now: Date): Promise<'left' | 'deleted' | 'absent'>;
  setMemberRole(roomId: string, userId: string, role: 'gm' | 'player', actorId: string): Promise<'ok' | 'missing' | 'last-gm'>;
  kickMember(roomId: string, userId: string, now: Date, confirm: boolean, actorId: string): Promise<'kicked' | 'confirm' | 'deleted' | 'absent'>;
  listMembers(roomId: string): Promise<RoomMember[]>;
  clearHistory(roomId: string, now: Date, actorId: string): Promise<RoomRow>;
  isGm(roomId: string, userId: string): Promise<boolean>;
  saveDocument(
    roomId: string,
    expectedUpdatedAt: string,
    document: RoomDocument,
    now: Date,
    actorId?: string,
    noticeReason?: 'history',
  ): Promise<{ status: 'saved'; room: RoomRow } | { status: 'conflict'; room: RoomRow }>;
  recordRefused(roomId: string, entry: RefusedSave): Promise<void>;
  deleteRoom(roomId: string, actorId?: string, reason?: 'manual' | 'expired'): Promise<void>;
  listExpired(now: Date): Promise<RoomRow[]>;
};

export type RefusedSave = {
  updatedAtSent: string;
  document: RoomDocument;
  recordedAt: string;
};

export class MemoryRoomStore implements RoomStore {
  private readonly rows = new Map<string, RoomRow>();
  private readonly disabled = new Map<string, string>();
  private readonly disabledTokens = new Map<string, string>();
  private readonly refused = new Map<string, RefusedSave[]>();
  private readonly ids: () => string;

  constructor(ids?: () => string) {
    this.ids = ids ?? randomId;
  }

  async create(now: Date, name = ''): Promise<RoomRow> {
    const createdAt = now.toISOString();
    const row: RoomRow = {
      id: this.ids(),
      name,
      code: null,
      shareToken: null,
      createdAt,
      updatedAt: createdAt,
      expiresAt: addOneYear(now).toISOString(),
      document: emptyDocument(),
      gms: [],
      members: [],
    };
    this.rows.set(row.id, clone(row));
    return clone(row);
  }

  async getById(id: string): Promise<RoomRow | null> {
    const row = this.rows.get(id);
    return row ? clone(row) : null;
  }

  async list(): Promise<RoomRow[]> {
    return [...this.rows.values()].map(clone);
  }

  async issueCode(roomId: string, code: string, now: Date): Promise<RoomRow> {
    const row = this.rows.get(roomId);
    if (!row) throw new Error('Unknown room.');
    if (this.codeTaken(code)) throw new Error('That room code is already used.');
    if (row.code) this.disabled.set(row.code, roomId);
    if (row.shareToken) this.disabledTokens.set(row.shareToken, roomId);
    row.shareToken = shareToken();
    row.code = code;
    row.updatedAt = now.toISOString();
    return clone(row);
  }

  async closeCode(roomId: string, now: Date): Promise<RoomRow> {
    const row = this.rows.get(roomId);
    if (!row) throw new Error('Unknown room.');
    if (row.code) this.disabled.set(row.code, roomId);
    if (row.shareToken) this.disabledTokens.set(row.shareToken, roomId);
    row.shareToken = null;
    row.code = null;
    row.updatedAt = now.toISOString();
    return clone(row);
  }

  async lookupCode(code: string): Promise<CodeLookup> {
    for (const row of this.rows.values()) {
      if (row.code === code) return { state: 'active', room: clone(row) };
    }
    const roomId = this.disabled.get(code);
    if (roomId !== undefined) return { state: 'disabled', roomId };
    return { state: 'unknown' };
  }

  async setShareToken(roomId: string, token: string): Promise<RoomRow> {
    const row = this.rows.get(roomId);
    if (!row) throw new Error('Unknown room.');
    if (row.shareToken) this.disabledTokens.set(row.shareToken, roomId);
    row.shareToken = token;
    return clone(row);
  }

  async clearShareToken(roomId: string): Promise<RoomRow> {
    const row = this.rows.get(roomId);
    if (!row) throw new Error('Unknown room.');
    if (row.shareToken) this.disabledTokens.set(row.shareToken, roomId);
    row.shareToken = null;
    return clone(row);
  }

  async lookupShare(token: string): Promise<CodeLookup> {
    for (const row of this.rows.values()) {
      if (row.shareToken === token) return { state: 'active', room: clone(row) };
    }
    const roomId = this.disabledTokens.get(token);
    if (roomId !== undefined) return { state: 'disabled', roomId };
    return { state: 'unknown' };
  }

  async addGm(roomId: string, gm: GmAccount): Promise<void> {
    const row = this.rows.get(roomId);
    if (!row) throw new Error('Unknown room.');
    const name = gm.name.trim();
    const existing = row.gms.find((item) => item.userId === gm.userId);
    if (existing) {
      existing.email = gm.email;
      if (name !== '') existing.name = name;
      return;
    }
    row.gms.push({ userId: gm.userId, email: gm.email, name });
    remember(row, { userId: gm.userId, email: gm.email, name, role: 'gm', joinedAt: row.createdAt, leftAt: null });
  }

  async joinPlayer(roomId: string, gm: GmAccount, now: Date): Promise<'gm' | 'player'> {
    const row = this.rows.get(roomId);
    if (!row) throw new Error('Unknown room.');
    const name = gm.name.trim();
    const existing = row.members.find((member) => member.userId === gm.userId);
    if (existing && existing.leftAt === null && existing.role === 'gm') return 'gm';
    if (existing && existing.leftAt === null) {
      existing.email = gm.email;
      if (name !== '') existing.name = name;
      return 'player';
    }
    if (existing) {
      existing.email = gm.email;
      if (name !== '') existing.name = name;
      existing.role = 'player';
      existing.leftAt = null;
      existing.joinedAt = now.toISOString();
      return 'player';
    }
    row.members.push({
      userId: gm.userId,
      email: gm.email,
      name,
      role: 'player',
      joinedAt: now.toISOString(),
      leftAt: null,
    });
    return 'player';
  }

  async listFor(userId: string, roomId?: string): Promise<{ room: RoomRow; role: 'gm' | 'player' }[]> {
    const listed = [];
    for (const row of this.rows.values()) {
      if (roomId !== undefined && row.id !== roomId) continue;
      const member = row.members.find((item) => item.userId === userId && item.leftAt === null);
      if (!member) continue;
      listed.push({ room: clone(row), role: member.role });
    }
    return listed;
  }

  async renameAccount(userId: string, name: string): Promise<void> {
    for (const row of this.rows.values()) {
      for (const member of row.members) {
        if (member.userId === userId) member.name = name;
      }
      for (const gm of row.gms) {
        if (gm.userId === userId) gm.name = name;
      }
      const open = row.document.open;
      if (isRecord(open) && Array.isArray(open.players)) {
        row.document = { ...row.document, open: { ...open, players: open.players.map((player) => isRecord(player) && player.accountId === userId ? { ...player, name } : player) } };
        row.updatedAt = new Date(Math.max(Date.now(), Date.parse(row.updatedAt) + 1)).toISOString();
      }
    }
  }

  async leaveAll(userId: string, now: Date): Promise<void> {
    for (const row of [...this.rows.values()]) await this.leaveRoom(row.id, userId, now);
  }

  async leaveRoom(roomId: string, userId: string, now: Date): Promise<'left' | 'deleted' | 'absent'> {
    const row = this.rows.get(roomId);
    if (!row) return 'absent';
    const result = markLeft(row, userId, now);
    if (result === 'empty') {
      await this.deleteRoom(roomId);
      return 'deleted';
    }
    return result === 'absent' ? 'absent' : 'left';
  }

  async setMemberRole(roomId: string, userId: string, role: 'gm' | 'player'): Promise<'ok' | 'missing' | 'last-gm'> {
    const row = this.rows.get(roomId);
    const member = row?.members.find((item) => item.userId === userId && item.leftAt === null);
    if (!row || !member) return 'missing';
    if (role === 'player' && member.role === 'gm') {
      const otherGm = row.members.some((item) => item.leftAt === null && item.role === 'gm' && item.userId !== userId);
      if (!otherGm) return 'last-gm';
      member.role = 'player';
      row.gms = row.gms.filter((gm) => gm.userId !== userId);
      return 'ok';
    }
    if (role === 'gm' && member.role !== 'gm') {
      member.role = 'gm';
      if (!row.gms.some((gm) => gm.userId === userId)) {
        row.gms.push({ userId: member.userId, email: member.email, name: member.name });
      }
    }
    return 'ok';
  }

  async kickMember(roomId: string, userId: string, now: Date, confirm: boolean): Promise<'kicked' | 'confirm' | 'deleted' | 'absent'> {
    const row = this.rows.get(roomId);
    const target = row?.members.find((item) => item.userId === userId && item.leftAt === null);
    if (!row || !target) return 'absent';
    const others = row.members.filter((item) => item.leftAt === null && item.userId !== userId);
    if (others.length === 0 && !confirm) return 'confirm';
    const result = await this.leaveRoom(roomId, userId, now);
    return result === 'deleted' ? 'deleted' : result === 'absent' ? 'absent' : 'kicked';
  }

  async listMembers(roomId: string): Promise<RoomMember[]> {
    const row = this.rows.get(roomId);
    return row ? row.members.map((member) => ({ ...member })) : [];
  }

  async clearHistory(roomId: string, now: Date): Promise<RoomRow> {
    const row = this.rows.get(roomId);
    if (!row) throw new Error('Unknown room.');
    const saved = await this.saveDocument(roomId, row.updatedAt, { ...row.document, archived: [] }, now);
    return saved.room;
  }

  async isGm(roomId: string, userId: string): Promise<boolean> {
    const row = this.rows.get(roomId);
    return row?.gms.some((item) => item.userId === userId) ?? false;
  }

  async saveDocument(roomId: string, expectedUpdatedAt: string, document: RoomDocument, now: Date) {
    const row = this.rows.get(roomId);
    if (!row) throw new Error('Unknown room.');
    if (row.updatedAt !== expectedUpdatedAt) return { status: 'conflict' as const, room: clone(row) };
    row.document = {
      open: document.open,
      archived: [...document.archived],
      rules: { saved: [...document.rules.saved], active: document.rules.active },
      dice: document.dice,
    };
    row.updatedAt = new Date(Math.max(now.getTime(), Date.parse(expectedUpdatedAt) + 1)).toISOString();
    return { status: 'saved' as const, room: clone(row) };
  }

  async recordRefused(roomId: string, entry: RefusedSave): Promise<void> {
    const list = this.refused.get(roomId) ?? [];
    list.push(entry);
    this.refused.set(roomId, list);
  }

  async deleteRoom(roomId: string): Promise<void> {
    this.rows.delete(roomId);
    this.refused.delete(roomId);
    for (const [code, id] of this.disabled) {
      if (id === roomId) this.disabled.delete(code);
    }
  }

  async listExpired(now: Date): Promise<RoomRow[]> {
    const instant = now.toISOString();
    return [...this.rows.values()].filter((row) => row.expiresAt <= instant).map(clone);
  }

  private codeTaken(code: string): boolean {
    if (this.disabled.has(code)) return true;
    for (const row of this.rows.values()) {
      if (row.code === code) return true;
    }
    return false;
  }
}

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export function createPostgrestRoomStore(options: {
  url: string;
  serviceRoleKey: string;
  fetchImpl?: FetchLike;
}): RoomStore {
  const base = options.url.replace(/\/$/, '');
  const fetchImpl = options.fetchImpl ?? nodeFetch;
  const headers = {
    apikey: options.serviceRoleKey,
    authorization: `Bearer ${options.serviceRoleKey}`,
    'content-type': 'application/json',
  };

  async function memberAction(roomId: string, actorId: string, action: string, userId: string, role: string | null, confirm: boolean, now: Date): Promise<unknown> {
    return send(fetchImpl, `${base}/rest/v1/rpc/change_room_member`, {
      method: 'POST', headers: { ...headers, prefer: 'return=representation' },
      body: JSON.stringify({ p_room: roomId, p_actor: actorId, p_action: action, p_user: userId, p_role: role, p_confirm: confirm, p_now: now.toISOString() }),
    });
  }

  return {
    async create(now, name = '') {
      const createdAt = now.toISOString();
      const rows = await request(fetchImpl, `${base}/rest/v1/rooms`, {
        method: 'POST',
        headers: { ...headers, prefer: 'return=representation' },
        body: JSON.stringify({
          name,
          code: null,
          created_at: createdAt,
          updated_at: createdAt,
          expires_at: addOneYear(now).toISOString(),
          document: emptyDocument(),
        }),
      });
      return one(rows, 'create');
    },
    async getById(id) {
      const rows = await request(
        fetchImpl,
        `${base}/rest/v1/rooms?id=eq.${encodeURIComponent(id)}&select=id,share_token,name,code,created_at,updated_at,expires_at,document`,
        { method: 'GET', headers },
      );
      return rows[0] ? fromDb(rows[0]) : null;
    },
    async list() {
      const rows = await request(
        fetchImpl,
        `${base}/rest/v1/rooms?select=id,share_token,name,code,created_at,updated_at,expires_at,document`,
        { method: 'GET', headers },
      );
      return rows.map(fromDb);
    },
    async issueCode(roomId, code, now, actorId) {
      const rows = await request(fetchImpl, `${base}/rest/v1/rpc/change_room_invitation`, {
        method: 'POST', headers: { ...headers, prefer: 'return=representation' },
        body: JSON.stringify({ p_room: roomId, p_code: code, p_token: shareToken(), p_actor: actorId, p_now: now.toISOString() }),
      });
      return one(rows, 'issue');
    },
    async closeCode(roomId, now, actorId) {
      const rows = await request(fetchImpl, `${base}/rest/v1/rpc/change_room_invitation`, {
        method: 'POST', headers: { ...headers, prefer: 'return=representation' },
        body: JSON.stringify({ p_room: roomId, p_code: null, p_token: null, p_actor: actorId, p_now: now.toISOString() }),
      });
      return one(rows, 'close');
    },
    async lookupCode(code) {
      const active = await request(
        fetchImpl,
        `${base}/rest/v1/rooms?code=eq.${encodeURIComponent(code)}&select=id,share_token,name,code,created_at,updated_at,expires_at,document`,
        { method: 'GET', headers },
      );
      const row = active[0];
      if (row) return { state: 'active', room: fromDb(row) };
      const codes = await send(
        fetchImpl,
        `${base}/rest/v1/room_codes?code=eq.${encodeURIComponent(code)}&select=room_id,disabled_at`,
        { method: 'GET', headers },
      );
      if (!Array.isArray(codes) || codes.length === 0) return { state: 'unknown' };
      const match = codes[0];
      if (!isRecord(match) || typeof match.room_id !== 'string') throw new Error('The room database returned an unreadable code.');
      return { state: 'disabled', roomId: match.room_id };
    },
    async setShareToken(roomId, token) {
      const rows = await request(
        fetchImpl,
        `${base}/rest/v1/rooms?id=eq.${encodeURIComponent(roomId)}`,
        {
          method: 'PATCH',
          headers: { ...headers, prefer: 'return=representation' },
          body: JSON.stringify({ share_token: token }),
        },
      );
      const row = one(rows, 'share');
      row.shareToken = token;
      return row;
    },
    async clearShareToken(roomId) {
      const rows = await request(
        fetchImpl,
        `${base}/rest/v1/rooms?id=eq.${encodeURIComponent(roomId)}`,
        {
          method: 'PATCH',
          headers: { ...headers, prefer: 'return=representation' },
          body: JSON.stringify({ share_token: null }),
        },
      );
      return one(rows, 'share');
    },
    async lookupShare(token) {
      const active = await request(
        fetchImpl,
        `${base}/rest/v1/rooms?share_token=eq.${encodeURIComponent(token)}&select=id,share_token,name,code,created_at,updated_at,expires_at,document,name`,
        { method: 'GET', headers },
      );
      const row = active[0];
      if (row) return { state: 'active' as const, room: fromDb(row) };
      return { state: 'unknown' as const };
    },
    async addGm(roomId, gm) {
      await send(fetchImpl, `${base}/rest/v1/room_gms`, {
        method: 'POST',
        headers: { ...headers, prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({ room_id: roomId, user_id: gm.userId, email: gm.email, name: gm.name.trim() }),
      });
    },
    async isGm(roomId, userId) {
      const body = await send(
        fetchImpl,
        `${base}/rest/v1/room_gms?room_id=eq.${encodeURIComponent(roomId)}&user_id=eq.${encodeURIComponent(userId)}&select=user_id`,
        { method: 'GET', headers },
      );
      return Array.isArray(body) && body.length > 0;
    },
    async joinPlayer(roomId, gm, now) {
      const role = await send(fetchImpl, `${base}/rest/v1/rpc/join_room_member`, {
        method: 'POST', headers: { ...headers, prefer: 'return=representation' },
        body: JSON.stringify({ p_room: roomId, p_user: gm.userId, p_email: gm.email, p_name: gm.name.trim(), p_now: now.toISOString() }),
      });
      if (role !== 'gm' && role !== 'player') throw new Error('Unreadable membership role.');
      return role;
    },
    async listFor(userId, roomId) {
      // The role and room version must come from the same database snapshot.
      const filter = roomId === undefined ? '' : `&room_id=eq.${encodeURIComponent(roomId)}`;
      const memberships = await send(
        fetchImpl,
        `${base}/rest/v1/room_members?user_id=eq.${encodeURIComponent(userId)}&left_at=is.null${filter}&select=role,rooms(id,share_token,name,code,created_at,updated_at,expires_at,document)`,
        { method: 'GET', headers },
      );
      if (!Array.isArray(memberships)) return [];
      const listed = [];
      for (const membership of memberships) {
        if (!isRecord(membership) || !isRecord(membership.rooms)) continue;
        const room = fromDb(readDb(membership.rooms));
        listed.push({ room, role: membership.role === 'gm' ? 'gm' as const : 'player' as const });
      }
      return listed;
    },
    async renameAccount(userId, name) {
      await send(fetchImpl, `${base}/rest/v1/rpc/rename_room_account`, {
        method: 'POST', headers, body: JSON.stringify({ p_user: userId, p_name: name }),
      });
    },
    async leaveAll(userId, now) {
      const memberships = await this.listFor(userId);
      for (const { room } of memberships) await this.leaveRoom(room.id, userId, now);
    },
    async leaveRoom(roomId, userId, now) {
      const result = await memberAction(roomId, userId, 'leave', userId, null, true, now);
      if (result === 'left' || result === 'deleted' || result === 'absent') return result;
      throw new Error('Unreadable leave result.');
    },
    async setMemberRole(roomId, userId, role, actorId) {
      const result = await memberAction(roomId, actorId, 'role', userId, role, false, new Date());
      if (result === 'ok' || result === 'last-gm') return result;
      return 'missing';
    },
    async kickMember(roomId, userId, now, confirm, actorId) {
      const result = await memberAction(roomId, actorId, 'kick', userId, null, confirm, now);
      if (result === 'kicked' || result === 'confirm' || result === 'deleted' || result === 'absent') return result;
      throw new Error('Unreadable kick result.');
    },
    async listMembers(roomId) {
      const rows = await send(
        fetchImpl,
        `${base}/rest/v1/room_members?room_id=eq.${encodeURIComponent(roomId)}&select=user_id,email,name,role,joined_at,left_at`,
        { method: 'GET', headers },
      );
      if (!Array.isArray(rows)) return [];
      return rows.flatMap((row) => {
        if (!isRecord(row) || typeof row.user_id !== 'string' || typeof row.email !== 'string') return [];
        return [{
          userId: row.user_id,
          email: row.email,
          name: typeof row.name === 'string' ? row.name : '',
          role: row.role === 'gm' ? 'gm' as const : 'player' as const,
          joinedAt: typeof row.joined_at === 'string' ? row.joined_at : '',
          leftAt: typeof row.left_at === 'string' ? row.left_at : null,
        }];
      });
    },
    async clearHistory(roomId, now, actorId) {
      const room = await this.getById(roomId);
      if (!room) throw new Error('Unknown room.');
      const saved = await this.saveDocument(roomId, room.updatedAt, { ...room.document, archived: [] }, now, actorId, 'history');
      if (saved.status === 'conflict') throw new Error('The room changed; reload before clearing history.');
      return saved.room;
    },
    async saveDocument(roomId, expectedUpdatedAt, document, _now, actorId, noticeReason) {
      const rows = await request(fetchImpl, `${base}/rest/v1/rpc/save_room_document`, {
        method: 'POST', headers: { ...headers, prefer: 'return=representation' },
        body: JSON.stringify({ p_room: roomId, p_user: actorId, p_expected: expectedUpdatedAt, p_document: document, p_notice: noticeReason ?? '' }),
      });
      const saved = rows[0];
      if (saved) return { status: 'saved' as const, room: fromDb(saved) };
      const current = await this.getById(roomId);
      if (!current) throw new Error('Unknown room.');
      return { status: 'conflict' as const, room: current };
    },
    async recordRefused(roomId, entry) {
      await send(fetchImpl, `${base}/rest/v1/refused_saves`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          room_id: roomId,
          updated_at_sent: entry.updatedAtSent,
          document: entry.document,
          recorded_at: entry.recordedAt,
        }),
      });
    },
    async deleteRoom(roomId, actorId, reason = 'manual') {
      await send(fetchImpl, `${base}/rest/v1/rpc/delete_room_authorized`, { method: 'POST', headers,
        body: JSON.stringify({ p_room: roomId, p_actor: actorId ?? null, p_reason: reason }) });
    },
    async listExpired(now) {
      const rows = await request(
        fetchImpl,
        `${base}/rest/v1/rooms?expires_at=lte.${encodeURIComponent(now.toISOString())}&select=id,share_token,name,code,created_at,updated_at,expires_at,document`,
        { method: 'GET', headers },
      );
      const rooms = rows.map(fromDb);
      for (const room of rooms) {
        const body = await send(
          fetchImpl,
          `${base}/rest/v1/room_gms?room_id=eq.${encodeURIComponent(room.id)}&select=user_id,email,name`,
          { method: 'GET', headers },
        );
        room.gms = Array.isArray(body) ? body.flatMap(readGm) : [];
      }
      return rooms;
    },
  };
}

export function roomStoreFromEnv(env: Record<string, string | undefined>, fetchImpl?: FetchLike): RoomStore {
  const url = env.SUPABASE_URL?.trim();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (url && serviceRoleKey) return createPostgrestRoomStore({ url, serviceRoleKey, fetchImpl });
  return new MemoryRoomStore();
}

type DbRoom = {
  id: string;
  name?: string;
  share_token?: string | null;
  code: string | null;
  created_at: string;
  updated_at: string;
  expires_at: string;
  document: RoomDocument;
};

async function send(
  fetchImpl: FetchLike,
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
): Promise<unknown> {
  const response = await fetchImpl(url, init);
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    const code = isRecord(detail) ? detail.code : null;
    if (code === '42501') throw new RoomStoreError(403, 'not_a_gm');
    if (code === '23505') throw new RoomStoreError(409, 'conflict');
    if (code === 'P0001' || code === '23514') throw new RoomStoreError(422, 'validation_error');
    throw new RoomStoreError(503, 'database_unavailable');
  }
  // PostgREST commands default to return=minimal, including successful 201s.
  if (response.status === 204 || (init.method !== 'GET' && !init.headers.prefer?.includes('return=representation'))) return null;
  return response.json();
}

async function request(
  fetchImpl: FetchLike,
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
): Promise<DbRoom[]> {
  const body = await send(fetchImpl, url, init);
  if (!Array.isArray(body)) throw new Error('The room database returned an unreadable row.');
  return body.map(readDb);
}

function one(rows: DbRoom[], action: string): RoomRow {
  const row = rows[0];
  if (!row) throw new Error(`The room database did not return a row for ${action}.`);
  return fromDb(row);
}

function readDb(value: unknown): DbRoom {
  if (!isRecord(value)) throw new Error('The room database returned an unreadable row.');
  if (typeof value.id !== 'string') throw new Error('The room database returned an unreadable row.');
  if (value.code !== null && typeof value.code !== 'string') throw new Error('The room database returned an unreadable row.');
  if (typeof value.created_at !== 'string' || typeof value.updated_at !== 'string' || typeof value.expires_at !== 'string') {
    throw new Error('The room database returned an unreadable row.');
  }
  if (!isRoomDocument(value.document)) throw new Error('The room database returned an unreadable document.');
  return {
    id: value.id,
    name: typeof value.name === 'string' ? value.name : '',
    share_token: typeof value.share_token === 'string' ? value.share_token : null,
    code: value.code,
    created_at: value.created_at,
    updated_at: value.updated_at,
    expires_at: value.expires_at,
    document: value.document,
  };
}

function fromDb(row: DbRoom): RoomRow {
  return {
    id: row.id,
    name: row.name ?? '',
    code: row.code,
    shareToken: row.share_token ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at,
    document: row.document,
    gms: [],
    members: [],
  };
}

function clone(row: RoomRow): RoomRow {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    shareToken: row.shareToken,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    expiresAt: row.expiresAt,
    document: {
      open: row.document.open,
      archived: [...row.document.archived],
      rules: { saved: [...row.document.rules.saved], active: row.document.rules.active },
      dice: row.document.dice,
    },
    gms: row.gms.map((gm) => ({ ...gm })),
    members: row.members.map((member) => ({ ...member })),
  };
}

function markLeft(row: RoomRow, userId: string, now: Date): 'left' | 'empty' | 'absent' {
  const member = row.members.find((item) => item.userId === userId && item.leftAt === null);
  if (!member) return 'absent';
  const open = row.document.open;
  if (isRecord(open) && Array.isArray(open.players) && Array.isArray(open.seats)) {
    const ids = new Set(open.players.filter((p) => isRecord(p) && p.accountId === userId).map((p) => (p as Record<string, unknown>).id));
    row.document = { ...row.document, open: { ...open,
      seats: open.seats.map((s) => isRecord(s) && ids.has(s.playerId) ? { ...s, playerId: null } : s),
      dealerId: ids.has(open.dealerId) ? null : open.dealerId,
    } };
  }
  row.updatedAt = new Date(Math.max(now.getTime(), Date.parse(row.updatedAt) + 1)).toISOString();
  const wasGm = member.role === 'gm';
  member.leftAt = now.toISOString();
  row.gms = row.gms.filter((gm) => gm.userId !== userId);
  const active = row.members.filter((item) => item.leftAt === null);
  if (active.length === 0) return 'empty';
  if (wasGm && !active.some((item) => item.role === 'gm')) {
    const next = active
      .filter((item) => item.role === 'player')
      .sort((left, right) => left.joinedAt.localeCompare(right.joinedAt))[0];
    if (next) {
      next.role = 'gm';
      row.gms.push({ userId: next.userId, email: next.email, name: next.name });
    }
  }
  return 'left';
}

function remember(row: RoomRow, member: RoomMember): void {
  const existing = row.members.find((item) => item.userId === member.userId);
  if (existing) {
    existing.email = member.email;
    if (member.name !== '') existing.name = member.name;
    if (existing.leftAt === null) existing.role = member.role;
    return;
  }
  row.members.push(member);
}

function readGm(value: unknown): GmAccount[] {
  if (!isRecord(value) || typeof value.user_id !== 'string' || typeof value.email !== 'string') return [];
  return [{ userId: value.user_id, email: value.email, name: typeof value.name === 'string' ? value.name : '' }];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function randomId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (!cryptoApi?.randomUUID) throw new Error('This server has no randomUUID.');
  return cryptoApi.randomUUID();
}

const nodeFetch: FetchLike = async (url, init) => {
  const fetchImpl = (globalThis as { fetch?: FetchLike }).fetch;
  if (!fetchImpl) throw new Error('This server has no fetch.');
  return fetchImpl(url, init);
};
