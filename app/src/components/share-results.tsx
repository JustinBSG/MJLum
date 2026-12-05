import { useEffect, useRef, useState, type RefObject } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { captureRef } from "react-native-view-shot";

import { ui } from "@/locale";
import {
  shareCards,
  shareFileName,
  type ShareCard,
  type ShareRank,
  type ShareSeat,
  type ShareStat,
  type ShareTransfer,
} from "@/session/share-cards";
import type { Session } from "@/session/types";
import type { Wind } from "@/session/types";
import { Action, palette } from "./table-ui";
import { ThemedText } from "./themed-text";

type CardNode = Parameters<typeof captureRef>[0];

export type ShareTargets = RefObject<Partial<Record<ShareCard["key"], CardNode | null>>>;

const paper = "#F6F1E7";
const cardFace = "#FFFFFF";

export function ShareCapture({
  session,
  targets,
  onReady,
}: {
  session: Session;
  targets: ShareTargets;
  onReady: () => void;
}) {
  return (
    <View
      pointerEvents="none"
      onLayout={(event) => {
        if (event.nativeEvent.layout.height > 0) onReady();
      }}
      style={styles.capture}
    >
      {shareCards(session).map((card) => (
        <ShareCardView
          key={card.key}
          card={card}
          cardRef={(node) => {
            targets.current[card.key] = node;
          }}
        />
      ))}
    </View>
  );
}

