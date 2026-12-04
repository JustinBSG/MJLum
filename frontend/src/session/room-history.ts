/** This room's sessions: the open game first, then past games newest first. */

export function roomHistory<T extends { id: string; startedAt: string }>(open: T | null, archived: T[]): T[] {
  const past = archived
    .filter((session) => session.id !== open?.id)
    .sort((left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt));
  return open ? [open, ...past] : past;
}
