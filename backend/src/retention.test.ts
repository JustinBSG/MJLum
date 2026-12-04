import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';
import { createMailer, deletedMessage, sendGoogleSmtp, type RoomDeletedNotice, type SmtpSocket } from './mail.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };
const other = { userId: 'user-2', email: 'other@example.com' };

describe('retention', () => {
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
    const deleted = await handle(endpoints.deleteRoom, { roomCode: '222222' }, { gm });
    assert.equal(deleted.status, 200);
    assert.equal(record(deleted.body).mail, 'sent');
    assert.deepEqual(sent[0]?.notice.to, ['gm@example.com', 'other@example.com']);
    assert.equal(sent[0]?.notice.reason, 'manual');
    assert.match(deletedMessage('sender@example.com', sent[0]!.notice), /From: sender@example.com/);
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
      notice: { to: ['gm@example.com'], reason: 'expired', roomId: 'room-1' },
      open: async () => socket,
    });
    assert.equal(written.some((line) => line.startsWith('MAIL FROM:<sender@example.com>')), true);
    assert.equal(written.some((line) => line.includes('gm@example.com')), true);
  });
});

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
