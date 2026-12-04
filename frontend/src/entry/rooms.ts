export const CODE_UNAVAILABLE = '此房間碼已經不能使用。';

export function codeUnavailable(status: number, code: string): boolean {
  return status === 404 && (code === 'unknown_room' || code === 'room_code_closed');
}

export function errorCode(body: unknown): string {
  if (typeof body !== 'object' || body === null || !('error' in body)) return '';
  const error = body.error;
  if (typeof error !== 'object' || error === null || !('code' in error)) return '';
  return String(error.code);
}

export type ListedRoom = {
  roomId: string;
  roomName: string;
  roomCode: string | null;
  role: 'gm' | 'player';
  shareToken?: string | null;
};

export function openedRoom(body: unknown, fallbackRole: 'gm' | 'player'): ListedRoom | null {
  if (typeof body !== 'object' || body === null) return null;
  const row = body as Record<string, unknown>;
  if (typeof row.roomId !== 'string') return null;
  const role = row.role === 'gm' || row.role === 'player' ? row.role : fallbackRole;
  return {
    roomId: row.roomId,
    roomName: typeof row.roomName === 'string' ? row.roomName : '',
    roomCode: typeof row.roomCode === 'string' ? row.roomCode : null,
    role,
    ...(typeof row.shareToken === 'string' ? { shareToken: row.shareToken } : {}),
  };
}

export function listedRooms(body: unknown): ListedRoom[] {
  if (typeof body !== 'object' || body === null || !('rooms' in body) || !Array.isArray(body.rooms)) return [];
  return body.rooms.flatMap((room) => {
    if (typeof room !== 'object' || room === null) return [];
    const row = room as Record<string, unknown>;
    if (typeof row.roomId !== 'string' || typeof row.roomName !== 'string') return [];
    if (row.role !== 'gm' && row.role !== 'player') return [];
    return [{
      roomId: row.roomId,
      roomName: row.roomName,
      roomCode: typeof row.roomCode === 'string' ? row.roomCode : null,
      role: row.role,
    }];
  });
}
