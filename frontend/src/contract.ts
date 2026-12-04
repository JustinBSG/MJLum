/** Wire names shared with `backend/src/contract.ts`. Keep the two lists the same. */

export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 6;

export const endpoints = {
  checkRoomCode: 'check-room-code',
  listRooms: 'list-rooms',
  generateRoomCode: 'generate-room-code',
  closeRoomCode: 'close-room-code',
  saveGame: 'save-game',
  deleteRoom: 'delete-room',
  expireRooms: 'expire-rooms',
  renameAccount: 'rename-account',
  deleteAccount: 'delete-account',
  listMembers: 'list-members',
  leaveRoom: 'leave-room',
  setMemberRole: 'set-member-role',
  kickMember: 'kick-member',
  clearHistory: 'clear-history',
  readRoom: 'read-room',
} as const;

export type EndpointName = (typeof endpoints)[keyof typeof endpoints];

export const loginMethods = ['google', 'email-code'] as const;
export type LoginMethod = (typeof loginMethods)[number];

export const roles = ['gm', 'player'] as const;
export type Role = (typeof roles)[number];

export function isRoomCode(value: string): boolean {
  if (value.length !== ROOM_CODE_LENGTH) return false;
  return [...value].every((character) => ROOM_CODE_ALPHABET.includes(character));
}

export function canWrite(role: Role): boolean {
  return role === 'gm';
}
