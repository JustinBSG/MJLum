import type { RoomClient } from './api.ts';
import { liveChannel } from './api.ts';
import { boundRoom } from './cloud-binding.ts';
import type { DiceRoll } from './session/dice.ts';

export type LiveEvent = {
  roomCode: string;
  updatedAt: string;
  document: unknown;
  dice: unknown;
};

export type LiveTransport = {
  subscribe(channel: string, listener: (event: LiveEvent) => void): () => void;
};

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
