import type { RoomDocument } from './room.ts';

export type LiveEvent = {
  roomId?: string;
  roomCode: string;
  updatedAt: string;
  document: RoomDocument;
  dice: unknown;
};

export type LiveHub = {
  publish(event: LiveEvent): void;
  subscribe(roomCode: string, listener: (event: LiveEvent) => void): () => void;
};

export class MemoryLive implements LiveHub {
  private readonly listeners = new Map<string, Set<(event: LiveEvent) => void>>();

  publish(event: LiveEvent): void {
    for (const listener of this.listeners.get(event.roomCode) ?? []) listener(event);
  }

  subscribe(roomCode: string, listener: (event: LiveEvent) => void): () => void {
    const set = this.listeners.get(roomCode) ?? new Set<(event: LiveEvent) => void>();
    set.add(listener);
    this.listeners.set(roomCode, set);
    return () => set.delete(listener);
  }
}

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number }>;

/** Broadcast on the Supabase Realtime channel `room:<code>`. The service-role key stays on the server. */
export async function broadcastRoom(options: {
  url: string;
  serviceRoleKey: string;
  event: LiveEvent;
  fetchImpl: FetchLike;
}): Promise<void> {
  const response = await options.fetchImpl(`${options.url.replace(/\/$/, '')}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers: {
      apikey: options.serviceRoleKey,
      authorization: `Bearer ${options.serviceRoleKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      // Only invalidation hints travel over Realtime. Read protected state through
      // read-room again, so an already-connected removed member receives no data.
      messages: [{ topic: `room:${options.event.roomId ?? options.event.roomCode}`, private: true, event: 'room', payload: { roomId: options.event.roomId, updatedAt: options.event.updatedAt } }],
    }),
  });
  if (!response.ok) throw new Error(`Live update returned ${response.status}.`);
}
