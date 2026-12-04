import { rememberRoom } from './current-room.ts';
import type { ListedRoom } from './rooms.ts';

export const REOPEN_WINDOW_MS = 24 * 60 * 60 * 1000;

const STORAGE_KEY = 'mjlum.last-entered';

export type LastEntered = {
  userId: string;
  room: ListedRoom;
  enteredAt: string;
};

let memory: LastEntered | null = null;
let launchOpen = true;

export function shouldReopen(enteredAt: string, now: number): boolean {
  const elapsed = now - Date.parse(enteredAt);
  return !Number.isNaN(elapsed) && elapsed >= 0 && elapsed <= REOPEN_WINDOW_MS;
}

export function noteEntered(userId: string, room: ListedRoom, now: number): void {
  memory = { userId, room, enteredAt: new Date(now).toISOString() };
  bucket()?.setItem(STORAGE_KEY, JSON.stringify(memory));
}

export function enterRoom(userId: string, room: ListedRoom, now: number = Date.now()): void {
  rememberRoom(room);
  noteEntered(userId, room, now);
}

/** The previously open room, when this signed-in visit is still inside 24 hours. */
export function roomToReopen(userId: string, now: number): ListedRoom | null {
  const last = readLast(userId);
  if (!last || !shouldReopen(last.enteredAt, now)) return null;
  return last.room;
}

/** A visit already inside the room is not checked again. */
export function claimLaunchReopen(): boolean {
  if (!launchOpen) return false;
  launchOpen = false;
  return true;
}

export function resetReopen(): void {
  memory = null;
  launchOpen = true;
  bucket()?.removeItem(STORAGE_KEY);
}

function readLast(userId: string): LastEntered | null {
  const raw = bucket()?.getItem(STORAGE_KEY);
  if (raw) {
    try {
      memory = JSON.parse(raw) as LastEntered;
    } catch {
      memory = null;
    }
  }
  if (!memory || memory.userId !== userId || !memory.room || typeof memory.enteredAt !== 'string') return null;
  return memory;
}

function bucket(): { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void } | null {
  const storage = (globalThis as { localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void } }).localStorage;
  return storage ?? null;
}
