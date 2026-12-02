import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from './contract.ts';

/** Six characters from the room-code alphabet. `random` returns a value in [0, 1). */
export function generateRoomCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    const unit = Math.min(Math.max(random(), 0), 0.999999999999);
    const index = Math.floor(unit * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[index] ?? ROOM_CODE_ALPHABET[0];
  }
  return code;
}
