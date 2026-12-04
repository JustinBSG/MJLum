import type { ListedRoom } from './rooms.ts';
import { bindCloudRoom } from '../cloud-binding.ts';
import { resetReopen } from './reopen.ts';
import { adoptMembers, adoptDice } from './room-data.ts';

let open: ListedRoom | null = null;
const listeners = new Set<() => void>();
export function subscribeRoom(listener: () => void): () => void {
  listeners.add(listener); return () => { listeners.delete(listener); };
}

export function rememberRoom(room: ListedRoom): void {
  if (open && open.roomId === room.roomId && open.role === room.role && open.roomCode === room.roomCode && open.roomName === room.roomName && open.shareToken === room.shareToken) return;
  if (open?.roomId !== room.roomId) bindCloudRoom(null);
  open = room;
  listeners.forEach((listener) => listener());
}

export function currentRoom(): ListedRoom | null {
  return open;
}

export function forgetRoom(): void {
  open = null;
  resetReopen();
  adoptMembers({ members: [] }); adoptDice(null);
  bindCloudRoom(null);
  listeners.forEach((listener) => listener());
}

/** GM-only settings stay visible. A player cannot use them. */
export function gmControlsDisabled(role: 'gm' | 'player'): boolean {
  return role !== 'gm';
}
