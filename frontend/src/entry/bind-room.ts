import { createRoomClient } from '../api.ts';
import { bindCloudRoom, boundRoom, notifyBinding } from '../cloud-binding.ts';
import { createCloudRepositories, type CloudDocument } from '../cloud-room.ts';
import { currentAccount } from './account.ts';
import { currentRoom, rememberRoom, forgetRoom } from './current-room.ts';
import { adoptMembers } from './room-data.ts';
import { createRealtimeTransport } from '../live.ts';
import { readPublicConfig } from './public-config.ts';

/** Load the open room's document into the scorekeeper. A missing room keeps the in-memory stand-in. */
export async function bindScorekeeper(): Promise<void> {
  const room = currentRoom();
  const account = currentAccount();
  const config = readPublicConfig();
  if (!room || !account || !config) throw new Error('請先進入牌局室。');
  const client = createRoomClient(config, undefined, { accessToken: account.accessToken, role: room.role });
  const result = await client.readRoom(room.roomId);
  if (currentRoom()?.roomId !== room.roomId || currentAccount()?.accessToken !== account.accessToken) return;
  if ([401, 403, 404].includes(result.status)) { forgetRoom(); throw new Error('你已不在此牌局室，請返回列表。'); }
  if (result.status !== 200 || !isRecord(result.body)) throw new Error('未能開啟牌局室，請返回列表或重試。');
  adoptRoomSnapshot(result.body);
  const members = await client.listMembers(room.roomId);
  if (currentRoom()?.roomId === room.roomId && members.status === 200) adoptMembers(members.body);
}

export function adoptRoomSnapshot(body: Record<string, unknown>): void {
  const room = currentRoom(); const account = currentAccount(); const config = readPublicConfig();
  if (!room || !account || !config || (typeof body.roomId === 'string' && body.roomId !== room.roomId)) return;
  const updatedAt = body.updatedAt;
  const document = body.document;
  if (typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt)) || !isCloudDocument(document)) {
    throw new Error('牌局室資料無法讀取。');
  }
  if (currentRoom()?.roomId !== room.roomId || currentAccount()?.accessToken !== account.accessToken) return;
  const active = boundRoom();
  const bound = active?.roomId === room.roomId ? active : null;
  const keptVersion = bound?.roomVersion?.();
  if (keptVersion && Date.parse(updatedAt) < Date.parse(keptVersion)) return;
  const role = body.role === 'gm' || body.role === 'player' ? body.role : room.role;
  const roomCode = typeof body.roomCode === 'string' && body.roomCode !== '' ? body.roomCode : null;
  const shareToken = typeof body.shareToken === 'string' ? body.shareToken : null;
  const client = createRoomClient(config, undefined, { accessToken: account.accessToken, role });
  rememberRoom({ ...room, role, roomCode, shareToken });
  if (bound?.role === role) {
    if (bound.adoptLive?.(updatedAt, document)) notifyBinding();
    return;
  }
  const repositories = createCloudRepositories({
    client,
    roomId: room.roomId,
    roomCode: roomCode ?? '',
    role,
    initial: { updatedAt, document },
    onConflictUpdate: () => {
      if (boundRoom()?.sessions === repositories.sessions) notifyBinding();
    },
  });
  bindCloudRoom({ ...repositories, roomId: room.roomId, role });
}

/** Reauthorize reads after notifications and periodically after missed events. */
export function startRoomSync(): () => void {
  const room = currentRoom(); const account = currentAccount(); const config = readPublicConfig();
  if (!room || !account || !config) return () => {};
  let active = true; let busy = false;
  const refresh = () => {
    if (!active || busy || currentRoom()?.roomId !== room.roomId) return;
    busy = true;
    void bindScorekeeper().catch(() => undefined).finally(() => { busy = false; });
  };
  const timer = setInterval(refresh, 2000);
  let stop = () => {};
  try { stop = createRealtimeTransport({ ...config, accessToken: account.accessToken }).subscribe(`room:${room.roomId}`, refresh); }
  catch { /* The authorized periodic read also recovers missed/disconnected events. */ }
  return () => { active = false; clearInterval(timer); stop(); };
}

function isCloudDocument(value: unknown): value is CloudDocument {
  if (!isRecord(value) || !Array.isArray(value.archived) || !isRecord(value.rules)) return false;
  return Array.isArray(value.rules.saved) && 'open' in value && 'active' in value.rules && 'dice' in value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
