import { withRoom } from '@/entry/room-gate';
import { DataTable } from "@/components/data-table";
import { LedgerControls, LedgerTable } from "@/components/ledger-table";
import { Action } from "@/components/table-ui";
import { router, Stack, useFocusEffect, type Href } from "expo-router";
import { useCallback, useState, useSyncExternalStore } from "react";
import { subscribeBinding, bindingRevision } from '@/cloud-binding';
import { ScrollView, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Spacing } from "@/constants/theme";
import { APP_LOCALE } from "@/locale";
import { currentRoom } from "@/entry/current-room";
import { useSessionRepository } from "@/session/repository";
import { roomHistory } from "@/session/room-history";
import {
  formatBalance,
  resumeSession,
  sessionStatusLabel,
  type LedgerEmphasis,
} from "@/session/session";
import type { Session } from "@/session/types";

function HistoryScreen() {
  const repo = useSessionRepository();
  const revision = useSyncExternalStore(subscribeBinding, bindingRevision, bindingRevision);
  const [open, setOpen] = useState<Session | null>(null);
  const [archived, setArchived] = useState<Session[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<LedgerEmphasis>("events");
  const [reverse, setReverse] = useState(false);

  const load = useCallback(() => {
    void revision;
    let live = true;
    Promise.all([repo.getOpen(), repo.listArchived()]).then(
      ([current, history]) => {
        if (!live) return;
        setOpen(current);
        setArchived(history);
      },
    );
    return () => {
      live = false;
    };
  }, [repo, revision]);

  useFocusEffect(load);

  const rows = roomHistory(open, archived);
  const player = currentRoom()?.role === "player";
  const selected = rows.find((session) => session.id === selectedId) ?? null;

  async function resume(session: Session) {
    if (session.status === "void") return;
    const current = await repo.getOpen();
    if (current && current.id !== session.id) {
      setNotice("請先完成現時牌局");
      return;
    }
    await repo.transition(resumeSession(session), (await repo.listArchived()).filter((s) => s.id !== session.id));
    router.replace("/session" as Href);
  }

  async function remove(session: Session) {
    const current = await repo.getOpen();
    if (current?.id === session.id) {
      setNotice("進行中的牌局不能刪除");
      return;
    }
    await repo.deleteArchived(session.id);
    setSelectedId(null);
    const history = await repo.listArchived();
    setArchived(history);
  }

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ title: "牌局紀錄" }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Action label="返回牌局" onPress={() => router.replace("/session" as Href)} />
        <ThemedText accessibilityLanguage={APP_LOCALE} type="title">
          牌局紀錄
        </ThemedText>
        {notice ? (
          <ThemedText accessibilityLanguage={APP_LOCALE}>{notice}</ThemedText>
        ) : null}
        {rows.length === 0 ? (
          <ThemedText accessibilityLanguage={APP_LOCALE}>未有牌局</ThemedText>
        ) : null}
        {rows.map((session) => (
          <View key={session.id} style={{ gap: 12, paddingVertical: 12 }}>
            <ThemedText type="subtitle">{heading(session)}</ThemedText>
            <DataTable
              headers={["玩法", "狀態"]}
              widths={[200, 110]}
              rows={[[session.rules.name, sessionStatusLabel(session.status)]]}
            />
            <DataTable
              headers={["玩家", "累積分數"]}
              widths={[160, 150]}
              rows={session.players.map((p) => [
                p.name,
                formatBalance(p.balance),
              ])}
            />
            <Action
              label="查看牌局明細"
              onPress={() => setSelectedId(session.id)}
            />
          </View>
        ))}
        {selected ? (
          <ThemedView style={styles.detail}>
            <ThemedText accessibilityLanguage={APP_LOCALE}>
              {heading(selected)}
            </ThemedText>
            <LedgerControls mode={mode} reverse={reverse} setMode={setMode} setReverse={setReverse} />
            <LedgerTable session={selected} mode={mode} reverse={reverse} />
            {selected.status === "void" ? null : (
              <Action
                label="繼續牌局"
                primary
                disabled={player}
                onPress={() => resume(selected)}
              />
            )}
            <Action label="刪除" disabled={player} onPress={() => remove(selected)} />
          </ThemedView>
        ) : null}
        <Action label="返回牌局" onPress={() => router.replace("/session" as Href)} />
      </ScrollView>
    </ThemedView>
  );
}

function heading(session: Session): string {
  const when = new Intl.DateTimeFormat("zh-Hant-HK", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(session.startedAt));
  return session.title ? `${session.title} · ${when}` : when;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    padding: 24,
    gap: 16,
  },
  detail: { gap: 16, paddingVertical: Spacing.two },
});

export default withRoom(HistoryScreen);
