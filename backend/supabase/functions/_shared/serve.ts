import { outboxMailer } from '../../../src/outbox.ts';
import { verifyAccessToken } from '../../../src/auth.ts';
import { configureServer, handle } from '../../../src/functions.ts';
import { createMailer, sendGoogleSmtp } from '../../../src/mail.ts';
import { broadcastRoom } from '../../../src/live.ts';
import { createPostgrestRoomStore } from '../../../src/store.ts';

/** Supabase Edge Function entry. The service-role key is read from the function env, never from the browser. */
export function serveEndpoint(name: string): void {
  const url = Deno.env.get('SUPABASE_URL')?.trim();
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  configureServer({
    deleteIdentity: async (userId) => {
      if (!url || !serviceRoleKey) throw new Error('Auth is not configured.');
      const response = await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE', headers: { apikey: serviceRoleKey, authorization: `Bearer ${serviceRoleKey}` },
      });
      if (!response.ok && response.status !== 404) throw new Error('Account deletion did not complete.');
    },
    ...(url && serviceRoleKey ? { store: createPostgrestRoomStore({ url, serviceRoleKey }) } : {}),
    mailer: outboxMailer(url ?? '', serviceRoleKey ?? '', createMailer(
      {
        GM_MAIL_FROM: Deno.env.get('GM_MAIL_FROM') ?? '',
        GM_MAIL_APP_PASSWORD: Deno.env.get('GM_MAIL_APP_PASSWORD') ?? '',
      },
      async (from, notice) => {
        await sendGoogleSmtp({
          from,
          password: Deno.env.get('GM_MAIL_APP_PASSWORD') ?? '',
          notice,
          open: openGmail,
        });
      },
    )),
  });

  Deno.serve(async (request) => {
    try {
    if (!url || !serviceRoleKey) {
      return json(request, 503, {
        error: {
          code: 'project_unprovisioned',
          message: 'The Supabase project is not configured on this function.',
        },
      });
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });
    let body: unknown = {};
    if (request.method === 'POST') body = await request.json().catch(() => ({}));
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim();
    const header = request.headers.get('authorization') ?? '';
    const token = header.replace(/^Bearer\s+/i, '');
    const gm = url && anonKey && token && token !== anonKey
      ? await verifyAccessToken({ url, anonKey, accessToken: token })
      : null;
    const cronSecret = Deno.env.get('CRON_SECRET')?.trim();
    const cronAuthorized = Boolean(cronSecret) && request.headers.get('x-cron-secret') === cronSecret;
    const result = await handle(name, body, { gm, cronAuthorized });
    const mutations = ['save-game', 'generate-room-code', 'close-room-code', 'clear-history', 'delete-room', 'leave-room', 'kick-member', 'set-member-role'];
    if (result.status === 200 && mutations.includes(name)) {
      await publishLive(url, serviceRoleKey, { ...(isRecord(body) ? body : {}), ...(isRecord(result.body) ? result.body : {}) });
    }
    return json(request, result.status, result.body);
    } catch {
      return json(request, 503, { error: { code: 'service_unavailable', message: 'The service is temporarily unavailable.' } });
    }
  });
}

async function openGmail() {
  const conn = await Deno.connectTls({ hostname: 'smtp.gmail.com', port: 465 });
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let buffer = '';
  return {
    async write(data: string) {
      const bytes = encoder.encode(data);
      let offset = 0;
      while (offset < bytes.length) offset += await conn.write(bytes.subarray(offset));
    },
    async read() {
      while (!buffer.includes('\n')) {
        const chunk = new Uint8Array(1024);
        const count = await conn.read(chunk);
        if (count === null) break;
        buffer += decoder.decode(chunk.subarray(0, count));
      }
      const end = buffer.indexOf('\n');
      const line = end === -1 ? buffer : buffer.slice(0, end);
      buffer = end === -1 ? '' : buffer.slice(end + 1);
      return line.trim();
    },
    async close() {
      conn.close();
    },
  };
}

async function publishLive(url: string, serviceRoleKey: string, body: unknown): Promise<void> {
  if (!isRecord(body) || typeof body.roomId !== 'string') return;
  await broadcastRoom({
    url,
    serviceRoleKey,
    event: { roomId: body.roomId, roomCode: '', updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : new Date().toISOString(), document: {} as never, dice: null },
    fetchImpl: async (broadcastUrl, init) => {
      const response = await fetch(broadcastUrl, init);
      return { ok: response.ok, status: response.status };
    },
  }).catch(() => undefined);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function json(request: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...corsHeaders(request) },
  });
}

function corsHeaders(request: Request): Record<string, string> {
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '');
  const origin = request.headers.get('origin');
  const allow = allowed.length === 0 ? '*' : origin !== null && allowed.includes(origin) ? origin : 'null';
  return {
    'access-control-allow-origin': allow,
    'access-control-allow-headers': 'authorization, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
  };
}
