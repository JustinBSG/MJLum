import type { GmIdentity } from './auth.ts';
import { generateRoomCode } from './code.ts';
import { roomName } from './name.ts';
import { isShareToken } from './share.ts';
import { canWrite, endpoints, isRoomCode, type EndpointName, type Role } from './contract.ts';
import { fail, invalid, ok, type HandlerResult } from './http.ts';
import { isRoomDocument, type RoomRow } from './room.ts';
import { MemoryLive, type LiveHub } from './live.ts';
import { createMailer, type Mailer, type RoomDeletedNotice } from './mail.ts';
import { MemoryRoomStore, RoomStoreError, type RoomStore } from './store.ts';

export type CallContext = { gm?: GmIdentity | null; cronAuthorized?: boolean };

export type SaveGameBody = {
  roomId?: string;
  roomCode: string;
  updatedAt: string;
  document: string;
  role: Role;
};

type Server = {
  store: RoomStore;
  random: () => number;
  now: () => Date;
  live: LiveHub;
  mailer: Mailer;
  deleteIdentity: (userId: string) => Promise<void>;
};

let server: Server = defaultServer();

export function configureServer(next: Partial<Server>): void {
  server = { ...server, ...next };
}

export function resetServer(): void {
  server = defaultServer();
}

const handlers: Record<EndpointName, (body: unknown, ctx: CallContext) => Promise<HandlerResult>> = {
  [endpoints.checkRoomCode]: checkRoomCode,
  [endpoints.listRooms]: listRooms,
  [endpoints.generateRoomCode]: generate,
  [endpoints.closeRoomCode]: closeRoomCode,
  [endpoints.saveGame]: saveGame,
  [endpoints.deleteRoom]: deleteRoom,
  [endpoints.expireRooms]: expireRooms,
  [endpoints.renameAccount]: renameAccount,
  [endpoints.deleteAccount]: deleteAccount,
  [endpoints.listMembers]: listMembers,
  [endpoints.leaveRoom]: leaveRoom,
  [endpoints.setMemberRole]: setMemberRole,
  [endpoints.kickMember]: kickMember,
  [endpoints.clearHistory]: clearHistory,
  [endpoints.readRoom]: readRoom,
};

export async function handle(endpoint: string, body: unknown, ctx: CallContext = {}): Promise<HandlerResult> {
  const handler = handlers[endpoint as EndpointName];
  if (handler === undefined) return invalid('Unknown endpoint.');
  try { return await handler(body, ctx); }
  catch (error) {
    if (error instanceof RoomStoreError) return fail(error.status, error.code, 'The room operation was refused.');
    return fail(503, 'service_unavailable', 'The operation did not complete. Reload the accepted room before trying again.');
  }
}

export function endpointNames(): EndpointName[] {
  return Object.keys(handlers) as EndpointName[];
}

async function checkRoomCode(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  if (isRecord(body) && typeof body.shareToken === 'string') return joinByShare(body.shareToken, body, ctx);
  const roomCode = readCode(body);
  if (roomCode === null || !isRoomCode(roomCode)) return invalid('The room code is 6 characters from the room-code alphabet.');
  const found = await server.store.lookupCode(roomCode);
  if (found.state === 'unknown') return fail(404, 'unknown_room', 'That room code does not open a room.');
  if (found.state === 'disabled') return fail(404, 'room_code_closed', 'That room code is closed.');
  if (!ctx.gm) return fail(401, 'login_required', 'Login is required.');
  const person = account(ctx.gm, body);
  const role = await server.store.joinPlayer(found.room.id, person, server.now());
  const room = (await server.store.getById(found.room.id)) ?? found.room;
  return ok({ ...roomBody(room, roomCode), role });
}

