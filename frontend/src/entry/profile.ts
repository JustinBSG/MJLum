/** Account name and the default logo. A room does not ask for a separate account name. */

export function graphemes(value: string): string[] {
  return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)].map((part) => part.segment);
}

export function accountNameError(name: string): 'empty' | 'too-long' | null {
  const trimmed = name.trim();
  if (trimmed === '') return 'empty';
  if (graphemes(trimmed).length >= 20) return 'too-long';
  return null;
}

/** The first user-perceived character, including a multi-code-point emoji. */
export function defaultLogo(name: string): string {
  return graphemes(name.trim())[0] ?? '';
}

/** Seats use only the account name. */
export function seatName(account: { name: string }): string {
  return account.name.trim();
}
