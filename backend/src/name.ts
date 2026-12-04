/** Room name. Required, trimmed, no generated default, under 20 graphemes. */

export function graphemes(value: string): string[] {
  return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)].map((part) => part.segment);
}

export function roomNameError(name: string): 'empty' | 'too-long' | null {
  const trimmed = name.trim();
  if (trimmed === '') return 'empty';
  if (graphemes(trimmed).length >= 20) return 'too-long';
  return null;
}

export function roomName(name: string): string | null {
  if (roomNameError(name)) return null;
  return name.trim();
}
