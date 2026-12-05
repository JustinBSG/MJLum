import { useEffect, useRef, useState, type RefObject } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { captureRef } from "react-native-view-shot";

import { ui } from "@/locale";
import { shareCards, shareFileName, type ShareCard, type ShareLine } from "@/session/share-cards";
import type { Session } from "@/session/types";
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
        輸出現時賽果、詳細記錄、統計數據和找數四張圖片。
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
    <View ref={cardRef as never} collapsable={false} style={styles.card}>
      <ThemedText type="small" style={styles.brand}>
        {ui.appName}
      </ThemedText>
      <ThemedText type="subtitle">{card.title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {card.subtitle}
      </ThemedText>
      {card.empty ? <ThemedText>{card.empty}</ThemedText> : null}
      {card.lines.map((line, index) => (
        <ShareRow key={`${card.key}-${index}`} line={line} />
      ))}
    </View>
  );
}

function ShareRow({ line }: { line: ShareLine }) {
  const color =
    line.tone === "positive"
      ? palette.positive
      : line.tone === "negative"
        ? palette.negative
        : line.tone === "muted"
          ? palette.muted
          : palette.ink;
  return (
    <View style={styles.row}>
      <ThemedText style={{ flex: 1, color }}>{line.label}</ThemedText>
      {line.value ? (
        <ThemedText style={[styles.value, { color }]}>{line.value}</ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  decision: { flexDirection: "row", alignItems: "stretch", gap: 12 },
  half: { flex: 1 },
  card: {
    backgroundColor: palette.surface,
    borderColor: palette.line,
    borderRadius: 20,
    borderWidth: 1,
    gap: 8,
    padding: 16,
  },
  capture: {
    left: 0,
    opacity: 0,
    position: "absolute",
    top: 0,
    width: 360,
    zIndex: -1,
  },
  brand: { color: palette.primary, fontWeight: "700" },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  value: { fontVariant: ["tabular-nums"], fontWeight: "700" },
});
