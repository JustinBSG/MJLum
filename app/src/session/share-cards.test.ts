import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createCustomDraft, setJackpotEnabled } from '../rules/setup.ts';
import { recordWin } from './hand.ts';
import { formatBalance, formatWind, startSession } from './session.ts';
import { shareCards, shareFileName } from './share-cards.ts';
import { formatSettlementBalance } from './settlement.ts';

const startedAt = '2026-11-15T02:00:00.000Z';

function openTable() {
  return startSession({
    rules: createCustomDraft(),
    names: ['甲家', '乙家', '丙家', '丁家'],
    dealerIndex: 0,
    startedAt,
  });
}

describe('分享賽果', () => {
  it('builds four images for the current scores, ledger, statistics, and settlement', () => {
    const session = openTable();
    const cards = shareCards(session);
    assert.deepEqual(
      cards.map((card) => card.title),
      ['現時賽果', '詳細記錄', '統計數據', '找數'],
    );
    assert.deepEqual(
      cards.map((card) => shareFileName(card)),
      ['麻雀諗-現時賽果.png', '麻雀諗-詳細記錄.png', '麻雀諗-統計數據.png', '麻雀諗-找數.png'],
    );
    for (const card of cards) {
      assert.match(card.subtitle, new RegExp(`第 0 手 · 進行中 · ${formatWind(session.roundWind, session.seatWind)}`));
    }
    const scores = cards[0];
    assert.equal(scores?.lines[0]?.label, '東 · 甲家 · 莊');
    assert.equal(scores?.lines[0]?.value, formatBalance('0'));
    assert.equal(scores?.lines[0]?.tone, 'positive');
    assert.equal(cards[1]?.empty, '未有記錄');
    assert.equal(cards[2]?.lines[0]?.label, '未有有效手數');
    assert.equal(cards[3]?.empty, '暫時毋須找數');
  });

  it('puts the recorded win on the score, ledger, and settlement images', () => {
    const started = openTable();
    const winner = started.players[0]?.id ?? '';
    const discarder = started.players[1]?.id ?? '';
    const session = recordWin(started, { winnerId: winner, fan: 3, discarderId: discarder });
    const cards = shareCards(session);
    const winnerLine = cards[0]?.lines.find((line) => line.label.startsWith('東 · 甲家'));
    assert.equal(winnerLine?.value, formatBalance(session.players[0]?.balance ?? '0'));
    assert.equal(
      cards[1]?.lines.some((line) => line.label.includes('甲家')),
      true,
    );
    const settlement = cards[3]?.lines.find((line) => line.label.startsWith('甲家'));
    assert.equal(settlement?.value, formatSettlementBalance(session.players[0]?.balance ?? '0'));
    assert.equal(settlement?.tone, 'positive');
    const payer = cards[3]?.lines.find((line) => line.label.startsWith('乙家'));
    assert.equal(payer?.tone, 'negative');
  });

  it('includes the pool on the score image only when 彩池 is on', () => {
    const started = openTable();
    assert.equal(
      shareCards(started)[0]?.lines.some((line) => line.label === '彩池'),
      false,
    );
    const session = { ...started, rules: setJackpotEnabled(started.rules, true), pool: '12' };
    const pool = shareCards(session)[0]?.lines.find((line) => line.label === '彩池');
    assert.equal(pool?.value, formatBalance('12'));
  });
});