async function joinByShare(token: string, body: unknown, ctx: CallContext): Promise<HandlerResult> {
  if (!isShareToken(token)) return invalid('The share link token is not a room code.');
  const found = await server.store.lookupShare(token);
  if (found.state !== 'active') return fail(404, 'share_unavailable', 'That share link is not available anymore.');
  if (!ctx.gm) return fail(401, 'login_required', 'Login is required.');
  const role = await server.store.joinPlayer(found.room.id, account(ctx.gm, body), server.now());
  const room = (await server.store.getById(found.room.id)) ?? found.room;
  return ok({ ...roomBody(room, room.code ?? ''), role });
}

async function renameAccount(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  if (!ctx.gm) return fail(401, 'login_required', 'Login is required.');
  if (!isRecord(body) || typeof body.name !== 'string') return invalid('The account name is required and is under 20 characters.');
  const name = roomName(body.name);
  if (name === null) return invalid('The account name is required and is under 20 characters.');
  await server.store.renameAccount(ctx.gm.userId, name);
  return ok({ name });
}

async function deleteAccount(_body: unknown, ctx: CallContext): Promise<HandlerResult> {
  if (!ctx.gm) return fail(401, 'login_required', 'Login is required.');
  await server.store.leaveAll(ctx.gm.userId, server.now());
  await server.deleteIdentity(ctx.gm.userId);
  return ok({ deleted: true });
}

async function listRooms(_body: unknown, ctx: CallContext): Promise<HandlerResult> {
  if (!ctx.gm) return fail(401, 'login_required', 'Login is required.');
  const joined = await server.store.listFor(ctx.gm.userId);
  return ok({
    rooms: joined.map(({ room, role }) => ({
      roomId: room.id,
      roomName: room.name,
      roomCode: room.code,
      role,
    })),
  });
}

async function generate(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  if (!isRecord(body)) return invalid('A new room code needs create or the current room code.');
  if (!ctx.gm) return fail(403, 'gm_required', 'A GM must be logged in.');
  if (body.create === true) {
    const name = typeof body.name === 'string' ? roomName(body.name) : null;
    if (name === null) return invalid('The room name is required and is under 20 characters.');
    const room = await server.store.create(server.now(), name);
    await server.store.addGm(room.id, account(ctx.gm, body));
    const issued = await issueFresh(room.id, ctx.gm!.userId);
    if (issued === null) return fail(503, 'code_exhausted', 'A room code could not be issued.');
    const shared = issued;
    return ok({ ...roomBody(shared, shared.code ?? ''), previousCode: null });
  }
  if (typeof body.roomId === 'string') return issueForRoom(body.roomId, ctx);
  const roomCode = readCode(body);
  if (roomCode === null || !isRoomCode(roomCode)) return invalid('The room code is 6 characters from the room-code alphabet.');
  const found = await server.store.lookupCode(roomCode);
  if (found.state === 'unknown') return fail(404, 'unknown_room', 'That room code does not open a room.');
  if (found.state === 'disabled') return fail(404, 'room_code_closed', 'That room code is closed.');
  const denied = await requireMember(found.room.id, ctx);
  if (denied) return denied;
  const issued = await issueFresh(found.room.id, ctx.gm!.userId);
  if (issued === null) return fail(503, 'code_exhausted', 'A room code could not be issued.');
  const shared = issued;
  return ok({ ...roomBody(shared, shared.code ?? ''), previousCode: roomCode });
}

async function closeRoomCode(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  const roomCode = readCode(body);
  if (roomCode === null || !isRoomCode(roomCode)) return invalid('The room code is 6 characters from the room-code alphabet.');
  const found = await server.store.lookupCode(roomCode);
  if (found.state === 'unknown') return fail(404, 'unknown_room', 'That room code does not open a room.');
  if (found.state === 'disabled') return fail(404, 'room_code_closed', 'That room code is closed.');
  const denied = await requireMember(found.room.id, ctx);
  if (denied) return denied;
  const room = await server.store.closeCode(found.room.id, server.now(), ctx.gm!.userId);
  return ok({ roomId: room.id, closed: true, updatedAt: room.updatedAt });
}

