import { useEffect, useRef, useState, type RefObject } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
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
  const [saved, setSaved] = useState(false);
  const [page, setPage] = useState(0);
  const files = useRef<Partial<Record<ShareCard["key"], File>>>({});
  const started = useRef(false);
  const alive = useRef(true);
  const current = cards[page] ?? cards[0];

  useEffect(() => {
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    void capture();
  }, [ready]);

  async function capture() {
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      const directory = new Directory(Paths.cache, "share");
      if (!directory.exists) directory.create();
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
        files.current[card.key] = destination;
      }
      if (alive.current) setSaved(true);
    } catch {
      if (alive.current) setError("未能輸出這四張圖片。");
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  async function shareCurrent() {
    const file = current ? files.current[current.key] : undefined;
    if (!file) {
      setError("未能輸出這四張圖片。");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await File.preview([file]);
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
        左右掃換下一張。每張只出現一次。
      </ThemedText>
      <PhotoStrip cards={cards} page={page} onPage={setPage} />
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
              void capture();
            }}
            style={styles.half}
          />
        ) : (
          <Action
            label="分享"
            primary
            disabled={busy || !saved}
            onPress={() => {
              void shareCurrent();
            }}
            style={styles.half}
          />
        )}
        <Action label="取消" onPress={onClose} style={styles.half} />
      </View>
      {busy ? <ActivityIndicator color={palette.primary} /> : null}
    </View>
  );
}

const sheetWidth = 360;

function PhotoStrip({
  cards,
  page,
  onPage,
}: {
  cards: ShareCard[];
  page: number;
  onPage: (page: number) => void;
}) {
  const [pageWidth, setPageWidth] = useState(0);
  const [heights, setHeights] = useState<Partial<Record<ShareCard["key"], number>>>({});
  const scale = pageWidth > 0 ? pageWidth / sheetWidth : 1;
  const current = cards[page];
  const currentHeight = current ? (heights[current.key] ?? 0) : 0;
  const frameHeight = currentHeight > 0 ? Math.ceil(currentHeight * scale) : undefined;

  return (
    <View
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.width);
        setPageWidth((width) => (width === next ? width : next));
      }}
    >
      {pageWidth > 0 ? (
        <ScrollView
          horizontal
          pagingEnabled
          bounces={false}
          directionalLockEnabled
          disableIntervalMomentum
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={pageWidth}
          snapToAlignment="start"
          style={frameHeight ? { height: frameHeight, overflow: "hidden" } : { overflow: "hidden" }}
          onMomentumScrollEnd={(event) => {
            const next = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
            onPage(Math.max(0, Math.min(cards.length - 1, next)));
          }}
        >
          {cards.map((card) => (
            <View
              key={card.key}
              style={[
                styles.page,
                {
                  width: pageWidth,
                  height: heights[card.key] ? Math.ceil(heights[card.key] * scale) : frameHeight,
                },
              ]}
            >
              <View
                style={{ width: sheetWidth, transform: [{ scale }], transformOrigin: "top center" }}
                onLayout={(event) => {
                  const next = Math.ceil(event.nativeEvent.layout.height);
                  setHeights((currentHeights) =>
                    currentHeights[card.key] === next ? currentHeights : { ...currentHeights, [card.key]: next },
                  );
                }}
              >
                <ShareCardView card={card} />
              </View>
            </View>
          ))}
        </ScrollView>
      ) : null}
      {current ? (
        <ThemedText type="small" style={styles.pageLabel}>
          {current.title} {page + 1}/{cards.length}
        </ThemedText>
      ) : null}
      <View style={styles.dots}>
        {cards.map((card, dot) => (
          <View key={card.key} style={[styles.dot, dot === page && styles.dotOn]} />
        ))}
      </View>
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
        <View key={row.name} style={styles.rankCard}>
          <ThemedText style={[styles.place, row.crown && styles.placeFirst]}>
            {row.crown ? "1" : row.place}
          </ThemedText>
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
                <ThemedText style={[styles.crown, count.crowned && styles.crownOn]}>
                  {count.crowned ? "王" : " "}
                </ThemedText>
                <ThemedText style={[styles.countValue, count.crowned && styles.countCrowned]}>
                  {count.value}
                </ThemedText>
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
  return <ThemedText style={styles.chip}>{title}</ThemedText>;
}

function toneColor(tone: "positive" | "negative") {
  return tone === "negative" ? palette.negative : palette.positive;
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  stackTight: { gap: 10 },
  decision: { flexDirection: "row", alignItems: "stretch", gap: 12 },
  half: { flex: 1 },
  page: { overflow: "hidden", alignItems: "center" },
  pageLabel: { color: palette.primary, fontWeight: "700", textAlign: "center" },
  dots: { flexDirection: "row", justifyContent: "center", gap: 8, paddingTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.line },
  dotOn: { backgroundColor: palette.primary },
  capture: {
    left: 0,
    opacity: 0,
    position: "absolute",
    top: 0,
    width: 360,
    zIndex: -1,
  },
  sheet: {
    backgroundColor: palette.background,
    borderColor: palette.line,
    borderRadius: 20,
    borderTopColor: palette.primary,
    borderTopWidth: 4,
    borderWidth: 1,
    gap: 16,
    padding: 20,
    width: 360,
  },
  brand: { alignSelf: "flex-end", color: palette.primary, fontWeight: "700" },
  compass: { alignItems: "center", gap: 12 },
  compassRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
  },
  seat: {
    alignItems: "center",
    backgroundColor: palette.surface,
    borderColor: palette.line,
    borderRadius: 14,
    borderWidth: 1,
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
  rankCard: {
    alignItems: "center",
    backgroundColor: palette.surface,
    borderColor: palette.line,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    padding: 12,
  },
  rankRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  rankBody: { flex: 1, gap: 4 },
  place: { color: palette.muted, fontWeight: "700", width: 36 },
  placeFirst: { color: palette.primary, fontSize: 22 },
  person: { flexShrink: 1, fontWeight: "700" },
  titleRow: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  rankScore: { fontSize: 22, fontWeight: "700" },
  statCard: {
    backgroundColor: palette.surface,
    borderColor: palette.line,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  chip: {
    backgroundColor: palette.selected,
    borderRadius: 6,
    color: palette.primary,
    fontSize: 12,
    fontWeight: "700",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countRow: { flexDirection: "row" },
  count: { alignItems: "center", flex: 1, gap: 2 },
  crown: { color: palette.surface, fontSize: 12, fontWeight: "700", lineHeight: 16 },
  crownOn: { color: palette.primary },
  countValue: { fontSize: 22, fontWeight: "700" },
  countCrowned: { color: palette.primary },
  transfer: {
    alignItems: "center",
    backgroundColor: palette.surface,
    borderColor: palette.line,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    padding: 12,
  },
  arrow: { color: palette.primary, fontWeight: "700" },
  transferAmount: { color: palette.primary, fontWeight: "700", marginLeft: "auto" },
  empty: { color: palette.muted, textAlign: "center" },
});
