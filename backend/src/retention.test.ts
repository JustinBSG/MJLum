import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';
import { createMailer, deletedMessage as rawDeletedMessage, sendGoogleSmtp, type RoomDeletedNotice, type SmtpSocket } from './mail.ts';
import { emptyDocument } from './room.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };
const other = { userId: 'user-2', email: 'other@example.com' };
const player = { userId: 'user-3', email: 'player@example.com' };

describe('retention', () => {
  it('does not send a deleted-game notice when an archived game is resumed', async () => {
    resetServer(); const notices: RoomDeletedNotice[] = [];
    configureServer({ random: () => 0, mailer: { sendRoomDeleted: async (notice) => { notices.push(notice); return { sent: true }; } } });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: 'Room' }, { gm });
    const archived = { ...emptyDocument(), archived: [{ id: 'past' }] };
    const first = await handle(endpoints.saveGame, { roomCode: '222222', role: 'gm', updatedAt: record(created.body).updatedAt, document: JSON.stringify(archived) }, { gm });
    const resumed = await handle(endpoints.saveGame, { roomCode: '222222', role: 'gm', updatedAt: record(first.body).updatedAt, document: JSON.stringify({ ...emptyDocument(), open: { id: 'past' } }) }, { gm });
    assert.equal(resumed.status, 200); assert.equal(notices.length, 0);
  });
  it('deletes the room on a GM click and emails every GM', async () => {
    const sent: { from: string; notice: RoomDeletedNotice }[] = [];
    resetServer();
    configureServer({
      random: () => 0,
      now: () => new Date('2026-12-02T01:00:00.000Z'),
      mailer: createMailer({ GM_MAIL_FROM: 'sender@example.com', GM_MAIL_APP_PASSWORD: 'app-password' }, async (from, notice) => {
        sent.push({ from, notice });
      }),
    });
    await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    await handle(endpoints.checkRoomCode, { roomCode: '222222' }, { gm: other });
    await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '阿強' }, { gm: player });
    const deleted = await handle(endpoints.deleteRoom, { roomCode: '222222' }, { gm });
    assert.equal(deleted.status, 200);
    assert.equal(record(deleted.body).mail, 'sent');
    assert.deepEqual(sent[0]?.notice.to, ['gm@example.com', 'other@example.com', 'player@example.com']);
    assert.equal(sent[0]?.notice.reason, 'manual');
    const message = deletedMessage('sender@example.com', sent[0]!.notice);
    assert.match(message, /From: sender@example.com/);
    assert.match(message, /Subject: 麻雀諗：牌局室已被刪除/);
    assert.match(message, /牌局室「星期五」已被刪除/);
    const gone = await handle(endpoints.checkRoomCode, { roomCode: '222222' });
    assert.equal(errorCode(gone.body), 'unknown_room');
  });

  it('deletes an expired room and does not delete a younger one', async () => {
    const sent: RoomDeletedNotice[] = [];
    resetServer();
    configureServer({
      random: () => 0,
      now: () => new Date('2026-12-02T01:00:00.000Z'),
      mailer: createMailer({ GM_MAIL_FROM: 'sender@example.com', GM_MAIL_APP_PASSWORD: 'app-password' }, async (_from, notice) => {
        sent.push(notice);
      }),
    });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const expiresAt = text(record(created.body).expiresAt);
    const early = await handle(endpoints.expireRooms, {}, { cronAuthorized: true });
    assert.deepEqual(record(early.body).expired, []);
    configureServer({ now: () => new Date(expiresAt) });
    const expired = await handle(endpoints.expireRooms, {}, { cronAuthorized: true });
    const rows = record(expired.body).expired as { roomId: string; mail: string }[];
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.mail, 'sent');
    assert.equal(sent[0]?.reason, 'expired');
    assert.match(deletedMessage('sender@example.com', sent[0]!), /Subject: 麻雀諗：牌局室已因滿一年而刪除/);
    assert.match(deletedMessage('sender@example.com', sent[0]!), /牌局室「星期五」已存放滿一年/);
    const refused = await handle(endpoints.expireRooms, {});
    assert.equal(errorCode(refused.body), 'cron_unprovisioned');
  });

  it('still deletes when the Google sender address is not recorded', async () => {
    resetServer();
    configureServer({ random: () => 0, now: () => new Date('2026-12-02T01:00:00.000Z'), mailer: createMailer({}) });
    await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const deleted = await handle(endpoints.deleteRoom, { roomCode: '222222' }, { gm });
    assert.equal(record(deleted.body).deleted, true);
    assert.equal(record(deleted.body).mail, 'sender_unprovisioned');
    const source = readFileSync(new URL('./mail.ts', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  });

  it('sends the room-deleted mail from the address it was given', async () => {
    const written: string[] = [];
    const replies = ['220 ready', '250 hello', '334 user', '334 pass', '235 ok', '250 from', '250 to', '354 data', '250 queued', '250 bye'];
    const socket: SmtpSocket = {
      async write(data) {
        written.push(data);
      },
      async read() {
        return replies.shift() ?? '999';
      },
      async close() {
        return undefined;
      },
    };
    await sendGoogleSmtp({
      from: 'sender@example.com',
      password: 'app-password',
      notice: { to: ['gm@example.com'], reason: 'expired', roomId: 'room-1', roomName: '星期五' },
      open: async () => socket,
    });
    assert.equal(written.some((line) => line.startsWith('MAIL FROM:<sender@example.com>')), true);
    assert.equal(written.some((line) => line.includes('gm@example.com')), true);
    assert.equal(written.some((line) => decodeMessage(line).includes('Subject: 麻雀諗：牌局室已因滿一年而刪除')), true);
  });

  it('emails the room when a past game is deleted or the history is cleared', async () => {
    const sent: RoomDeletedNotice[] = [];
    resetServer();
    configureServer({
      random: () => 0,
      now: () => new Date('2026-12-02T01:00:00.000Z'),
      mailer: createMailer({ GM_MAIL_FROM: 'sender@example.com', GM_MAIL_APP_PASSWORD: 'app-password' }, async (_from, notice) => {
        sent.push(notice);
      }),
    });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '阿強' }, { gm: player });
    const updatedAt = text(record(created.body).updatedAt);
    const roomId = text(record(created.body).roomId);
    const kept = await handle(
      endpoints.saveGame,
      { roomCode: '222222', updatedAt, document: JSON.stringify({ ...emptyDocument(), archived: [{ id: 'past' }] }), role: 'gm' },
      { gm },
    );
    const removed = await handle(
      endpoints.saveGame,
      { roomCode: '222222', updatedAt: text(record(kept.body).updatedAt), document: JSON.stringify(emptyDocument()), role: 'gm' },
      { gm },
    );
    assert.equal(removed.status, 200);
    assert.equal(sent[0]?.reason, 'past-game');
    assert.deepEqual(sent[0]?.to, ['gm@example.com', 'player@example.com']);
    assert.match(deletedMessage('sender@example.com', sent[0]!), /Subject: 麻雀諗：一場牌局紀錄已被刪除/);
    const cleared = await handle(endpoints.clearHistory, { roomId }, { gm });
    assert.equal(cleared.status, 200);
    assert.equal(sent[1]?.reason, 'history');
    assert.match(deletedMessage('sender@example.com', sent[1]!), /Subject: 麻雀諗：牌局室的牌局紀錄已被清除/);
    assert.match(deletedMessage('sender@example.com', sent[1]!), /牌局室「星期五」/);
  });
});

function deletedMessage(from: string, notice: RoomDeletedNotice): string {
  const raw = rawDeletedMessage(from, notice);
  assert.match(raw, /Content-Type: text\/plain; charset=UTF-8/);
  assert.equal([...raw].every((character) => character.charCodeAt(0) < 128), true);
  return decodeMessage(raw);
}
function decodeMessage(raw: string): string {
  const unfolded = raw.replace(/\r\n /g, '');
  const split = unfolded.indexOf('\r\n\r\n');
  const header = (split < 0 ? unfolded : unfolded.slice(0, split)).replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_word, encoded: string) => Buffer.from(encoded, 'base64').toString('utf8'));
  return split < 0 ? header : header + '\n' + Buffer.from(unfolded.slice(split + 4), 'base64').toString('utf8');
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw new Error('expected an object');
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('expected a string');
  return value;
}

function errorCode(body: unknown): string {
  return String(record(record(body).error).code);
}