export function ShareResults({
  session,
  targets,
  ready,
  onClose,
}: {
  session: Session;
  targets: ShareTargets;
  ready: boolean;
  onClose: () => void;
}) {
  const cards = shareCards(session);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    void share();
  }, [ready]);

  async function share() {
    setBusy(true);
    setError(null);
    try {
      const directory = new Directory(Paths.cache, "share");
      if (!directory.exists) directory.create();
      const files: File[] = [];
      for (const card of cards) {
        const view = targets.current[card.key];
        if (!view) throw new Error("missing card");
        const captured = await captureRef(view, {
          format: "png",
          quality: 1,
          result: "tmpfile",
          useRenderInContext: true,
        });
        const source = captured.startsWith("file://") ? captured : `file://${captured}`;
        const destination = new File(directory, shareFileName(card));
        if (destination.exists) destination.delete();
        await new File(source).copy(destination);
        files.push(destination);
      }
      if (!alive.current) return;
      await File.preview(files);
      if (alive.current) onClose();
    } catch {
      if (alive.current) setError("未能輸出這四張圖片。");
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  return (
    <View style={styles.stack}>
      <ThemedText type="subtitle">分享賽果</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        輸出現時賽果、排名、統計數據和找數四張圖片。
      </ThemedText>
      {cards.map((card) => (
        <ShareCardView key={card.key} card={card} />
      ))}
      {error ? (
        <ThemedText accessibilityLiveRegion="polite" style={{ color: palette.negative }}>
          {error}
        </ThemedText>
      ) : null}
      <View style={styles.decision}>
        {error ? (
          <Action
            label="重試"
            primary
            disabled={busy}
            onPress={() => {
              void share();
            }}
            style={styles.half}
          />
        ) : null}
        <Action label="取消" onPress={onClose} style={styles.half} />
      </View>
      {busy ? <ActivityIndicator color={palette.primary} /> : null}
    </View>
  );
}

function ShareCardView({
  card,
  cardRef,
}: {
  card: ShareCard;
  cardRef?: (node: CardNode | null) => void;
}) {
  return (
    <View ref={cardRef as never} collapsable={false} style={styles.sheet}>
      {card.key === "scores" ? <CompassSheet seats={card.seats} /> : null}
      {card.key === "rank" ? <RankSheet rows={card.rows} /> : null}
      {card.key === "stats" ? <StatsSheet players={card.players} /> : null}
      {card.key === "settlement" ? (
        <TransferSheet transfers={card.transfers} empty={card.empty} />
      ) : null}
      <ThemedText type="small" style={styles.brand}>
        {ui.appName}
      </ThemedText>
    </View>
  );
}

function CompassSheet({ seats }: { seats: ShareSeat[] }) {
  const seat = (wind: Wind) => seats.find((item) => item.wind === wind);
  return (
    <View style={styles.compass}>
      <CompassSeat seat={seat("north")} />
      <View style={styles.compassRow}>
        <CompassSeat seat={seat("west")} />
        <CompassSeat seat={seat("east")} />
      </View>
      <CompassSeat seat={seat("south")} />
    </View>
  );
}

function CompassSeat({ seat }: { seat: ShareSeat | undefined }) {
  if (!seat) return <View style={styles.seatGap} />;
  return (
    <View style={styles.seat}>
      <ThemedText style={styles.avatar}>{seat.avatar}</ThemedText>
      <ThemedText style={styles.seatName}>{seat.name}</ThemedText>
      <ThemedText style={[styles.seatScore, { color: toneColor(seat.tone) }]}>{seat.score}</ThemedText>
      {seat.title ? <TitleMark title={seat.title} /> : null}
    </View>
  );
}

function RankSheet({ rows }: { rows: ShareRank[] }) {
  return (
    <View style={styles.stackTight}>
      {rows.map((row) => (
        <View key={row.name} style={styles.rankRow}>
          <ThemedText style={styles.place}>{row.crown ? "👑" : row.place}</ThemedText>
          <View style={styles.rankBody}>
            <ThemedText style={styles.person}>
              {row.avatar} {row.name}
            </ThemedText>
            <View style={styles.titleRow}>
              {row.titles.map((title) => (
                <TitleMark key={title} title={title} />
              ))}
            </View>
          </View>
          <ThemedText style={[styles.rankScore, { color: toneColor(row.tone) }]}>{row.score}</ThemedText>
        </View>
      ))}
    </View>
  );
}

function StatsSheet({ players }: { players: ShareStat[] }) {
  return (
    <View style={styles.stackTight}>
      {players.map((player) => (
        <View key={player.name} style={styles.statCard}>
          <View style={styles.rankRow}>
            <ThemedText style={styles.person}>
              {player.avatar} {player.name}
            </ThemedText>
            <View style={styles.titleRow}>
              {player.titles.map((title) => (
                <ThemedText key={title} style={styles.chip}>
                  {title}
                </ThemedText>
              ))}
            </View>
          </View>
          <View style={styles.countRow}>
            {player.counts.map((count) => (
              <View key={count.label} style={styles.count}>
                <ThemedText style={styles.crown}>{count.crowned ? "👑" : " "}</ThemedText>
                <ThemedText style={styles.countValue}>{count.value}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {count.label}
                </ThemedText>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function TransferSheet({ transfers, empty }: { transfers: ShareTransfer[]; empty?: string }) {
  if (transfers.length === 0) {
    return <ThemedText style={styles.empty}>{empty}</ThemedText>;
  }
  return (
    <View style={styles.stackTight}>
      {transfers.map((transfer, index) => (
        <View key={`${transfer.fromName}-${transfer.toName}-${index}`} style={styles.transfer}>
          <ThemedText style={styles.person}>
            {transfer.fromAvatar} {transfer.fromName}
          </ThemedText>
          <ThemedText style={styles.arrow}>→</ThemedText>
          <ThemedText style={styles.person}>
            {transfer.toAvatar} {transfer.toName}
          </ThemedText>
          <ThemedText style={styles.transferAmount}>{transfer.amount}</ThemedText>
        </View>
      ))}
    </View>
  );
}

function TitleMark({ title }: { title: string }) {
  return <ThemedText style={styles.medal}>🏅 {title}</ThemedText>;
}

function toneColor(tone: "positive" | "negative") {
  return tone === "negative" ? "#E15B4A" : "#1F8A4C";
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  stackTight: { gap: 10 },
  decision: { flexDirection: "row", alignItems: "stretch", gap: 12 },
  half: { flex: 1 },
  capture: {
    left: 0,
    opacity: 0,
    position: "absolute",
    top: 0,
    width: 360,
    zIndex: -1,
  },
  sheet: {
    backgroundColor: paper,
    borderRadius: 24,
    gap: 16,
    padding: 20,
    width: 360,
  },
  brand: { alignSelf: "flex-end", color: "#A89880", fontWeight: "700" },
  compass: { alignItems: "center", gap: 12 },
  compassRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
  },
  seat: {
    alignItems: "center",
    backgroundColor: cardFace,
    borderRadius: 20,
    gap: 4,
    minHeight: 148,
    paddingHorizontal: 8,
    paddingVertical: 14,
    width: 108,
  },
  seatGap: { width: 108 },
  avatar: { fontSize: 22, fontWeight: "700" },
  seatName: { color: palette.muted, fontWeight: "600" },
  seatScore: { fontSize: 28, fontWeight: "700", lineHeight: 34 },
  medal: { color: "#C4A15A", fontSize: 12, fontWeight: "700" },
  rankRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  rankBody: { flex: 1, gap: 4 },
  place: { color: palette.muted, fontWeight: "700", width: 36 },
  person: { flexShrink: 1, fontWeight: "700" },
  titleRow: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  rankScore: { fontSize: 22, fontWeight: "700" },
  statCard: {
    backgroundColor: cardFace,
    borderRadius: 16,
    gap: 8,
    padding: 12,
  },
  chip: {
    backgroundColor: "#F3E6C8",
    borderRadius: 999,
    color: "#8A6A2F",
    fontSize: 12,
    fontWeight: "700",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countRow: { flexDirection: "row" },
  count: { alignItems: "center", flex: 1, gap: 2 },
  crown: { fontSize: 12, lineHeight: 16 },
  countValue: { fontSize: 22, fontWeight: "700" },
  transfer: { alignItems: "center", flexDirection: "row", gap: 8 },
  arrow: { color: palette.muted },
  transferAmount: { fontWeight: "700", marginLeft: "auto" },
  empty: { color: palette.muted, textAlign: "center" },
});
