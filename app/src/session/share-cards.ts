import { ui } from '../locale.ts';
import { Score } from '../score/score.ts';
import {
  compassLabel,
  compassWindForSeat,
  formatBalance,
  formatDealerBadge,
  formatStartDate,
  formatWind,
  ledgerLines,
  sessionStatusLabel,
} from './session.ts';
import { formatSettlementBalance, poolUnallocated, settlementRows } from './settlement.ts';
import { formatAverage, formatCountRate, rosterStatistics } from './statistics.ts';
import type { Session, Wind } from './types.ts';

export type ShareTone = 'positive' | 'negative' | 'muted';

export type ShareLine = {
  label: string;
  value?: string;
  tone?: ShareTone;
};

export type ShareCard = {
  key: 'scores' | 'ledger' | 'stats' | 'settlement';
  title: string;
  subtitle: string;
  lines: ShareLine[];
  empty?: string;
};

const WIND_ORDER: Wind[] = ['east', 'south', 'west', 'north'];

/** Four share images: 現時賽果, 詳細記錄, 統計數據, 找數. */
export function shareCards(session: Session): ShareCard[] {
  const subtitle = caption(session);
  return [
    scoreCard(session, subtitle),
    ledgerCard(session, subtitle),
    statsCard(session, subtitle),
    settlementCard(session, subtitle),
  ];
}

export function shareFileName(card: ShareCard): string {
  return `${ui.appName}-${card.title}.png`;
}

function caption(session: Session): string {
  const base = `${formatStartDate(session.startedAt)} · 第 ${session.handCount} 手 · ${sessionStatusLabel(session.status)}`;
  if (!session.rules.trackDealer) return base;
  return `${base} · ${formatWind(session.roundWind, session.seatWind)}`;
}

function scoreCard(session: Session, subtitle: string): ShareCard {
  const lines: ShareLine[] = [];
  for (const wind of WIND_ORDER) {
    const seat = session.seats.find((item) => compassWindForSeat(session, item.index) === wind);
    const player = session.players.find((item) => item.id === seat?.playerId);
    if (!seat || !player) continue;
    const dealer = session.rules.trackDealer && player.id === session.dealerId;
    const name = dealer ? `${player.name} · ${formatDealerBadge(session.dealerMark)}` : player.name;
    lines.push({
      label: `${compassLabel(wind)} · ${name}`,
      value: formatBalance(player.balance),
      tone: moneyTone(player.balance),
    });
  }
  if (session.rules.jackpotEnabled) {
    lines.push({ label: '彩池', value: formatBalance(session.pool) });
  }
  return { key: 'scores', title: '現時賽果', subtitle, lines };
}

function ledgerCard(session: Session, subtitle: string): ShareCard {
  const lines = ledgerLines(session, 'combined', 'forward').map((line) => ({ label: line.text }));
  return {
    key: 'ledger',
    title: '詳細記錄',
    subtitle,
    lines,
    empty: lines.length === 0 ? '未有記錄' : undefined,
  };
}

function statsCard(session: Session, subtitle: string): ShareCard {
  const rows = rosterStatistics(session);
  const hands = Math.max(0, ...rows.map((row) => row.hands));
  const lines: ShareLine[] = [];
  if (hands === 0) lines.push({ label: '未有有效手數', tone: 'muted' });
  for (const row of rows) {
    lines.push({
      label: row.name,
      value: row.titles.join('、'),
    });
    lines.push({ label: '食糊', value: String(row.wins) });
    lines.push({ label: '自摸', value: String(row.selfDraws) });
    lines.push({ label: '出銃', value: String(row.discards) });
    lines.push({ label: '食糊率', value: formatCountRate(row.winRate, row.wins, row.hands) });
    lines.push({ label: '自摸率', value: formatCountRate(row.selfDrawRate, row.selfDraws, row.wins) });
    lines.push({ label: '出銃率', value: formatCountRate(row.discardRate, row.discards, row.hands) });
    lines.push({ label: '平均番數', value: formatAverage(row.averageFan) });
    lines.push({ label: '平均出銃番數', value: formatAverage(row.averageDiscardFan) });
  }
  return { key: 'stats', title: '統計數據', subtitle, lines };
}

function settlementCard(session: Session, subtitle: string): ShareCard {
  const rows = settlementRows(session);
  const lines: ShareLine[] = rows.map((row) => {
    const receive = Score.fromString(row.balance).compare(Score.fromString('0')) > 0;
    return {
      label: `${row.name} · ${receive ? '應收' : '應付'}`,
      value: formatSettlementBalance(row.balance),
      tone: receive ? 'positive' : 'negative',
    };
  });
  lines.push({ label: '彩池餘額', value: formatBalance(session.pool) });
  lines.push({
    label: poolUnallocated(session) ? '尚未分配，請先處理彩池再完成牌局。' : '沒有未分配彩池。',
    tone: 'muted',
  });
  lines.push({ label: '此頁只列淨額，付款安排由玩家自行決定。', tone: 'muted' });
  return {
    key: 'settlement',
    title: '找數',
    subtitle,
    lines,
    empty: rows.length === 0 ? '暫時毋須找數' : undefined,
  };
}

function moneyTone(exact: string): ShareTone {
  return Score.fromString(exact).compare(Score.fromString('0')) < 0 ? 'negative' : 'positive';
}
