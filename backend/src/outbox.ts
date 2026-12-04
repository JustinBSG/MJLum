import type { Mailer, RoomDeletedNotice, MailResult } from './mail.ts';

/** Entries are also queued by database triggers in the mutation transaction. */
export function outboxMailer(url: string, serviceRoleKey: string, deliver: Mailer, fetchImpl: typeof fetch = fetch): Mailer {
  const base = url.replace(/\/$/, '') + '/rest/v1/room_notice_outbox';
  const headers = { apikey: serviceRoleKey, authorization: `Bearer ${serviceRoleKey}`, 'content-type': 'application/json' };
  async function request(path: string, method: string, body?: unknown) {
    const response = await fetchImpl(base + path, { method, headers: { ...headers, prefer: 'return=representation,resolution=ignore-duplicates' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!response.ok) throw new Error('Notice queue unavailable.');
    const data: unknown = response.status === 204 ? [] : await response.json();
    if (!Array.isArray(data)) throw new Error('Unreadable notice queue.');
    return data as { sent_at?: string | null; attempts?: number; notice?: RoomDeletedNotice }[];
  }
  async function send(notice: RoomDeletedNotice): Promise<MailResult> {
    if (!notice.eventKey) throw new Error('A notice requires a stable event key.');
    await request('', 'POST', { event_key: notice.eventKey, notice });
    const rows = await request(`?event_key=eq.${encodeURIComponent(notice.eventKey)}&select=sent_at,attempts`, 'GET');
    if (rows[0]?.sent_at) return { sent: true };
    try {
      if (notice.to.length === 0) { await request(`?event_key=eq.${encodeURIComponent(notice.eventKey)}`, 'PATCH', { sent_at: new Date().toISOString() }); return { sent: true }; }
      const result = await deliver.sendRoomDeleted(notice);
      await request(`?event_key=eq.${encodeURIComponent(notice.eventKey)}`, 'PATCH', {
        attempts: (rows[0]?.attempts ?? 0) + 1, ...(result.sent ? { sent_at: new Date().toISOString() } : {}),
      });
      return result;
    } catch {
      // The trigger-created record survives deletion and is retried by expire-rooms.
      return { sent: false, reason: 'delivery_failed' };
    }
  }
  return { sendRoomDeleted: send, async flushPending() {
    const rows = await request('?sent_at=is.null&order=created_at.asc&limit=25&select=notice', 'GET');
    for (const row of rows) if (row.notice) await send(row.notice);
  } };
}