async function saveGame(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  const save = readSave(body);
  if (save === null) return invalid('A save needs the room code, updated_at, the game document, and the GM role.');
  if (!canWrite(save.role)) return invalid('A player cannot write.');
  const byId = save.roomId ? await server.store.getById(save.roomId) : null;
  const found = save.roomId
    ? byId ? { state: 'active' as const, room: byId } : { state: 'unknown' as const }
    : await server.store.lookupCode(save.roomCode);
  if (found.state === 'unknown') return fail(404, 'unknown_room', 'That room code does not open a room.');
  if (found.state === 'disabled') return fail(404, 'room_code_closed', 'That room code is closed.');
  const denied = await requireMember(found.room.id, ctx);
  if (denied) return denied;
  let parsed: unknown;
  try {
    parsed = JSON.parse(save.document);
  } catch {
    return invalid('The game document is unreadable.');
  }
  if (!isRoomDocument(parsed)) return invalid('The game document is unreadable.');
  const saved = await server.store.saveDocument(found.room.id, save.updatedAt, parsed, server.now(), ctx.gm!.userId);
  if (saved.status === 'conflict') {
    return {
      status: 409,
      body: {
        error: { code: 'conflict', message: 'The room changed since this save was read.' },
        updatedAt: saved.room.updatedAt,
        document: saved.room.document,
      },
    };
  }
  const keptIds = new Set(saved.room.document.archived.filter(isRecord).map((game) => game.id));
  const resumedId = isRecord(saved.room.document.open) ? saved.room.document.open.id : null;
  if (found.room.document.archived.some((game) => isRecord(game) && !keptIds.has(game.id) && game.id !== resumedId)) {
    await tell(saved.room, 'past-game');
  }
  const event = {
    roomCode: save.roomCode,
    updatedAt: saved.room.updatedAt,
    document: saved.room.document,
    dice: saved.room.document.dice,
  };
  server.live.publish(event);
  return ok({ roomId: saved.room.id, roomCode: save.roomCode, updatedAt: saved.room.updatedAt, document: saved.room.document, dice: event.dice });
}

async function deleteRoom(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  if (isRecord(body) && typeof body.roomId === 'string' && readCode(body) === null) return deleteById(body.roomId, ctx);
  const roomCode = readCode(body);
  if (roomCode === null || !isRoomCode(roomCode)) return invalid('The room code is 6 characters from the room-code alphabet.');
  const found = await server.store.lookupCode(roomCode);
  if (found.state === 'unknown') return fail(404, 'unknown_room', 'That room code does not open a room.');
  if (found.state === 'disabled') return fail(404, 'room_code_closed', 'That room code is closed.');
  const denied = await requireMember(found.room.id, ctx);
  if (denied) return denied;
  const current = (await server.store.getById(found.room.id)) ?? found.room;
  const notice = await noticeFor(current, 'manual');
  await server.store.deleteRoom(found.room.id, ctx.gm!.userId);
  const mail = await server.mailer.sendRoomDeleted(notice);
  return ok({ roomId: found.room.id, deleted: true, mail: mail.sent ? 'sent' : mail.reason });
}

async function deleteById(roomId: string, ctx: CallContext): Promise<HandlerResult> {
  const room = await server.store.getById(roomId);
  if (!room) return fail(404, 'unknown_room', 'That room does not exist.');
  const denied = await requireMember(room.id, ctx);
  if (denied) return denied;
  const notice = await noticeFor(room, 'manual');
  await server.store.deleteRoom(room.id, ctx.gm!.userId);
  const mail = await server.mailer.sendRoomDeleted(notice);
  return ok({ roomId: room.id, deleted: true, mail: mail.sent ? 'sent' : mail.reason });
}

async function expireRooms(_body: unknown, ctx: CallContext): Promise<HandlerResult> {
  if (ctx.cronAuthorized !== true) return fail(403, 'cron_unprovisioned', 'The one-year job is not authorized.');
  const due = await server.store.listExpired(server.now());
  const expired = [];
  for (const room of due) {
    const notice = await noticeFor(room, 'expired');
    await server.store.deleteRoom(room.id, undefined, 'expired');
    const mail = await server.mailer.sendRoomDeleted(notice);
    expired.push({ roomId: room.id, mail: mail.sent ? 'sent' : mail.reason });
  }
  await server.mailer.flushPending?.();
  return ok({ expired });
}

