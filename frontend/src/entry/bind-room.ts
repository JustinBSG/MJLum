import { createRoomClient } from '../api.ts';
import { bindCloudRoom } from '../cloud-binding.ts';
import { createCloudRepositories, type CloudDocument } from '../cloud-room.ts';
import { currentAccount } from './account.ts';
import { currentRoom } from './current-room.ts';
import { readPublicConfig } from './public-config.ts';

/** Load the open room's document into the scorekeeper. A missing room keeps the in-memory stand-in. */
export async function bindScorekeeper(): Promise<void> {
  const room = currentRoom();
  const account = currentAccount();
  const config = readPublicConfig();
  if (!room || !account || !config) return;
  const client = createRoomClient(config, undefined, { accessToken: account.accessToken, role: room.role });
  const result = await client.readRoom(room.roomId);
  if (result.status !== 200 || !isRecord(result.body)) return;
  const updatedAt = result.body.updatedAt;
  const document = result.body.document;
  if (typeof updatedAt !== 'string' || !isCloudDocument(document)) return;
  bindCloudRoom(createCloudRepositories({
    client,
    roomId: room.roomId,
    roomCode: room.roomCode ?? '',
    role: room.role,
    initial: { updatedAt, document },
  }));
}

function isCloudDocument(value: unknown): value is CloudDocument {
  if (!isRecord(value) || !Array.isArray(value.archived) || !isRecord(value.rules)) return false;
  return Array.isArray(value.rules.saved) && 'open' in value && 'active' in value.rules && 'dice' in value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
