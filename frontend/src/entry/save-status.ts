import { SaveConflict } from '../cloud-room.ts';

export const SAVING_RECORD = '正在儲存紀錄…';
export const OFFLINE_RECORD = '網絡環境欠佳，請留意。連線恢復前，未能推送紀錄更新。';
export const SAVED_RECORD = '紀錄已成功更新。';

/** A conflict keeps the server game. Any other failure is a lost connection, and the edit is not a draft. */
export function cloudSaveFailure(error: unknown): 'conflict' | 'offline' {
  return error instanceof SaveConflict ? 'conflict' : 'offline';
}
