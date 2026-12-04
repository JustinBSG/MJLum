export type MutationState = { phase: 'idle' | 'saving' | 'success' | 'error'; message: string };
let state: MutationState = { phase: 'idle', message: '' };
const listeners = new Set<() => void>();
export function mutationState(): MutationState { return state; }
export function subscribeMutations(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
function set(next: MutationState): void { state = next; listeners.forEach((listener) => listener()); }
export function dismissMutation(): void { if (state.phase !== 'saving') set({ phase: 'idle', message: '' }); }
export function reportMutationError(error: unknown): void {
  if (state.phase !== 'saving') publishMutationError(error);
}

function publishMutationError(error: unknown): void {
  const message = error instanceof Error && error.name === 'SaveConflict'
    ? '牌局已由另一位 GM 更新。已保留先儲存的紀錄，請重新輸入。'
    : error instanceof Error && /player cannot write|permission|權限/.test(error.message)
      ? '玩家不能更改牌局紀錄。'
      : '網絡環境欠佳，請留意。連線恢復前，未能推送紀錄更新。';
  set({ phase: 'error', message });
}
export async function runMutation<T extends { status: number; body: unknown }>(action: () => Promise<T>): Promise<T> {
  if (state.phase === 'saving') throw new Error('A record is already saving.');
  set({ phase: 'saving', message: '正在儲存紀錄…' });
  try {
    const result = await action();
    if (result.status >= 400) {
      set({ phase: 'error', message: result.status === 409
        ? '牌局或設定已更改。已保留伺服器紀錄，請重新讀取後再試。'
        : result.status === 403 ? '你沒有此操作的權限。' : '未能更新紀錄，請重新讀取後再試。' });
    } else set({ phase: 'success', message: '紀錄已成功更新。' });
    return result;
  } catch (error) { publishMutationError(error); throw error; }
}
