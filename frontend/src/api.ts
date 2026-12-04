import { publicConfig, type PublicConfig } from './config.ts';

import { endpoints, isRoomCode, type EndpointName } from './contract.ts';
import { runMutation } from './entry/mutations.ts';
export type { PublicConfig };

export type FetchLike = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string },
) => Promise<{ status: number; json: () => Promise<unknown> }>;

export type RoomCall = { status: number; body: unknown };

export type RoomClient = {
  checkRoomCode(roomCode: string): Promise<RoomCall>;
  createRoom(name: string): Promise<RoomCall>;
  listRooms(): Promise<RoomCall>;
  joinByShare(token: string): Promise<RoomCall>;
  renameAccount(name: string): Promise<RoomCall>;
  deleteAccount(): Promise<RoomCall>;
  listMembers(roomId: string): Promise<RoomCall>;
  leaveRoom(roomId: string): Promise<RoomCall>;
  setMemberRole(roomId: string, userId: string, role: 'gm' | 'player'): Promise<RoomCall>;
  kickMember(roomId: string, userId: string, confirm: boolean): Promise<RoomCall>;
  clearHistory(roomId: string): Promise<RoomCall>;
  readRoom(roomId: string): Promise<RoomCall>;
  issueRoomCode(roomId: string): Promise<RoomCall>;
  deleteRoomById(roomId: string): Promise<RoomCall>;
  generateRoomCode(roomCode: string): Promise<RoomCall>;
  closeRoomCode(roomCode: string): Promise<RoomCall>;
  saveGame(body: { roomId?: string; roomCode: string; updatedAt: string; document: string }): Promise<RoomCall>;
  deleteRoom(roomCode: string): Promise<RoomCall>;
};

export function createRoomClient(
  config: PublicConfig,
  fetchImpl: FetchLike = defaultFetch,
  auth: { accessToken?: string; role?: 'gm' | 'player' } = {},
): RoomClient {
  const bearer = auth.accessToken ?? config.anonKey;
  async function post(endpoint: EndpointName, body: unknown): Promise<RoomCall> {
    const request = async () => {
    const response = await fetchImpl(`${config.url}/functions/v1/${endpoint}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: config.anonKey,
        authorization: `Bearer ${bearer}`,
      },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
    };
    if ([endpoints.checkRoomCode, endpoints.listRooms, endpoints.listMembers, endpoints.readRoom].some((read) => read === endpoint)) return request();
    return runMutation(request);
  }

  return {
    checkRoomCode(roomCode) {
      assertCode(roomCode);
      return post(endpoints.checkRoomCode, { roomCode, role: auth.role ?? 'player' });
    },
    createRoom(name) {
      return post(endpoints.generateRoomCode, { create: true, name });
    },
    listRooms() {
      return post(endpoints.listRooms, {});
    },
    joinByShare(token) {
      return post(endpoints.checkRoomCode, { shareToken: token, role: auth.role ?? 'player' });
    },
    renameAccount(name) {
      return post(endpoints.renameAccount, { name });
    },
    deleteAccount() {
      return post(endpoints.deleteAccount, {});
    },
    listMembers(roomId) {
      return post(endpoints.listMembers, { roomId });
    },
    leaveRoom(roomId) {
      return post(endpoints.leaveRoom, { roomId });
    },
    setMemberRole(roomId, userId, role) {
      return post(endpoints.setMemberRole, { roomId, userId, role });
    },
    kickMember(roomId, userId, confirm) {
      return post(endpoints.kickMember, { roomId, userId, confirm });
    },
    clearHistory(roomId) {
      return post(endpoints.clearHistory, { roomId });
    },
    readRoom(roomId) {
      return post(endpoints.readRoom, { roomId });
    },
    issueRoomCode(roomId) {
      return post(endpoints.generateRoomCode, { roomId });
    },
    deleteRoomById(roomId) {
      return post(endpoints.deleteRoom, { roomId });
    },
    generateRoomCode(roomCode) {
      assertCode(roomCode);
      return post(endpoints.generateRoomCode, { roomCode });
    },
    closeRoomCode(roomCode) {
      assertCode(roomCode);
      return post(endpoints.closeRoomCode, { roomCode });
    },
    saveGame(body) {
      if (!body.roomId) assertCode(body.roomCode);
      return post(endpoints.saveGame, { ...body, role: auth.role ?? 'gm' });
    },
    deleteRoom(roomCode) {
      assertCode(roomCode);
      return post(endpoints.deleteRoom, { roomCode });
    },
  };
}

export function liveChannel(roomCode: string): string {
  if (!isRoomCode(roomCode)) throw new Error('A live update needs the current room code.');
  return `room:${roomCode}`;
}

function assertCode(roomCode: string): void {
  if (!isRoomCode(roomCode)) throw new Error('The room code is 6 characters from the room-code alphabet.');
}

function defaultFetch(url: string, init: { method: 'POST'; headers: Record<string, string>; body: string }) {
  return fetch(url, init);
}

export { publicConfig };