async function readRoom(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  const roomId = readRoomId(body);
  if (roomId === null) return invalid('The room is required.');
  const denied = await requireJoined(roomId, ctx);
  if (denied) return denied;
  const room = await server.store.getById(roomId);
  if (!room) return fail(404, 'unknown_room', 'That room does not exist.');
  const joined = await server.store.listFor(ctx.gm!.userId);
  return ok({ ...roomBody(room, room.code ?? ''), role: joined.find((item) => item.room.id === roomId)?.role });
}

async function listMembers(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  const roomId = readRoomId(body);
  if (roomId === null) return invalid('The room is required.');
  const denied = await requireJoined(roomId, ctx);
  if (denied) return denied;
  const members = await server.store.listMembers(roomId);
  return ok({
    members: members.map((member) => ({
      userId: member.userId,
      name: member.name,
      role: member.role,
      joinedAt: member.joinedAt,
      leftAt: member.leftAt,
    })),
  });
}

async function leaveRoom(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  const roomId = readRoomId(body);
  if (roomId === null) return invalid('The room is required.');
  if (!ctx.gm) return fail(401, 'login_required', 'Login is required.');
  const denied = await requireJoined(roomId, ctx);
  if (denied) return denied;
  const result = await server.store.leaveRoom(roomId, ctx.gm.userId, server.now());
  if (result === 'absent') return fail(404, 'unknown_room', 'That room does not include this account.');
  return ok({ deleted: result === 'deleted' });
}

async function setMemberRole(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  const roomId = readRoomId(body);
  if (roomId === null || !isRecord(body) || typeof body.userId !== 'string') return invalid('The room and the account are required.');
  if (body.role !== 'gm' && body.role !== 'player') return invalid('The role is GM or player.');
  const denied = await requireMember(roomId, ctx);
  if (denied) return denied;
  const result = await server.store.setMemberRole(roomId, body.userId, body.role, ctx.gm!.userId);
  if (result === 'missing') return fail(404, 'unknown_member', 'That account is not in the room.');
  if (result === 'last-gm') return fail(409, 'last_gm', 'The room has to keep a GM.');
  return ok({ userId: body.userId, role: body.role });
}

async function kickMember(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  const roomId = readRoomId(body);
  if (roomId === null || !isRecord(body) || typeof body.userId !== 'string') return invalid('The room and the account are required.');
  const denied = await requireMember(roomId, ctx);
  if (denied) return denied;
  const result = await server.store.kickMember(roomId, body.userId, server.now(), body.confirm === true, ctx.gm!.userId);
  if (result === 'absent') return fail(404, 'unknown_member', 'That account is not in the room.');
  if (result === 'confirm') return fail(409, 'confirm_delete', 'Kicking the last account deletes the room.');
  return ok({ deleted: result === 'deleted' });
}

async function clearHistory(body: unknown, ctx: CallContext): Promise<HandlerResult> {
  const roomId = readRoomId(body);
  if (roomId === null) return invalid('The room is required.');
  const denied = await requireMember(roomId, ctx);
  if (denied) return denied;
  const room = await server.store.getById(roomId);
  const cleared = await server.store.clearHistory(roomId, server.now(), ctx.gm!.userId);
  if (room) await tell(cleared, 'history');
  return ok({ ...roomBody(cleared, cleared.code ?? ''), cleared: true });
}

async function issueForRoom(roomId: string, ctx: CallContext): Promise<HandlerResult> {
  const room = await server.store.getById(roomId);
  if (!room) return fail(404, 'unknown_room', 'That room does not exist.');
  const denied = await requireMember(room.id, ctx);
  if (denied) return denied;
  const issued = await issueFresh(room.id, ctx.gm!.userId);
  if (issued === null) return fail(503, 'code_exhausted', 'A room code could not be issued.');
  const shared = issued;
  return ok({ ...roomBody(shared, shared.code ?? ''), previousCode: room.code });
}

