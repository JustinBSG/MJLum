export function stayLabel(left: boolean): '已離開' | '未離開' {
  return left ? '已離開' : '未離開';
}

export function leftMemberIds(body: unknown): Set<string> {
  if (typeof body !== 'object' || body === null || !('members' in body) || !Array.isArray(body.members)) return new Set();
  const names = new Set<string>();
  for (const member of body.members) {
    if (typeof member !== 'object' || member === null) continue;
    const row = member as Record<string, unknown>;
    if (typeof row.userId !== 'string' || row.userId === '') continue;
    if (typeof row.leftAt === 'string') names.add(row.userId);
  }
  return names;
}
