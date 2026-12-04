import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { RoomClient } from './api.ts';
import { createCloudRepositories, SaveConflict, type CloudDocument } from './cloud-room.ts';
import { createCustomDraft } from './rules/setup.ts';
import { startSession } from './session/session.ts';

describe('cloud repositories', () => {
  it('moves a past game to open in one version-checked document write', async () => {
    let calls = 0;
    const session = startSession({ rules: createCustomDraft(), names: ['A','B','C','D'], dealerIndex: 0, startedAt: '2026-12-04T00:00:00.000Z' });
    const repos = createCloudRepositories({ client: fakeClient(async (body) => {
      calls++; const doc = JSON.parse(body.document);
      assert.equal(doc.open.id, session.id); assert.deepEqual(doc.archived, []);
      return { status: 200, body: { updatedAt: '2026-12-04T01:00:00.000Z', document: doc } };
    }), roomCode: '222222', role: 'gm', initial: { updatedAt: '2026-12-04T00:00:00.000Z', document: { ...emptyCloud(), archived: [session] } } });
    await repos.sessions.transition(session, []); assert.equal(calls, 1);
    assert.equal((await repos.sessions.getOpen())?.id, session.id);
  });
  it('round-trips a game and a rule setup for a GM', async () => {
    let updatedAt = '2026-12-02T01:00:00.000Z';
    let stored = emptyCloud();
    const repos = createCloudRepositories({
      client: fakeClient(async (body) => {
        stored = JSON.parse(body.document) as CloudDocument;
        updatedAt = new Date(Date.parse(updatedAt) + 1).toISOString();
        return { status: 200, body: { updatedAt, document: stored } };
      }),
      roomCode: '222222',
      role: 'gm',
      initial: { updatedAt, document: stored },
    });
    const session = startSession({
      rules: createCustomDraft(),
      names: ['甲家', '乙家', '丙家', '丁家'],
      dealerIndex: 0,
      startedAt: '2026-12-02T01:00:00.000Z',
    });
    await repos.sessions.saveOpen(session);
    assert.equal((await repos.sessions.getOpen())?.id, session.id);
    const rules = createCustomDraft();
    await repos.rules.save(rules);
    await repos.rules.setActive(rules);
    assert.equal((await repos.rules.listSaved())[0]?.id, rules.id);
    assert.equal((await repos.rules.getActive())?.id, rules.id);
  });

  it('exposes the server-normalized session after a successful save', async () => {
    const updatedAt = '2026-12-02T01:00:00.000Z';
    const session = startSession({ rules: createCustomDraft(), names: ['A', 'B', 'C', 'D'], dealerIndex: 0, startedAt: updatedAt });
    const normalized = { ...session, players: session.players.map((p, i) => i === 0 ? { ...p, name: 'Canonical name' } : p) };
    const repos = createCloudRepositories({
      client: fakeClient(async () => ({
        status: 200,
        body: { updatedAt: '2026-12-02T01:00:00.001Z', document: { ...emptyCloud(), open: normalized } },
      })),
      roomCode: '222222',
      role: 'gm',
      initial: { updatedAt, document: emptyCloud() },
    });
    await repos.sessions.saveOpen(session);
    assert.equal((await repos.sessions.getOpen())?.players[0]?.name, 'Canonical name');
  });

  it('refuses a player write before the request', async () => {
    let called = false;
    const repos = createCloudRepositories({
      client: fakeClient(async () => {
        called = true;
        return { status: 200, body: {} };
      }),
      roomCode: '222222',
      role: 'player',
      initial: { updatedAt: '2026-12-02T01:00:00.000Z', document: emptyCloud() },
    });
    const session = startSession({
      rules: createCustomDraft(),
      names: ['甲家', '乙家', '丙家', '丁家'],
      dealerIndex: 0,
      startedAt: '2026-12-02T01:00:00.000Z',
    });
    await assert.rejects(() => repos.sessions.saveOpen(session), /player cannot write/);
    assert.equal(called, false);
  });

  it('keeps the other save when updated_at is stale', async () => {
    const kept = emptyCloud();
    const repos = createCloudRepositories({
      client: fakeClient(async () => ({
        status: 409,
        body: {
          error: { code: 'conflict' },
          updatedAt: '2026-12-02T03:00:00.000Z',
          document: kept,
        },
      })),
      roomCode: '222222',
      role: 'gm',
      initial: { updatedAt: '2026-12-02T01:00:00.000Z', document: emptyCloud() },
    });
    const session = startSession({
      rules: createCustomDraft(),
      names: ['甲家', '乙家', '丙家', '丁家'],
      dealerIndex: 0,
      startedAt: '2026-12-02T01:00:00.000Z',
    });
    await assert.rejects(() => repos.sessions.saveOpen(session), (error: unknown) => {
      return error instanceof SaveConflict && error.refused === null && error.document === kept;
    });
    assert.equal(await repos.sessions.getOpen(), null);
  });

  it('applies a newer live document and leaves an older one', () => {
    const repos = createCloudRepositories({
      client: fakeClient(async () => ({ status: 500, body: {} })),
      roomCode: '222222',
      role: 'gm',
      initial: { updatedAt: '2026-12-02T02:00:00.000Z', document: emptyCloud() },
    });
    assert.equal(repos.adoptLive('2026-12-02T01:00:00.000Z', emptyCloud()), false);
    assert.equal(repos.adoptLive('2026-12-02T03:00:00.000Z', emptyCloud()), true);
    assert.equal(repos.adoptLive('2026-12-02T02:00:00.000Z', emptyCloud()), false);
  });

  for (const status of [200, 409]) {
    it(`keeps a newer live game when a delayed ${status} response arrives`, async () => {
      const older = '2026-12-02T01:00:01.000Z';
      const newer = '2026-12-02T01:00:02.000Z';
      let respond!: (result: { status: number; body: unknown }) => void;
      const repos = createCloudRepositories({
        client: fakeClient(() => new Promise((resolve) => { respond = resolve; })),
        roomCode: '222222',
        role: 'gm',
        initial: { updatedAt: '2026-12-02T01:00:00.000Z', document: emptyCloud() },
      });
      const session = startSession({
        rules: createCustomDraft(), names: ['A', 'B', 'C', 'D'], dealerIndex: 0, startedAt: newer,
      });
      const saved = repos.recordDice({ total: 2 });
      const kept = { ...emptyCloud(), open: session };
      assert.equal(repos.adoptLive(newer, kept), true);
      respond({ status, body: { updatedAt: older, document: emptyCloud() } });
      if (status === 200) await saved;
      else await assert.rejects(saved, (error: unknown) => error instanceof SaveConflict && error.document === kept);
      assert.equal((await repos.sessions.getOpen())?.id, session.id);
      assert.equal(repos.roomVersion(), newer);
    });
  }
});

function emptyCloud(): CloudDocument {
  return { open: null, archived: [], rules: { saved: [], active: null }, dice: null };
}

function fakeClient(saveGame: (body: { roomCode: string; updatedAt: string; document: string; role?: string }) => Promise<{ status: number; body: unknown }>): RoomClient {
  return {
    checkRoomCode: unused,
    createRoom: unused,
    listRooms: unused,
    joinByShare: unused,
    renameAccount: unused,
    deleteAccount: unused,
    listMembers: unused,
    leaveRoom: unused,
    setMemberRole: unused,
    kickMember: unused,
    clearHistory: unused,
    readRoom: unused,
    issueRoomCode: unused,
    deleteRoomById: unused,
    generateRoomCode: unused,
    closeRoomCode: unused,
    deleteRoom: unused,
    saveGame: (body) => saveGame(body),
  };
}

function unused(): Promise<{ status: number; body: unknown }> {
  return Promise.reject(new Error('unused'));
}
