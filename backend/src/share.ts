const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** A long token derived from the room. It is not the 6-character room code. */
export function shareToken(seed: string): string {
  let hash = 2166136261;
  for (const character of seed) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  let token = '';
  for (let index = 0; index < 32; index += 1) {
    hash = Math.imul(hash ^ index, 16777619);
    token += ALPHABET[Math.abs(hash) % ALPHABET.length];
  }
  return token;
}

export function isShareToken(value: string): boolean {
  if (value.length !== 32) return false;
  return [...value].every((character) => ALPHABET.includes(character));
}

export function shareLink(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/join/${token}`;
}