async function tell(room: RoomRow, reason: RoomDeletedNotice['reason']) {
  return server.mailer.sendRoomDeleted(await noticeFor(room, reason));
}

async function noticeFor(room: RoomRow, reason: RoomDeletedNotice['reason']): Promise<RoomDeletedNotice> {
  const members = await server.store.listMembers(room.id);
  const seen = new Set<string>();
  const to: string[] = [];
  const add = (email: string) => {
    if (email === '' || seen.has(email)) return;
    seen.add(email);
    to.push(email);
  };
  for (const member of members) {
    if (member.leftAt === null) add(member.email);
  }
  for (const gm of room.gms) add(gm.email);
  return { to, reason, roomId: room.id, roomName: room.name, eventKey: `${room.id}:${reason}:${Date.parse(room.updatedAt)}` };
}

async function requireJoined(roomId: string, ctx: CallContext): Promise<HandlerResult | null> {
  if (!ctx.gm) return fail(401, 'login_required', 'Login is required.');
  const joined = await server.store.listFor(ctx.gm.userId);
  if (!joined.some((item) => item.room.id === roomId)) return fail(403, 'not_a_member', 'This account is not in the room.');
  return null;
}

async function requireMember(roomId: string, ctx: CallContext): Promise<HandlerResult | null> {
  if (!ctx.gm) return fail(403, 'gm_required', 'A GM must be logged in.');
  if (!(await server.store.isGm(roomId, ctx.gm.userId))) return fail(403, 'not_a_gm', 'This account is not a GM of the room.');
  return null;
}

function account(gm: GmIdentity, body: unknown): { userId: string; email: string; name: string } {
  const supplied = gm.name ?? (isRecord(body) && typeof body.name === 'string' ? body.name : '');
  const name = roomName(supplied) ?? '';
  return { userId: gm.userId, email: gm.email, name };
}

async function issueFresh(roomId: string, actorId: string): Promise<RoomRow | null> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateRoomCode(server.random);
    const existing = await server.store.lookupCode(code);
    if (existing.state !== 'unknown') continue;
    return server.store.issueCode(roomId, code, server.now(), actorId);
  }
  return null;
}

function roomBody(room: RoomRow, roomCode: string): Record<string, unknown> {
  return {
    roomId: room.id,
    roomName: room.name,
    roomCode,
    shareToken: room.shareToken,
    updatedAt: room.updatedAt,
    createdAt: room.createdAt,
    expiresAt: room.expiresAt,
    document: room.document,
  };
}

function readRoomId(body: unknown): string | null {
  if (!isRecord(body) || typeof body.roomId !== 'string' || body.roomId.trim() === '') return null;
  return body.roomId;
}

function readCode(body: unknown): string | null {
  if (!isRecord(body) || typeof body.roomCode !== 'string') return null;
  return body.roomCode;
}

function readSave(body: unknown): SaveGameBody | null {
  if (!isRecord(body)) return null;
  const roomId = readRoomId(body);
  if (!roomId && (typeof body.roomCode !== 'string' || !isRoomCode(body.roomCode))) return null;
  if (typeof body.updatedAt !== 'string' || body.updatedAt.trim() === '') return null;
  if (typeof body.document !== 'string') return null;
  if (body.role !== 'gm' && body.role !== 'player') return null;
  return { ...(roomId ? { roomId } : {}), roomCode: typeof body.roomCode === 'string' ? body.roomCode : '', updatedAt: body.updatedAt, document: body.document, role: body.role };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function defaultServer(): Server {
  return { store: new MemoryRoomStore(), random: Math.random, now: () => new Date(), live: new MemoryLive(), mailer: createMailer({}), deleteIdentity: async () => {} };
}
