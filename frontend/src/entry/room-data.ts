export type RoomMember = { userId: string; name: string; role: 'gm' | 'player'; leftAt: string | null };
let members: RoomMember[] = [];
let dice: unknown = null;
export function roomDice(): unknown { return dice; }
export function adoptDice(next: unknown): void { dice = next; }
const listeners = new Set<() => void>();
export function roomMembers(): RoomMember[] { return members; }
export function subscribeMembers(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function adoptMembers(body: unknown): void {
  if (typeof body !== 'object' || body === null || !('members' in body) || !Array.isArray(body.members)) return;
  const next = body.members.filter((m): m is RoomMember => typeof m === 'object' && m !== null && typeof m.userId === 'string' && typeof m.name === 'string' && (m.role === 'gm' || m.role === 'player'));
  if (JSON.stringify(next) === JSON.stringify(members)) return;
  members = next; listeners.forEach((listener) => listener());
}
