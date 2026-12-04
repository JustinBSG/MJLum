import assert from 'node:assert/strict';
import { it } from 'node:test';
import { outboxMailer } from './outbox.ts';
import type { RoomDeletedNotice } from './mail.ts';

it('keeps failed mail queued and retries without resending a recorded success', async () => {
  const rows = new Map<string, { notice: RoomDeletedNotice; sent_at?: string; attempts?: number }>();
  let deliveries = 0;
  const transport = outboxMailer('https://example.invalid', 'server-only', {
    sendRoomDeleted: async () => { deliveries++; if (deliveries === 1) throw new Error('SMTP down'); return { sent: true }; },
  }, async (input, init) => {
    const url = new URL(String(input));
    const key = url.searchParams.get('event_key')?.slice(3);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (init?.method === 'POST' && !rows.has(body.event_key)) rows.set(body.event_key, { notice: body.notice });
    if (init?.method === 'PATCH' && key) Object.assign(rows.get(key)!, body);
    const result = [...rows.entries()].filter(([id, row]) => (!key || id === key) && (!url.searchParams.has('sent_at') || !row.sent_at)).map(([, row]) => row);
    return new Response(JSON.stringify(result), { status: 200 });
  });
  const notice: RoomDeletedNotice = { eventKey: 'room:manual:1', to: ['test@example.invalid'], roomId: 'room', roomName: 'Room', reason: 'manual' };
  assert.deepEqual(await transport.sendRoomDeleted(notice), { sent: false, reason: 'delivery_failed' });
  assert.equal(rows.size, 1);
  await transport.flushPending!();
  assert.equal(deliveries, 2);
  assert.ok(rows.get(notice.eventKey!)!.sent_at);
  await transport.sendRoomDeleted(notice);
  assert.equal(deliveries, 2);
});
