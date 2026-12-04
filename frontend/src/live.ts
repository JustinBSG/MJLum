import type { RoomClient } from './api.ts';
import { liveChannel } from './api.ts';
import { boundRoom } from './cloud-binding.ts';
import type { PublicConfig } from './config.ts';
import type { DiceRoll } from './session/dice.ts';

export type LiveEvent = {
  roomId?: string;
  roomCode: string;
  updatedAt: string;
  document: unknown;
  dice: unknown;
};

export type LiveTransport = {
  subscribe(channel: string, listener: (event: LiveEvent) => void): () => void;
};

export type LiveSocket = {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((message: { data: string }) => void) | null;
  onclose?: (() => void) | null;
};

/** Join the same `room:<code>` topic the server broadcasts on. */
export function createRealtimeTransport(options: {
  url: string;
  anonKey: string;
  open?: (url: string) => LiveSocket;
  accessToken?: string;
}): LiveTransport {
  return {
    subscribe(channel, listener) {
      let stopped = false;
      let opened = false;
      let retry: ReturnType<typeof setTimeout> | null = null;
      let socket: LiveSocket;
      const connect = () => {
      if (stopped) return;
      socket = (options.open ?? openBrowserSocket)(realtimeSocketUrl(options));
      socket.onopen = () => {
        opened = true;
        socket.send(JSON.stringify({
          topic: `realtime:${channel}`,
          event: 'phx_join',
          payload: { access_token: options.accessToken, config: { private: true, broadcast: { ack: false, self: false }, presence: { enabled: false } } },
          ref: '1',
          join_ref: '1',
        }));
      };
      socket.onclose = () => {
        opened = false;
        if (!stopped) retry = setTimeout(connect, 2000);
      };
      socket.onmessage = (message) => {
        try {
          const data = JSON.parse(String(message.data)) as { topic?: string; event?: string; payload?: { event?: string; payload?: LiveEvent } };
          if (data.event !== 'broadcast' || data.topic !== `realtime:${channel}` || data.payload?.event !== 'room' || !data.payload.payload) return;
          listener(data.payload.payload);
        } catch { /* Ignore malformed/unrelated wire frames. */ }
      };
      };
      connect();
      const beat = setInterval(() => {
        if (!opened) return;
        try { socket.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: '2' })); }
        catch { opened = false; socket.close(); }
      }, 25000);
      return () => {
        stopped = true;
        if (retry) clearTimeout(retry);
        clearInterval(beat);
        socket.close();
      };
    },
  };
}

export function realtimeTransport(config: PublicConfig): LiveTransport {
  return createRealtimeTransport(config);
}

function realtimeSocketUrl(options: { url: string; anonKey: string }): string {
  const base = options.url.replace(/\/$/, '').replace(/^http/, 'ws');
  return `${base}/realtime/v1/websocket?apikey=${encodeURIComponent(options.anonKey)}&vsn=1.0.0`;
}

function openBrowserSocket(url: string): LiveSocket {
  const Socket = (globalThis as { WebSocket?: new (url: string) => LiveSocket }).WebSocket;
  if (!Socket) throw new Error('This browser has no live connection.');
  return new Socket(url);
}

/** Check the room code, then subscribe. A failed check does not open the channel. */
export async function subscribeLive(
  client: RoomClient,
  roomCode: string,
  transport: LiveTransport,
  listener: (event: LiveEvent) => void,
): Promise<() => void> {
  const checked = await client.checkRoomCode(roomCode);
  if (checked.status !== 200) throw new Error('A live update needs the current room code.');
  return transport.subscribe(liveChannel(roomCode), listener);
}

let diceListener: ((roll: DiceRoll) => void) | null = null;

export function onDiceRoll(listener: ((roll: DiceRoll) => void) | null): void {
  diceListener = listener;
}

export function reportDiceRoll(roll: DiceRoll): void {
  diceListener?.(roll);
  void boundRoom()?.recordDice?.(roll).catch(() => undefined);
}
