import assert from 'node:assert/strict';
import { it } from 'node:test';
import { runMutation, mutationState, dismissMutation } from './mutations.ts';
it('blocks overlapping writes and reports failure without retaining an action draft', async () => {
  let resolve!: (value: { status: number; body: unknown }) => void;
  const first = runMutation(() => new Promise((done) => { resolve = done; }));
  assert.equal(mutationState().phase, 'saving');
  await assert.rejects(() => runMutation(async () => ({ status: 200, body: {} })));
  resolve({ status: 409, body: {} }); await first;
  assert.equal(mutationState().phase, 'error'); dismissMutation();
  await runMutation(async () => ({ status: 200, body: {} }));
  assert.equal(mutationState().message, '紀錄已成功更新。'); dismissMutation();
});
