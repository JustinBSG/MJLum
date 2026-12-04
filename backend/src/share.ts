const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** Generate 32 independent, unbiased characters using the server CSPRNG. */
export function shareToken(): string {
  let token = '';
  const limit = 256 - (256 % ALPHABET.length);
  while (token.length < 32) {
    const bytes = crypto.getRandomValues(new Uint8Array(64));
    for (const byte of bytes) {
      if (byte >= limit) continue;
      token += ALPHABET[byte % ALPHABET.length];
      if (token.length === 32) break;
    }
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
