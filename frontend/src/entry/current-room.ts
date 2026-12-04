import type { ListedRoom } from './rooms.ts';

let open: ListedRoom | null = null;

export function rememberRoom(room: ListedRoom): void {
  open = room;
}

export function currentRoom(): ListedRoom | null {
  return open;
}

export function forgetRoom(): void {
  open = null;
}

/** GM-only settings stay visible. A player cannot use them. */
export function gmControlsDisabled(role: 'gm' | 'player'): boolean {
  return role !== 'gm';
}
