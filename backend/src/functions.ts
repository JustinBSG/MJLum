import { generateRoomCode } from './code.ts';
import { canWrite, endpoints, isRoomCode, type EndpointName, type Role } from './contract.ts';
import { fail, invalid, notImplemented, ok, type HandlerResult } from './http.ts';
import type { RoomRow } from './room.ts';
import { MemoryRoomStore, type RoomStore } from './store.ts';

export type SaveGameBody = {
  roomCode: string;
  updatedAt: string;
  document: string;
  role: Role;
};

type Server = {
  store: RoomStore;
  random: () => number;
  now: () => Date;
};

let server: Server = defaultServer();

export function configureServer(next: Partial<Server>): void {
  server = { ...server, ...next };
}

export function resetServer(): void {
  server = defaultServer();
}

const handlers: Record<EndpointName, (body: unknown) => Promise<HandlerResult>> = {
  [endpoints.checkRoomCode]: checkRoomCode,
  [endpoints.generateRoomCode]: generate,
  [endpoints.closeRoomCode]: closeRoomCode,
  [endpoints.saveGame](body) {
    const save = readSave(body);
    if (save === null) return Promise.resolve(invalid('A save needs the room code, updated_at, the game document, and the GM role.'));
    if (!canWrite(save.role)) return Promise.resolve(invalid('A player cannot write.'));
    return Promise.resolve(notImplemented(endpoints.saveGame));
  },
  [endpoints.deleteRoom]: (body) => Promise.resolve(withCode(body, endpoints.deleteRoom)),
  [endpoints.expireRooms]: () => Promise.resolve(notImplemented(endpoints.expireRooms)),
};

export async function handle(endpoint: string, body: unknown): Promise<HandlerResult> {
  const handler = handlers[endpoint as EndpointName];
  if (handler === undefined) return invalid('Unknown endpoint.');
  return handler(body);
}

export function endpointNames(): EndpointName[] {
  return Object.keys(handlers) as EndpointName[];
}

async function checkRoomCode(body: unknown): Promise<HandlerResult> {
  const roomCode = readCode(body);
  if (roomCode === null || !isRoomCode(roomCode)) return invalid('The room code is 6 characters from the room-code alphabet.');
  const found = await server.store.lookupCode(roomCode);
  if (found.state === 'unknown') return fail(404, 'unknown_room', 'That room code does not open a room.');
  if (found.state === 'disabled') return fail(404, 'room_code_closed', 'That room code is closed.');
  return ok(roomBody(found.room, roomCode));
}

async function generate(body: unknown): Promise<HandlerResult> {
  if (!isRecord(body)) return invalid('A new room code needs create or the current room code.');
  if (body.create === true) {
    const room = await server.store.create(server.now());
    const issued = await issueFresh(room.id);
    if (issued === null) return fail(503, 'code_exhausted', 'A room code could not be issued.');
    return ok({ ...roomBody(issued, issued.code ?? ''), previousCode: null });
  }
  const roomCode = readCode(body);
  if (roomCode === null || !isRoomCode(roomCode)) return invalid('The room code is 6 characters from the room-code alphabet.');
  const found = await server.store.lookupCode(roomCode);
  if (found.state === 'unknown') return fail(404, 'unknown_room', 'That room code does not open a room.');
  if (found.state === 'disabled') return fail(404, 'room_code_closed', 'That room code is closed.');
  const issued = await issueFresh(found.room.id);
  if (issued === null) return fail(503, 'code_exhausted', 'A room code could not be issued.');
  return ok({ ...roomBody(issued, issued.code ?? ''), previousCode: roomCode });
}

async function closeRoomCode(body: unknown): Promise<HandlerResult> {
  const roomCode = readCode(body);
  if (roomCode === null || !isRoomCode(roomCode)) return invalid('The room code is 6 characters from the room-code alphabet.');
  const found = await server.store.lookupCode(roomCode);
  if (found.state === 'unknown') return fail(404, 'unknown_room', 'That room code does not open a room.');
  if (found.state === 'disabled') return fail(404, 'room_code_closed', 'That room code is closed.');
  const room = await server.store.closeCode(found.room.id, server.now());
  return ok({ roomId: room.id, closed: true, updatedAt: room.updatedAt });
}

async function issueFresh(roomId: string): Promise<RoomRow | null> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateRoomCode(server.random);
    const existing = await server.store.lookupCode(code);
    if (existing.state !== 'unknown') continue;
    return server.store.issueCode(roomId, code, server.now());
  }
  return null;
}

function roomBody(room: RoomRow, roomCode: string): Record<string, unknown> {
  return {
    roomId: room.id,
    roomCode,
    updatedAt: room.updatedAt,
    createdAt: room.createdAt,
    expiresAt: room.expiresAt,
    document: room.document,
  };
}

function withCode(body: unknown, name: EndpointName): HandlerResult {
  const roomCode = readCode(body);
  if (roomCode === null || !isRoomCode(roomCode)) return invalid('The room code is 6 characters from the room-code alphabet.');
  return notImplemented(name);
}

function readCode(body: unknown): string | null {
  if (!isRecord(body) || typeof body.roomCode !== 'string') return null;
  return body.roomCode;
}

function readSave(body: unknown): SaveGameBody | null {
  if (!isRecord(body)) return null;
  if (typeof body.roomCode !== 'string' || !isRoomCode(body.roomCode)) return null;
  if (typeof body.updatedAt !== 'string' || body.updatedAt.trim() === '') return null;
  if (typeof body.document !== 'string') return null;
  if (body.role !== 'gm' && body.role !== 'player') return null;
  return { roomCode: body.roomCode, updatedAt: body.updatedAt, document: body.document, role: body.role };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function defaultServer(): Server {
  return { store: new MemoryRoomStore(), random: Math.random, now: () => new Date() };
}
