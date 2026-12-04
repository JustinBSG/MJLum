import { useEffect, useState, useSyncExternalStore } from 'react';
import { router } from 'expo-router';
import { ScrollView } from 'react-native';
import { withRoom } from './room-gate';
import { currentRoom } from './current-room';
import { roomMembers, subscribeMembers } from './room-data';
import { Action } from '@/components/table-ui';
import { ThemedText } from '@/components/themed-text';
import { useRuleRepository } from '@/rules/repository';
import { missingHighFans } from '@/rules/setup';
import type { RuleSetup } from '@/rules/types';
import { useSessionRepository } from '@/session/repository';
import { claimOutbound, namedPlayer, seatCount, sessionFromRoster } from '@/session/session';
import { clearRoster, peekRoster } from '@/session/pending-roster';

function SeatScreen() {
  const members = useSyncExternalStore(subscribeMembers, roomMembers, roomMembers);
  const rulesRepo = useRuleRepository(); const sessions = useSessionRepository();
  const [rules, setRules] = useState<RuleSetup | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [dealer, setDealer] = useState(0);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const locked = currentRoom()?.role !== 'gm';
  const active = members.filter((m) => m.leftAt === null && m.name.trim() !== '');
  useEffect(() => { let live = true; void rulesRepo.getActive().then((r) => { if (live) setRules(r); }); return () => { live = false; }; }, [rulesRepo]);
  const count = rules ? seatCount(rules) : 0;
  async function start() {
    if (!rules || locked || busy || selected.length !== count) return;
    setBusy(true); setError('');
    try {
      if (await sessions.getOpen()) { router.replace('/session'); return; }
      const carried = peekRoster();
      const players = (carried?.players ?? []).map((p) => ({ ...p }));
      for (const member of active) {
        const existing = players.find((p) => p.accountId === member.userId);
        if (existing) existing.name = member.name;
        else players.push({ ...namedPlayer(member.name, players.length), accountId: member.userId });
      }
      const seatPlayerIds = selected.map((id) => {
        const player = players.find((p) => p.accountId === id);
        if (!player || !active.some((m) => m.userId === id)) throw new Error('玩家已離開牌局室。');
        return player.id;
      });
      const session = sessionFromRoster({ rules, players, seatPlayerIds, dealerIndex: rules.trackDealer ? dealer : null, startedAt: new Date().toISOString() });
      const archived = await sessions.listArchived();
      const claimed = claimOutbound(session, archived);
      await sessions.transition(claimed.session, archived.map((s) => s.id === claimed.archive?.id ? claimed.archive : s));
      clearRoster(); router.replace('/session');
    } catch (reason) { setError(reason instanceof Error ? reason.message : '未能開始牌局。'); }
    finally { setBusy(false); }
  }
  return <ScrollView contentContainerStyle={{ padding: 24, gap: 16, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
    <ThemedText type="title">齊人就開枱</ThemedText>
    <ThemedText>選擇已加入牌局室的帳戶入座。名稱由帳戶設定管理。</ThemedText>
    <ThemedText>{`已選 ${selected.length} / ${count} 位`}</ThemedText>
    {active.map((member) => <Action key={member.userId} label={`${selected.includes(member.userId) ? `座位 ${selected.indexOf(member.userId) + 1} · ` : ''}${member.name}`}
      selected={selected.includes(member.userId)} disabled={locked || busy || (!selected.includes(member.userId) && selected.length >= count)}
      onPress={() => { setSelected((ids) => ids.includes(member.userId) ? ids.filter((id) => id !== member.userId) : [...ids, member.userId]); setDealer(0); }} />)}
    {rules?.trackDealer ? selected.map((id, index) => <Action key={id} label={`起莊 · ${active.find((m) => m.userId === id)?.name ?? ''}`} selected={dealer === index} disabled={locked || busy} onPress={() => setDealer(index)} />) : null}
    {rules && missingHighFans(rules).length ? <ThemedText>{`請先填 ${missingHighFans(rules).join('、')} 番嘅食糊分數`}</ThemedText> : null}
    {error ? <ThemedText>{error}</ThemedText> : null}
    <Action label={busy ? '正在儲存紀錄…' : '開始記分'} primary disabled={locked || busy || !rules || selected.length !== count || !!(rules && missingHighFans(rules).length)} onPress={() => void start()} />
  </ScrollView>;
}
export default withRoom(SeatScreen);
