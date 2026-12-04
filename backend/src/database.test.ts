import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

it('applies migrations and atomically unseats, succeeds GM and deletes an empty room', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create schema realtime;
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table realtime.messages(extension text); alter table realtime.messages enable row level security;
      create function realtime.topic() returns text language sql as $$ select ''::text $$;`);
    const dir = new URL('../supabase/migrations/', import.meta.url);
    for (const file of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(file, dir), 'utf8'));
    const room = '00000000-0000-4000-8000-000000000001';
    const owner = '00000000-0000-4000-8000-000000000002';
    const player = '00000000-0000-4000-8000-000000000003';
    const document = { open: { players: [{ id: 'p', accountId: owner, name: 'Owner', balance: '8' }], seats: [{ index: 0, playerId: 'p' }], dealerId: 'p' }, archived: [], rules: { saved: [], active: null }, dice: null };
    await db.query('insert into public.rooms(id,expires_at,document) values($1,now()+interval \'1 year\',$2)', [room, document]);
    await db.query('insert into public.room_gms(room_id,user_id,email,name) values($1,$2,$3,$4)', [room, owner, 'owner@example.invalid', 'Owner']);
    assert.equal((await db.query('select * from public.room_members')).rows.length, 1);
    const version = (await db.query<{ updated_at: string }>('select updated_at::text from public.rooms')).rows[0]!.updated_at;
    const saved = await db.query('select * from public.save_room_document($1,$2,$3,$4)', [room, owner, version, document]);
    assert.equal(saved.rows.length, 1);
    assert.equal((await db.query('select * from public.save_room_document($1,$2,$3,$4)', [room, owner, version, document])).rows.length, 0);
    await assert.rejects(db.query('select * from public.save_room_document($1,$2,$3,$4)', [room, player, version, document]), /current GM/);
    await db.query('select public.change_room_invitation($1,$2,$3,now(),$4)', [room, '222222', 'token', owner]);
    await db.query('select public.change_room_invitation($1,$2,$3,now(),$4)', [room, null, null, owner]);
    const closed = (await db.query<{ code: string | null; share_token: string | null }>('select code,share_token from public.rooms')).rows[0]!;
    assert.equal(closed.code, null); assert.equal(closed.share_token, null);
    await db.query('select public.join_room_member($1,$2,$3,$4,$5)', [room, player, 'player@example.invalid', 'Player', '2026-01-01']);
    const before = await db.query<{ joined_at: string }>('select joined_at from public.room_members where user_id=$1', [player]);
    await db.query('select public.join_room_member($1,$2,$3,$4,$5)', [room, player, 'player@example.invalid', 'Player', '2026-06-01']);
    assert.deepEqual((await db.query('select joined_at from public.room_members where user_id=$1', [player])).rows, before.rows);
    await db.query("select public.change_room_member($1,$2,'leave',$2,null,true,now())", [room, owner]);
    const kept = (await db.query<{ document: typeof document }>('select document from public.rooms')).rows[0]!.document;
    assert.equal(kept.open.seats[0]!.playerId, null);
    assert.equal(kept.open.players[0]!.balance, '8');
    assert.equal((await db.query<{ role: string }>('select role from public.room_members where user_id=$1', [player])).rows[0]!.role, 'gm');
    const refused = await db.query<{ result: string }>("select public.change_room_member($1,$2,'role',$2,'player',false,now()) as result", [room, player]);
    assert.equal(refused.rows[0]!.result, 'last-gm');
    await db.query("select public.change_room_member($1,$2,'leave',$2,null,true,now())", [room, player]);
    assert.equal((await db.query('select * from public.rooms')).rows.length, 0);
    const notices = await db.query<{ notice: { reason: string } }>('select notice from public.room_notice_outbox');
    assert.equal(notices.rows.at(-1)?.notice.reason, 'manual');
    await assert.rejects(db.exec('set role anon; select * from public.room_members;'), /permission denied/);
  } finally { await db.close(); }
});
