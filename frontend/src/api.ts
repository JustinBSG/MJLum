import { publicConfig, type PublicConfig } from './config.ts';

export type { PublicConfig };
import { endpoints, isRoomCode, type EndpointName } from './contract.ts';

export type FetchLike = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string },
) => Promise<{ status: number; json: () => Promise<unknown> }>;

export type RoomClient = {
  checkRoomCode(roomCode: string): Promise<unknown>;
  createRoom(): Promise<unknown>;
  generateRoomCode(roomCode: string): Promise<unknown>;
  closeRoomCode(roomCode: string): Promise<unknown>;
  saveGame(body: { roomCode: string; updatedAt: string; document: string }): Promise<unknown>;
  deleteRoom(roomCode: string): Promise<unknown>;
};

export function createRoomClient(config: PublicConfig, fetchImpl: FetchLike = defaultFetch): RoomClient {
  async function post(endpoint: EndpointName, body: unknown): Promise<unknown> {
    const response = await fetchImpl(`${config.url}/functions/v1/${endpoint}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: config.anonKey,
        authorization: `Bearer ${config.anonKey}`,
      },
      body: JSON.stringify(body),
    });
    return response.json();
  }

  return {
    checkRoomCode(roomCode) {
      assertCode(roomCode);
      return post(endpoints.checkRoomCode, { roomCode });
    },
    createRoom() {
      return post(endpoints.generateRoomCode, { create: true });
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
      assertCode(body.roomCode);
      return post(endpoints.saveGame, body);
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
