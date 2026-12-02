import { canWrite, endpoints, isRoomCode, type EndpointName, type Role } from './contract.ts';
import { invalid, notImplemented, type HandlerResult } from './http.ts';

export type SaveGameBody = {
  roomCode: string;
  updatedAt: string;
  document: string;
  role: Role;
};

const handlers: Record<EndpointName, (body: unknown) => HandlerResult> = {
  [endpoints.checkRoomCode]: (body) => withCode(body, endpoints.checkRoomCode),
  [endpoints.generateRoomCode]: (body) => withCode(body, endpoints.generateRoomCode),
  [endpoints.closeRoomCode]: (body) => withCode(body, endpoints.closeRoomCode),
  [endpoints.saveGame](body) {
    const save = readSave(body);
    if (save === null) return invalid('A save needs the room code, updated_at, the game document, and the GM role.');
    if (!canWrite(save.role)) return invalid('A player cannot write.');
    return notImplemented(endpoints.saveGame);
  },
  [endpoints.deleteRoom]: (body) => withCode(body, endpoints.deleteRoom),
  [endpoints.expireRooms]: () => notImplemented(endpoints.expireRooms),
};

export function handle(endpoint: string, body: unknown): HandlerResult {
  const handler = handlers[endpoint as EndpointName];
  if (handler === undefined) return invalid('Unknown endpoint.');
  return handler(body);
}

export function endpointNames(): EndpointName[] {
  return Object.keys(handlers) as EndpointName[];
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
