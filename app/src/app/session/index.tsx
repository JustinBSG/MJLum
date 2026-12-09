import { DiceRoller } from "@/components/dice-roller";
import { ShareResults } from "@/components/share-results";
import { LedgerControls, LedgerTable } from "@/components/ledger-table";
import { router, Stack, useFocusEffect, type Href } from "expo-router";
import {
  useCallback,
  useMemo,
  useRef,
  useEffect,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import {
  AccessibilityInfo,
  LayoutAnimation,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Dices,
  Grid2X2,
  History,
  Home,
  Share2,
  Wallet,
  ChartNoAxesColumn,
  Plus,
  Ellipsis,
  Undo2,
  X,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  ArrowLeftRight,
} from "lucide-react-native";
import { MODAL_SUPPORTED_ORIENTATIONS, useIPadLayout } from "@/hooks/use-ipad-layout";
import {
  GlassBackButton,
  GlassPillButton,
  GlassSurface,
} from "@/components/glass-surface";
import { Action, palette } from "@/components/table-ui";
import { NumberField as TextInput } from "@/components/number-field";
import {
  SettlementSummary,
  StatisticsSummary,
} from "@/components/session-summary";
import { SessionTabBar } from "@/components/session-tab-bar";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { APP_LOCALE } from "@/locale";
import { useRuleRepository } from "@/rules/repository";
import { formatAmount, formatMultiplier, selfDrawAmount } from "@/rules/setup";
import { Score } from "@/score/score";
import {
  eligibleJackpotIds,
  formatWinPreview,
  previewWin,
  recordDraw,
  recordWin,
  splitJackpot,
  winRefusal,
} from "@/session/hand";
import { reviseEntry } from "@/session/history";
import { useSessionRepository } from "@/session/repository";

import { clearRoster, stageRoster } from "@/session/pending-roster";

import {
  addReserve,
  adjustScore,
  canRemovePlayer,
  compassLabel,
  compassWindForSeat,
  formatBalance,
  formatDealerBadge,
  formatStartDate,
  formatWind,
  markPoolTransfer,
  nextDealerId,
  removePlayer,
  renamePlayer,
  reopenSession,
  resumeSession,
  seatedPlayerIds,
  selectDealer,
  sessionStatusLabel,
  setSessionTitle,
  substitute,
  swapSeats,
  completeSession,
  pauseSession,
  redoLatest,
  undoLatest,
  voidSession,
  type LedgerEmphasis,
} from "@/session/session";
import type { Session } from "@/session/types";

type Panel =
  | "win"
  | "draw"
  | "swap"
  | "roster"
  | "dealer"
  | "undo"
  | "fresh"
  | "pool"
  | "split"
  | "settle"
  | "stats"
  | "dice"
  | "rules"
  | "life"
  | "revise"
  | "adjust"
  | "ledger"
  | null;
type Payer = "self-draw" | string | null;

function isPopup(panel: Panel): boolean {
  return (
    panel === "win" ||
    panel === "swap" ||
    panel === "roster" ||
    panel === "dealer" ||
    panel === "fresh" ||
    panel === "pool" ||
    panel === "split" ||
    panel === "dice" ||
    panel === "rules" ||
    panel === "life" ||
    panel === "revise" ||
    panel === "adjust"
  );
}

export default function SessionScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight, isWideLandscape } = useIPadLayout();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const lastScrollY = useRef(0);
  const [barMinimized, setBarMinimized] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [more, setMore] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [special, setSpecial] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const repo = useSessionRepository();
  const rulesRepo = useRuleRepository();
  const [session, setSession] = useState<Session | null>(null);
  const [panel, setPanelState] = useState<Panel>(null);
  function setPanel(next: Panel) {
    setMore(false);
    setBarMinimized(false);
    lastScrollY.current = 0;
    setPanelState(next);
  }

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (live) setReduceMotion(enabled);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => setReduceMotion(enabled),
    );
    return () => {
      live = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    lastScrollY.current = 0;
  }, [panel]);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = setTimeout(() => setSavedNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [savedNotice]);
  const [reserveName, setReserveName] = useState("");
  const [reservesOpen, setReservesOpen] = useState(false);
  const [incomingId, setIncomingId] = useState<string | null>(null);
  const [seatIndex, setSeatIndex] = useState<number | null>(null);
  const [billToOriginal, setBillToOriginal] = useState(false);
  const [rosterPlayerId, setRosterPlayerId] = useState<string | null>(null);
  const [rosterName, setRosterName] = useState("");
  const [swapA, setSwapA] = useState<number | null>(null);
  const [swapB, setSwapB] = useState<number | null>(null);
  const [dealerId, setDealerId] = useState<string | null>(null);
  const [resetConsecutive, setResetConsecutive] = useState(true);
  const [restartWind, setRestartWind] = useState(false);
  const [reusePlayers, setReusePlayers] = useState(false);
  const [reuseRules, setReuseRules] = useState(false);
  const [freshNotice, setFreshNotice] = useState<string | null>(null);
  const [direction, setDirection] = useState<"forward" | "reverse">("reverse");
  const [emphasis, setEmphasis] = useState<LedgerEmphasis>("events");
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const [fanText, setFanText] = useState("");
  const [payer, setPayer] = useState<Payer>(null);
  const [multi, setMulti] = useState(false);
  const [winnerIds, setWinnerIds] = useState<string[]>([]);
  const [selectedWinnerId, setSelectedWinnerId] = useState<string | null>(null);
  const [fans, setFans] = useState<Record<string, string>>({});
  const [falseWin, setFalseWin] = useState(false);
  const [falseWinAsSelfDraw, setFalseWinAsSelfDraw] = useState(false);
  const [discarderPaysSelfDraw, setDiscarderPaysSelfDraw] = useState(false);
  const [discarderPaysLoss, setDiscarderPaysLoss] = useState(false);
  const [winNotice, setWinNotice] = useState<string | null>(null);
  const [takeJackpot, setTakeJackpot] = useState(false);
  const [splitIds, setSplitIds] = useState<string[]>([]);

  const [lifeError, setLifeError] = useState<string | null>(null);
  const [sessionTitle, setSessionTitleText] = useState("");
  const [reviseId, setReviseId] = useState<string | null>(null);
  const [reviseFan, setReviseFan] = useState("");
  const [limitHand, setLimitHand] = useState(false);

  const [adjustPlayerId, setAdjustPlayerId] = useState<string | null>(null);
  const [adjustText, setAdjustText] = useState("");
  const [adjustNote, setAdjustNote] = useState("");

  useFocusEffect(
    useCallback(() => {
      let live = true;
      repo.getOpen().then((open) => {
        if (!live) return;
        if (!open) {
          router.replace("/session/seat" as Href);
          return;
        }
        setSession(open);
      });
      return () => {
        live = false;
      };
    }, [repo]),
  );

  async function persist(next: Session) {
    setSession(next);
    await repo.saveOpen(next);
  }

  function openPool() {
    setSplitIds([]);
    setPanel("pool");
  }

  async function confirmSplit() {
    if (!session || splitIds.length === 0) return;
    const next = splitJackpot(session, splitIds);
    if (next === session) return;
    setSplitIds([]);
    setPanel(null);
    await persist(next);
  }

  async function addNamedReserve() {
    if (!session) return;
    const next = addReserve(session, reserveName);
    if (next === session) return;
    const added = next.players[next.players.length - 1];
    if (added) setIncomingId(added.id);
    setReserveName("");
    await persist(next);
  }

  async function confirmSwap() {
    if (!session || incomingId === null || seatIndex === null) return;
    const next = substitute(session, incomingId, seatIndex, billToOriginal);
    if (next === session) return;
    setIncomingId(null);
    setSeatIndex(null);
    setBillToOriginal(false);
    setPanel(null);
    await persist(next);
  }

  async function confirmDealer() {
    if (!session || !dealerId) return;
    await persist(
      selectDealer(session, dealerId, resetConsecutive, restartWind),
    );
    setPanel(null);
  }

  async function confirmDraw() {
    if (!session) return;
    await persist(recordDraw(session));
    setPanel(null);
  }

  async function confirmUndo() {
    if (!session) return;
    await persist(undoLatest(session));
    setPanel(null);
  }

  async function confirmRedo() {
    if (!session) return;
    setMore(false);
    await persist(redoLatest(session));
  }

  async function confirmRevise() {
    if (!session || !reviseId) return;
    const entry = session.ledger.find((item) => item.id === reviseId);
    if (!entry?.action || entry.action.type !== "win") {
      setLifeError(entry ? `未能重算「${entry.label}」` : "找不到這筆記錄");
      return;
    }
    const fan = readFan(reviseFan);
    if (fan === null) return;
    const revised = reviseEntry(session, reviseId, {
      type: "win",
      input: { ...entry.action.input, fan },
    });
    if ("error" in revised) {
      setLifeError(revised.error);
      return;
    }
    setLifeError(null);
    setReviseId(null);
    setReviseFan("");
    setPanel(null);
    await persist(revised.session);
  }

  async function confirmFresh(carry = false) {
    if (!session) return;
    const poolLeft = !Score.fromString(session.pool).equals(
      Score.fromString("0"),
    );
    if (poolLeft && !carry) {
      setFreshNotice(
        "彩池尚未分配。請先分配、明確轉入新局，或取消以繼續舊局。",
      );
      return;
    }
    setFreshNotice(null);
    const source = carry ? markPoolTransfer(session) : session;
    const carried = carry ? session.pool : "0";
    if (reusePlayers && reuseRules) {
      const next = reopenSession(source, new Date().toISOString(), carried);
      const { outboundPool: _pool, ...archived } = source;
      await repo.saveOpen(archived);
      await repo.archiveOpen();
      await repo.saveOpen(next);
      setSession(next);
      setPanel(null);
      return;
    }
    if (reusePlayers) stageRoster(session);
    else clearRoster();
    if (!reusePlayers && reuseRules) await rulesRepo.setActive(session.rules);
    await repo.saveOpen(source);
    await repo.archiveOpen();
    setSession(null);
    setPanel(null);
    router.replace(
      (reusePlayers
        ? "/rules"
        : reuseRules
          ? "/session/seat"
          : "/rules") as Href,
    );
  }

  function openDealer() {
    setDealerId(
      session?.dealerId ??
        session?.seats.find((seat) => seat.playerId)?.playerId ??
        null,
    );
    setResetConsecutive(true);
    setRestartWind(false);
    setPanel("dealer");
  }

  function openFresh() {
    setReusePlayers(false);
    setReuseRules(false);
    setPanel("fresh");
  }

  function openDice() {
    setPanel("dice");
  }

  function openSwap() {
    setSeatIndex(null);
    setIncomingId(null);
    setReserveName("");
    setBillToOriginal(false);
    setPanel("swap");
  }

  function openAdjust() {
    setAdjustPlayerId(null);
    setAdjustText("");
    setAdjustNote("");
    setPanel("adjust");
  }

  function openRoster() {
    setRosterPlayerId(null);
    setRosterName("");
    setSwapA(null);
    setSwapB(null);
    setPanel("roster");
  }

  function openRevise() {
    setLifeError(null);
    const latestWin = [...(session?.ledger ?? [])]
      .reverse()
      .find((entry) => entry.action?.type === "win");
    setReviseId(latestWin?.id ?? null);
    setReviseFan(
      latestWin?.action?.type === "win"
        ? String(latestWin.action.input.fan)
        : "",
    );
    setPanel("revise");
  }

  function openWin() {
    setSpecial(false);
    setSavedNotice(null);
    setWinnerId(null);
    setFanText("");
    setPayer(null);
    setMulti(false);
    setWinnerIds([]);
    setSelectedWinnerId(null);
    setFans({});
    setFalseWin(false);
    setFalseWinAsSelfDraw(false);
    setDiscarderPaysSelfDraw(false);
    setDiscarderPaysLoss(false);
    setWinNotice(null);
    setTakeJackpot(false);
    setLimitHand(false);
    setPanel("win");
  }

  function toggleMulti() {
    if (multi) {
      setMulti(false);
      setWinNotice(null);
      if (selectedWinnerId) {
        setWinnerId(selectedWinnerId);
        setFanText(fans[selectedWinnerId] ?? "");
      }
      return;
    }
    if (discarderPaysSelfDraw || discarderPaysLoss) {
      setWinNotice("請先取消包付，先可以開一炮多響");
      return;
    }
    setWinNotice(null);
    setMulti(true);
    setLimitHand(false);
    setTakeJackpot(false);
    if (payer === "self-draw") setPayer(null);
    if (winnerId) {
      setWinnerIds([winnerId]);
      setSelectedWinnerId(winnerId);
      setFans({ [winnerId]: fanText });
    } else {
      setWinnerIds([]);
      setSelectedWinnerId(null);
    }
  }

  function chooseWinner(playerId: string) {
    if (!multi) {
      setWinnerId(playerId);
      if (payer === playerId) setPayer(null);
      return;
    }
    if (
      (discarderPaysSelfDraw || discarderPaysLoss) &&
      !winnerIds.includes(playerId)
    ) {
      setWinNotice("請先取消包付，先可以加入另一個贏家");
      return;
    }
    if (payer === playerId) setPayer(null);
    if (
      !winnerIds.includes(playerId) &&
      winnerIds.length >= (session?.seats.length ?? 4) - 1
    )
      return;
    setSelectedWinnerId(playerId);
    if (!winnerIds.includes(playerId)) setWinnerIds([...winnerIds, playerId]);
  }

  function toggleFalseWin() {
    if (!falseWin) {
      if (multi && selectedWinnerId) {
        setWinnerId(selectedWinnerId);
        setFanText(fans[selectedWinnerId] ?? "");
      }
      setMulti(false);
      setDiscarderPaysSelfDraw(false);
      setDiscarderPaysLoss(false);
      setTakeJackpot(false);
      setLimitHand(false);
    }
    setFalseWin((current) => !current);
  }

  function toggleLimitHand() {
    setLimitHand((current) => {
      if (!current) {
        setFalseWin(false);
        setMulti(false);
      }
      return !current;
    });
  }

  function toggleCoverSelfDraw() {
    if (multi) return;
    setWinNotice(null);
    setDiscarderPaysSelfDraw((current) => {
      if (!current) {
        setDiscarderPaysLoss(false);
        if (payer === "self-draw") setPayer(null);
      }
      return !current;
    });
  }

  function toggleCoverLoss() {
    if (multi) return;
    setWinNotice(null);
    setDiscarderPaysLoss((current) => {
      if (!current) {
        setDiscarderPaysSelfDraw(false);
        if (payer === "self-draw") setPayer(null);
      }
      return !current;
    });
  }

  async function confirmAdjust() {
    if (!session || !adjustPlayerId) return;
    const note = adjustNote.trim();
    if (note === "") return;
    let next;
    try {
      next = adjustScore(session, adjustPlayerId, adjustText, note);
    } catch {
      return;
    }
    if (next === session) return;
    setAdjustPlayerId(null);
    setAdjustText("");
    setAdjustNote("");
    setPanel(null);
    await persist(next);
  }

  async function confirmWin() {
    if (!session) return;
    if (falseWin) {
      if (!winnerId) return;
      const fan = readFan(fanText);
      if (fan === null) return;
      const next = recordWin(session, {
        winnerId,
        fan,
        discarderId: null,
        falseWin: true,
        falseWinAsSelfDraw,
      });
      if (next === session) return;
      setPanel(null);
      await persist(next);
      return;
    }
    if (payer === null) return;
    if (multi) {
      if (discarderPaysSelfDraw || discarderPaysLoss) return;
      if (!selectedWinnerId || payer === "self-draw") return;
      const fan = readFan(fans[selectedWinnerId] ?? "");
      if (fan === null) return;
      const also = winnerIds.flatMap((id) => {
        if (id === selectedWinnerId) return [];
        const value = readFan(fans[id] ?? "");
        return value === null ? [] : [{ playerId: id, fan: value }];
      });
      if (
        also.length !== winnerIds.filter((id) => id !== selectedWinnerId).length
      )
        return;
      const next = recordWin(session, {
        winnerId: selectedWinnerId,
        fan,
        discarderId: payer,
        also,
      });
      if (next === session) return;
      setPanel(null);
      await persist(next);
      return;
    }
    if (!winnerId || payer === null) return;
    const fan = limitHand ? session.rules.maxFan : readFan(fanText);
    if (fan === null) return;
    const next = recordWin(session, {
      winnerId,
      fan,
      discarderId: payer === "self-draw" ? null : payer,
      discarderPaysSelfDraw,
      discarderPaysLoss,
      takeJackpot: session.rules.jackpotEnabled && takeJackpot,
      limitHand,
    });
    if (next === session) return;
    setPanel(null);
    setSavedNotice("已記錄這手，分數已更新。");
    await persist(next);
  }

  const seated = session
    ? new Set(seatedPlayerIds(session))
    : new Set<string>();
  const reserves =
    session?.players.filter((player) => !seated.has(player.id)) ?? [];
  const previewWinnerId = multi ? selectedWinnerId : winnerId;
  const previewFan = limitHand
    ? (session?.rules.maxFan ?? null)
    : multi
      ? selectedWinnerId
        ? readFan(fans[selectedWinnerId] ?? "")
        : null
      : readFan(fanText);
  const also = multi
    ? winnerIds.flatMap((id) => {
        if (id === selectedWinnerId) return [];
        const value = readFan(fans[id] ?? "");
        return value === null ? [] : [{ playerId: id, fan: value }];
      })
    : [];
  const alsoComplete =
    !multi ||
    also.length === winnerIds.filter((id) => id !== selectedWinnerId).length;
  const winPreview =
    session &&
    previewWinnerId &&
    previewFan !== null &&
    alsoComplete &&
    (falseWin || payer !== null)
      ? previewWin(session, {
          winnerId: previewWinnerId,
          fan: previewFan,
          discarderId:
            falseWin || payer === "self-draw" || payer === null ? null : payer,
          also: falseWin ? [] : also,
          falseWin,
          falseWinAsSelfDraw,
          discarderPaysSelfDraw,
          discarderPaysLoss,
          takeJackpot:
            session.rules.jackpotEnabled && !falseWin && !multi && takeJackpot,
          limitHand,
        })
      : null;

  function compassCard(wind: "east" | "south" | "west" | "north") {
    if (!session) return null;
    const seat = session.seats.find(
      (item) => compassWindForSeat(session, item.index) === wind,
    );
    const player = session.players.find((item) => item.id === seat?.playerId);
    if (!seat || !player) return null;
    const dealer = session.rules.trackDealer && player.id === session.dealerId;
    const scoreSign = Score.fromString(player.balance).compare(Score.fromString("0"));
    return (
        <View
          accessibilityLabel={`${compassLabel(wind)}，${player.name}，${formatBalance(player.balance)}`}
          style={[
            styles.scoreCard,
            styles.compassCard,
            dealer && styles.compassDealer,
          ]}
        >
          {dealer ? (
            <ThemedText type="small" style={[styles.badge, styles.compassBadge]}>
              {formatDealerBadge(session.dealerMark)}
            </ThemedText>
          ) : null}
          <ThemedText type="small" themeColor="textSecondary" style={styles.compassCenter}>
            {compassLabel(wind)}
          </ThemedText>
          <ThemedText style={[styles.compassName, styles.compassCenter]}>
            {player.name}
          </ThemedText>
          <ThemedText
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
            style={[
              styles.score,
              styles.compassScore,
              styles.compassCenter,
              {
                color:
                  scoreSign < 0
                    ? palette.negative
                    : scoreSign > 0
                      ? palette.positive
                      : palette.ink,
              },
            ]}
          >
          {formatBalance(player.balance)}
        </ThemedText>
      </View>
    );
  }

  const showTable =
    panel === null || panel === "draw" || panel === "undo" || isPopup(panel);

  const contentWidth = Math.min(720, windowWidth) - 32;
  const reservedHeight = insets.top + insets.bottom + 296;
  const availableCompassHeight = Math.max(240, windowHeight - reservedHeight);
  const maxTileHeight = Math.floor((availableCompassHeight - 24) / 3);
  const maxTileWidthFromHeight = Math.floor(maxTileHeight * (19 / 26));
  const maxTileWidthFromWidth = Math.floor(contentWidth * 0.28);
  const tileWidth = Math.max(
    84,
    Math.min(156, maxTileWidthFromWidth, maxTileWidthFromHeight),
  );
  const tileHeight = Math.round(tileWidth * (26 / 19));
  const needsTableScroll = tileHeight * 3 + 24 > availableCompassHeight + 12;
  const compassMaxWidth = Math.min(contentWidth, tileWidth * 3 + 180);

  const ipadAvailableHeight = Math.max(360, windowHeight - insets.top - insets.bottom - 148);
  const ipadMaxTileHeight = Math.floor((ipadAvailableHeight - 24) / 3);
  const ipadTileWidth = Math.max(
    96,
    Math.min(148, Math.floor(ipadMaxTileHeight * (19 / 26))),
  );
  const ipadTileHeight = Math.round(ipadTileWidth * (26 / 19));
  const ipadCompassMaxWidth = Math.min(620, ipadTileWidth * 3 + 220);
  const ipadRailWidth = Math.min(380, Math.max(340, Math.round(windowWidth * 0.34)));
  const latestLedger = session?.ledger[session.ledger.length - 1] ?? null;

  const activeTitle = showTable
    ? "現時牌局"
    : panel === "settle"
      ? "找數"
      : panel === "stats"
        ? "統計數據"
        : "詳細記錄";

  const activeTabKey: (typeof SESSION_TABS)[number]["key"] = showTable
    ? null
    : panel === "ledger" || panel === "settle" || panel === "stats"
      ? panel
      : null;

  const topChromeActions = (
    <GlassSurface style={styles.topGlassGroup}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="首頁"
        onPress={() => router.replace("/")}
        style={({ pressed }) => [
          styles.topGlassItem,
          pressed && { opacity: 0.75 },
        ]}
      >
        <Home size={18} color={palette.primary} aria-hidden />
        <ThemedText style={styles.topGlassText}>首頁</ThemedText>
      </Pressable>
      <View style={styles.topGlassDivider} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="更多"
        onPress={() => setMore(true)}
        style={({ pressed }) => [
          styles.topGlassItem,
          pressed && { opacity: 0.75 },
        ]}
      >
        <Ellipsis size={18} color={palette.primary} aria-hidden />
        <ThemedText style={styles.topGlassText}>更多</ThemedText>
      </Pressable>
    </GlassSurface>
  );

  function renderCompass(
    w: number,
    h: number,
    maxW: number,
    includeReserveSlot: boolean,
  ) {
    if (!session) return null;
    return (
      <View style={[styles.compass, { maxWidth: maxW }]}>
        <View style={styles.compassEnd}>
          <View style={{ width: w, height: h }}>{compassCard("north")}</View>
        </View>
        <View style={styles.compassMiddle}>
          <View style={{ width: w, height: h }}>{compassCard("west")}</View>
          <View style={styles.tableCenter}>
            {session.rules.trackDealer ? (
              <ThemedText style={styles.centerWind}>
                {formatWind(session.roundWind, session.seatWind)}
              </ThemedText>
            ) : null}
            {session.rules.trackDealer ? (
              <GlassSurface style={styles.centerWindsGlass}>
                {(
                  [
                    ["east", "東"],
                    ["south", "南"],
                    ["west", "西"],
                    ["north", "北"],
                  ] as const
                ).map(([wind, label]) => (
                  <View
                    key={wind}
                    style={[
                      styles.centerWindChip,
                      session.seatWind === wind && {
                        backgroundColor: palette.primary,
                      },
                    ]}
                  >
                    <ThemedText
                      type="small"
                      style={{
                        fontWeight: "700",
                        color:
                          session.seatWind === wind ? "#FFFFFF" : palette.muted,
                      }}
                    >
                      {label}
                    </ThemedText>
                  </View>
                ))}
              </GlassSurface>
            ) : null}
            {session.rules.jackpotEnabled ? (
              panel === null && seated.size > 0 ? (
                <Choice
                  label={`彩池 ${formatBalance(session.pool)}`}
                  onPress={openPool}
                  selected={false}
                  style={styles.centerChoice}
                />
              ) : (
                <ThemedText type="small">
                  {`彩池 ${formatBalance(session.pool)}`}
                </ThemedText>
              )
            ) : null}
          </View>
          <View style={{ width: w, height: h }}>{compassCard("east")}</View>
        </View>
        <View style={styles.compassSouth}>
          <View style={{ width: w, height: h }}>{compassCard("south")}</View>
          {includeReserveSlot ? (
            <View style={[styles.reserveSlot, { width: w }]}>
              <Action
                label="未入座"
                onPress={() => setReservesOpen(true)}
                style={styles.reserveButton}
              />
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      {savedNotice ? (
        <GlassSurface tintColor={palette.positiveTint} style={styles.noticeBar}>
          <ThemedText accessibilityLiveRegion="polite" style={styles.noticeText}>
            {savedNotice}
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="關閉"
            hitSlop={8}
            onPress={() => setSavedNotice(null)}
          >
            <X color={palette.positive} size={18} aria-hidden />
          </Pressable>
        </GlassSurface>
      ) : null}
      {session && isWideLandscape ? (
        <View style={styles.ipadTopBar}>
          <View style={styles.ipadTopLeft}>
            <ThemedText type="title" numberOfLines={1}>
              {activeTitle}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {`${formatStartDate(session.startedAt)} · 第 ${session.handCount} 手 · ${sessionStatusLabel(session.status)}`}
            </ThemedText>
          </View>
          <SessionTabBar
            tabs={SESSION_TABS}
            activeKey={activeTabKey}
            variant="top"
            onSelect={(next) => setPanel(next)}
          />
          <View style={styles.ipadTopRight}>{topChromeActions}</View>
        </View>
      ) : null}
      {session && isWideLandscape && showTable ? (
        <View style={[styles.ipadStageWrap, { paddingBottom: Math.max(16, insets.bottom) }]}>
          <View style={styles.ipadStageRow}>
            <View style={styles.ipadCompassStage}>
              {session.pendingRules ? (
                <ThemedText
                  accessibilityLanguage={APP_LOCALE}
                  type="small"
                  style={{ color: palette.primary, fontWeight: "600" }}
                >{`下一手 ${session.pendingRules.name}`}</ThemedText>
              ) : null}
              {renderCompass(ipadTileWidth, ipadTileHeight, ipadCompassMaxWidth, false)}
            </View>
            <View style={[styles.ipadRightRail, { width: ipadRailWidth }]}>
              <View style={styles.ipadRailCard}>
                {session.status === "playing" ? (
                  <>
                    <Action
                      label="食糊記分"
                      primary
                      icon={Plus}
                      onPress={openWin}
                      style={{ minHeight: 58 }}
                    />
                    <View style={styles.decision}>
                      <Action
                        label="流局"
                        onPress={() => setPanel("draw")}
                        style={styles.half}
                      />
                      <Action
                        label="還原"
                        icon={Undo2}
                        disabled={!session.ledger.length}
                        onPress={() => setPanel("undo")}
                        style={styles.half}
                      />
                    </View>
                  </>
                ) : session.status === "paused" ? (
                  <Action
                    label="繼續牌局"
                    primary
                    onPress={() => persist(resumeSession(session))}
                  />
                ) : (
                  <ThemedText themeColor="textSecondary">
                    {`此牌局狀態：${sessionStatusLabel(session.status)}`}
                  </ThemedText>
                )}
              </View>

              <View style={styles.ipadRailCard}>
                <ThemedText style={styles.ipadCardHeading}>牌桌控制</ThemedText>
                <View style={styles.ipadControlGrid}>
                  <Action
                    label="換人"
                    onPress={openSwap}
                    style={styles.ipadGridButton}
                  />
                  {session.rules.trackDealer ? (
                    <Action
                      label="莊家設定"
                      onPress={openDealer}
                      style={styles.ipadGridButton}
                    />
                  ) : null}
                  <Action
                    label="新牌局"
                    onPress={openFresh}
                    style={styles.ipadGridButton}
                  />
                  <Action
                    label={reserves.length > 0 ? `未入座 (${reserves.length})` : "未入座"}
                    onPress={() => setReservesOpen(true)}
                    style={styles.ipadGridButton}
                  />
                </View>
              </View>

              <View style={styles.ipadRailCard}>
                <View style={styles.heading}>
                  <View style={styles.ipadRulePill}>
                    <ThemedText type="smallBold" style={{ color: palette.primary }}>
                      {session.rules.name}
                    </ThemedText>
                  </View>
                  {session.title ? (
                    <ThemedText
                      type="small"
                      themeColor="textSecondary"
                      numberOfLines={1}
                      style={{ flexShrink: 1 }}
                    >
                      {session.title}
                    </ThemedText>
                  ) : null}
                </View>
                {latestLedger ? (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                    {`最近：${latestLedger.label}`}
                  </ThemedText>
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    尚未有記分記錄
                  </ThemedText>
                )}
                <View style={styles.decision}>
                  <Action
                    label="擲骰"
                    icon={Dices}
                    onPress={openDice}
                    style={styles.half}
                  />
                  <Action
                    label="分享賽果"
                    icon={Share2}
                    onPress={() => setShareOpen(true)}
                    style={styles.half}
                  />
                </View>
              </View>
            </View>
          </View>
        </View>
      ) : null}
      {session && panel === "ledger" ? (
        <View
          style={[
            styles.ledgerShell,
            isWideLandscape && styles.ledgerShellLandscape,
            { paddingBottom: (isWideLandscape ? 20 : 88) + insets.bottom },
          ]}
        >
          {!isWideLandscape ? (
            <>
              <View style={styles.heading}>
                <GlassBackButton label="牌桌" onPress={() => setPanel(null)} />
                <View style={{ flex: 1 }}>
                  <ThemedText type="title">{activeTitle}</ThemedText>
                </View>
                <GlassPillButton
                  label="首頁"
                  icon={Home}
                  onPress={() => router.replace("/")}
                />
              </View>
              <View style={styles.ledgerIntro}>
                <ThemedText themeColor="textSecondary">
                  按手次顯示各人事件與分數變化
                </ThemedText>
                <History size={24} color={palette.primary} aria-hidden />
              </View>
              <LedgerControls
                mode={emphasis}
                reverse={direction === "reverse"}
                onMode={setEmphasis}
                onReverse={(next) => setDirection(next ? "reverse" : "forward")}
              />
            </>
          ) : (
            <View style={styles.ledgerToolbarLandscape}>
              <ThemedText themeColor="textSecondary">
                按手次顯示各人事件與分數變化
              </ThemedText>
              <View style={styles.ledgerControlsLandscape}>
                <LedgerControls
                  mode={emphasis}
                  reverse={direction === "reverse"}
                  onMode={setEmphasis}
                  onReverse={(next) => setDirection(next ? "reverse" : "forward")}
                />
              </View>
            </View>
          )}
          <LedgerTable
            session={session}
            mode={emphasis}
            reverse={direction === "reverse"}
            fillViewport
          />
        </View>
      ) : null}
      {session && panel !== "ledger" && (!isWideLandscape || !showTable) ? (
        <ScrollView
          ref={scroll}
          bounces={!isWideLandscape && (!showTable || needsTableScroll)}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          scrollEnabled={isWideLandscape || !showTable || needsTableScroll}
          scrollEventThrottle={16}
          onScroll={(event) => {
            if (showTable || isWideLandscape) return;
            const y = event.nativeEvent.contentOffset.y;
            const delta = y - lastScrollY.current;
            lastScrollY.current = y;
            if ((y <= 16 || delta < -10) && barMinimized) {
              if (!reduceMotion) {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              }
              setBarMinimized(false);
            } else if (y > 40 && delta > 10 && !barMinimized) {
              if (!reduceMotion) {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              }
              setBarMinimized(true);
            }
          }}
          style={styles.tableScroll}
          contentContainerStyle={
            showTable
              ? [styles.tableContent, { paddingBottom: needsTableScroll ? 16 : 8 }]
              : [
                  styles.content,
                  isWideLandscape && styles.contentLandscape,
                  {
                    paddingTop: isWideLandscape ? 8 : 20,
                    paddingBottom: (isWideLandscape ? 32 : 112) + insets.bottom,
                  },
                ]
          }
        >
          {!isWideLandscape ? (
            <View style={styles.heading}>
              {showTable ? (
                <>
                  <View style={{ flex: 1 }}>
                    <ThemedText type="title">現時牌局</ThemedText>
                  </View>
                  {topChromeActions}
                </>
              ) : (
                <>
                  <GlassBackButton label="牌桌" onPress={() => setPanel(null)} />
                  <View style={{ flex: 1 }}>
                    <ThemedText type="title">{activeTitle}</ThemedText>
                  </View>
                  <GlassPillButton
                    label="首頁"
                    icon={Home}
                    onPress={() => router.replace("/")}
                  />
                </>
              )}
            </View>
          ) : null}
          {!isWideLandscape && showTable ? (
            <View style={styles.tableShortcuts}>
              <Action
                label="換人"
                onPress={openSwap}
                style={styles.tableShortcut}
              />
              {session.rules.trackDealer ? (
                <Action
                  label="莊家設定"
                  onPress={openDealer}
                  style={styles.tableShortcut}
                />
              ) : null}
              <Action
                label="新牌局"
                onPress={openFresh}
                style={styles.tableShortcut}
              />
            </View>
          ) : null}
          {!isWideLandscape && showTable ? (
            <ThemedText type="small" themeColor="textSecondary">
              {`${formatStartDate(session.startedAt)} · 第 ${session.handCount} 手 · ${sessionStatusLabel(session.status)}`}
            </ThemedText>
          ) : null}
          {!isWideLandscape && (panel === null || panel === "draw" || panel === "undo") ? (
            <>
              {session.pendingRules ? (
                <ThemedText
                  accessibilityLanguage={APP_LOCALE}
                  type="small"
                >{`下一手 ${session.pendingRules.name}`}</ThemedText>
              ) : null}

              {session.title ? (
                <ThemedText accessibilityLanguage={APP_LOCALE}>
                  {session.title}
                </ThemedText>
              ) : null}

              {renderCompass(tileWidth, tileHeight, compassMaxWidth, true)}
            </>
          ) : null}

          {panel === "settle" ? (
            <SettlementSummary
              session={session}
              onPool={() => {
                setSplitIds([]);
                setPanel("split");
              }}
            />
          ) : null}
          {panel === "stats" ? <StatisticsSummary session={session} /> : null}
          {!isWideLandscape && panel === null && session.status === "paused" ? (
            <Choice
              label="繼續牌局"
              onPress={() => persist(resumeSession(session))}
              selected={false}
            />
          ) : null}
        </ScrollView>
      ) : null}
      {(() => {
        if (!session) return null;
        let popupKey: string | null = null;
        let onClosePopup = () => setPanel(null);
        let popupBody: ReactNode = null;

        if (more) {
          popupKey = "more";
          onClosePopup = () => setMore(false);
          popupBody = (
            <>
              <ThemedText type="subtitle">牌桌工具</ThemedText>
              <View style={styles.row}>
                <Choice
                  label="牌局設定"
                  onPress={() => setPanel("rules")}
                  selected={false}
                />
                <Choice
                  label="調分"
                  onPress={openAdjust}
                  selected={false}
                />
                <Choice
                  label="玩家"
                  onPress={openRoster}
                  selected={false}
                />
                <Choice
                  label="還原分數"
                  onPress={() => setPanel("undo")}
                  selected={false}
                />
                {session.redo.length > 0 ? (
                  <Choice
                    label="重做"
                    onPress={confirmRedo}
                    selected={false}
                  />
                ) : null}
                <Choice
                  label="修改記錄"
                  onPress={openRevise}
                  selected={false}
                />
                <Choice
                  label="牌局"
                  onPress={() => {
                    setLifeError(null);
                    setSessionTitleText(session.title ?? "");
                    setPanel("life");
                  }}
                  selected={false}
                />
                <Choice label="擲骰" onPress={openDice} selected={false} />
                <Choice
                  label="分享賽果"
                  onPress={() => {
                    setMore(false);
                    setShareOpen(true);
                  }}
                  selected={false}
                />
              </View>
              <Action label="關閉" onPress={() => setMore(false)} />
            </>
          );
        } else if (shareOpen) {
          popupKey = "share";
          onClosePopup = () => setShareOpen(false);
          popupBody = (
            <ShareResults session={session} onClose={() => setShareOpen(false)} />
          );
        } else if (reservesOpen) {
          popupKey = "reserves";
          onClosePopup = () => setReservesOpen(false);
          popupBody = (
            <>
              <ThemedText type="subtitle">未入座玩家</ThemedText>
              {reserves.length > 0 ? (
                reserves.map((player) => {
                  const sign = Score.fromString(player.balance).compare(
                    Score.fromString("0"),
                  );
                  return (
                    <View
                      key={player.id}
                      accessible
                      accessibilityLabel={`${player.name}，未入座，累積分數 ${formatBalance(player.balance)}`}
                      style={styles.reserveCard}
                    >
                      <ThemedText style={{ flex: 1, fontWeight: "700" }}>
                        {player.name}
                      </ThemedText>
                      <ThemedText
                        style={{
                          fontWeight: "700",
                          color:
                            sign < 0
                              ? palette.negative
                              : sign > 0
                                ? palette.positive
                                : palette.ink,
                        }}
                      >
                        {formatBalance(player.balance)}
                      </ThemedText>
                    </View>
                  );
                })
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  未有未入座玩家。
                </ThemedText>
              )}
              <Action label="關閉" onPress={() => setReservesOpen(false)} />
            </>
          );
        } else if (panel === "win") {
          popupKey = "win";
          const selectedWinnerName = selectedWinnerId
            ? session.players.find((p) => p.id === selectedWinnerId)?.name
            : undefined;
          const activeSpecialTags = [
            falseWin ? "詐糊" : null,
            limitHand ? "例牌" : null,
            falseWin && falseWinAsSelfDraw ? "賠位自摸" : null,
            !falseWin && multi ? "一炮多響" : null,
            !falseWin && discarderPaysSelfDraw ? "包自摸" : null,
            !falseWin && discarderPaysLoss ? "包輸" : null,
          ].filter((tag): tag is string => tag !== null);
          const winWarnings = [
            winRefusal(session.rules, [
              previewFan ?? NaN,
              ...also.map((item) => item.fan),
            ])
              ? "番數不足"
              : null,
            session.rules.paymentMode === "half-discard" &&
            (discarderPaysSelfDraw || discarderPaysLoss)
              ? "本手包付，半銃分攤不適用"
              : null,
            discarderPaysSelfDraw && discarderPaysLoss
              ? "包自摸同包輸不能同時開"
              : null,
            multi
              ? winnerIds.length < 2
                ? "多響請選至少兩位贏家，並分別填寫番數。"
                : "一炮多響未支援包自摸或包輸"
              : null,
            winNotice,
            limitHand && (falseWin || multi)
              ? "例牌未支援詐糊或一炮多響"
              : null,
          ].filter((msg): msg is string => Boolean(msg));

          const winnerCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>
                  {falseWin ? "1 · 詐糊玩家" : multi ? "1 · 贏家（可多選）" : "1 · 贏家"}
                </ThemedText>
                {multi && selectedWinnerId ? (
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => {
                      const next = winnerIds.filter(
                        (id) => id !== selectedWinnerId,
                      );
                      setWinnerIds(next);
                      setSelectedWinnerId(next[0] ?? null);
                    }}
                  >
                    <ThemedText type="smallBold" style={{ color: palette.negative }}>
                      移除此贏家
                    </ThemedText>
                  </Pressable>
                ) : null}
              </View>
              <View style={styles.winPlayerGrid}>
                {session.seats.map((seat) => {
                  const player = session.players.find(
                    (item) => item.id === seat.playerId,
                  );
                  if (!player) return null;
                  const chosen = multi
                    ? winnerIds.includes(player.id)
                    : winnerId === player.id;
                  const editingThis = multi && player.id === selectedWinnerId;
                  const multiFan = multi ? fans[player.id] : undefined;
                  return (
                    <Pressable
                      key={player.id}
                      accessibilityRole="button"
                      accessibilityLabel={
                        editingThis ? `${player.name} · 番數` : player.name
                      }
                      accessibilityState={{ selected: chosen }}
                      onPress={() => chooseWinner(player.id)}
                      style={({ pressed }) => [
                        styles.winChip,
                        isWideLandscape
                          ? styles.winChipQuarter
                          : styles.winChipHalf,
                        chosen && styles.winChipSelected,
                        editingThis && styles.winChipEditing,
                        pressed && { opacity: 0.75 },
                      ]}
                    >
                      <ThemedText
                        numberOfLines={1}
                        style={[
                          styles.winChipText,
                          chosen && styles.winChipTextSelected,
                        ]}
                      >
                        {player.name}
                      </ThemedText>
                      {multi && chosen ? (
                        <View
                          style={[
                            styles.winMiniBadge,
                            editingThis && styles.winMiniBadgeActive,
                          ]}
                        >
                          <ThemedText
                            style={[
                              styles.winMiniBadgeText,
                              editingThis && { color: "#FFFFFF" },
                            ]}
                          >
                            {multiFan ? `${multiFan}番` : "待選"}
                          </ThemedText>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );

          const fanCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>2 · 番數</ThemedText>
                {multi && selectedWinnerName ? (
                  <View style={styles.winBadge}>
                    <ThemedText type="smallBold" style={{ color: palette.primary }}>
                      {`正設定：${selectedWinnerName}`}
                    </ThemedText>
                  </View>
                ) : limitHand ? (
                  <View style={styles.winBadge}>
                    <ThemedText type="smallBold" style={{ color: palette.primary }}>
                      {`例牌 · ${session.rules.maxFan} 番`}
                    </ThemedText>
                  </View>
                ) : null}
              </View>
              {limitHand ? (
                <View style={styles.winInfoRow}>
                  <ThemedText
                    type="small"
                    style={{ color: palette.primary, fontWeight: "600" }}
                  >
                    {`按滿糊 ${session.rules.maxFan} 番計算`}
                  </ThemedText>
                </View>
              ) : (
                <View accessibilityLabel="選擇番數" style={styles.winFanGrid}>
                  {session.rules.rows
                    .filter(
                      (row) =>
                        row.fan >= session.rules.minFan &&
                        row.fan <= session.rules.maxFan,
                    )
                    .map((row) => {
                      const active = previewFan === row.fan;
                      return (
                        <Pressable
                          key={row.fan}
                          accessibilityRole="button"
                          accessibilityLabel={`${row.fan}番`}
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            if (multi && selectedWinnerId)
                              setFans((current) => ({
                                ...current,
                                [selectedWinnerId]: String(row.fan),
                              }));
                            else setFanText(String(row.fan));
                          }}
                          style={({ pressed }) => [
                            styles.winFanChip,
                            active && styles.winChipSelected,
                            pressed && { opacity: 0.75 },
                          ]}
                        >
                          <ThemedText
                            style={[
                              styles.winFanText,
                              active && styles.winChipTextSelected,
                            ]}
                          >
                            {`${row.fan}番`}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                </View>
              )}
            </View>
          );

          const payerCard = !falseWin ? (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>
                  3 · 自摸 / 出銃
                </ThemedText>
              </View>
              <View style={styles.winOptionGrid}>
                {multi || discarderPaysSelfDraw || discarderPaysLoss ? null : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="自摸"
                    accessibilityState={{ selected: payer === "self-draw" }}
                    onPress={() => setPayer("self-draw")}
                    style={({ pressed }) => [
                      styles.winChip,
                      styles.winChipHalf,
                      payer === "self-draw" && styles.winChipSelected,
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    <ThemedText
                      numberOfLines={1}
                      style={[
                        styles.winChipText,
                        payer === "self-draw" && styles.winChipTextSelected,
                      ]}
                    >
                      自摸
                    </ThemedText>
                  </Pressable>
                )}
                {session.seats.map((seat) => {
                  const player = session.players.find(
                    (item) => item.id === seat.playerId,
                  );
                  const blocked = multi
                    ? winnerIds.includes(player?.id ?? "")
                    : player?.id === winnerId;
                  if (!player || blocked) return null;
                  const active = payer === player.id;
                  return (
                    <Pressable
                      key={`discard-${player.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`出銃者 ${player.name}`}
                      accessibilityState={{ selected: active }}
                      onPress={() => setPayer(player.id)}
                      style={({ pressed }) => [
                        styles.winChip,
                        styles.winChipHalf,
                        active && styles.winChipSelected,
                        pressed && { opacity: 0.75 },
                      ]}
                    >
                      <ThemedText
                        numberOfLines={1}
                        style={[
                          styles.winChipText,
                          active && styles.winChipTextSelected,
                        ]}
                      >
                        {`出銃 · ${player.name}`}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
              {session.rules.jackpotEnabled && !multi ? (
                <>
                  <View style={styles.winDivider} />
                  <Choice
                    label={`領取彩池 ${takeJackpot ? "開" : "關"}`}
                    onPress={() => setTakeJackpot((value) => !value)}
                    selected={takeJackpot}
                  />
                </>
              ) : null}
            </View>
          ) : null;

          const previewCard = (
            <View style={styles.winPreviewCard} accessibilityLiveRegion="polite">
              <View style={styles.winPreviewHeader}>
                <ThemedText style={styles.winSectionTitle}>本手預覽</ThemedText>
                <View style={styles.winTotalWrap}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {falseWin ? "罰則總額" : "本手淨變動"}
                  </ThemedText>
                  <ThemedText style={styles.winTotalValue}>
                    {winPreview ? formatBalance(winPreview.total) : "—"}
                  </ThemedText>
                </View>
              </View>
              {winPreview ? (
                <>
                  <View style={styles.winPreviewLines}>
                    {formatWinPreview(winPreview).map((line) => (
                      <ThemedText
                        key={line}
                        type="small"
                        themeColor="textSecondary"
                        accessibilityLanguage={APP_LOCALE}
                      >
                        {line.replaceAll("Jackpot", "彩池")}
                      </ThemedText>
                    ))}
                  </View>
                  <View style={styles.winDivider} />
                  <View style={styles.winDeltaList}>
                    {winPreview.deltas.map((delta) => {
                      const sign = Score.fromString(delta.delta).compare(
                        Score.fromString("0"),
                      );
                      return (
                        <View key={delta.playerId} style={styles.winDeltaRow}>
                          <ThemedText style={{ fontWeight: "600" }}>
                            {
                              session.players.find(
                                (p) => p.id === delta.playerId,
                              )?.name
                            }
                          </ThemedText>
                          <ThemedText
                            style={[
                              styles.winDeltaAmount,
                              {
                                color:
                                  sign > 0
                                    ? palette.positive
                                    : sign < 0
                                      ? palette.negative
                                      : palette.muted,
                              },
                            ]}
                          >
                            {formatBalance(delta.delta)}
                          </ThemedText>
                        </View>
                      );
                    })}
                  </View>
                </>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  請先揀贏家、番數同派彩方式。
                </ThemedText>
              )}
            </View>
          );

          const warningBanner =
            winWarnings.length > 0 ? (
              <View style={styles.winWarningBox}>
                {winWarnings.map((msg) => (
                  <ThemedText
                    key={msg}
                    type="small"
                    accessibilityLanguage={APP_LOCALE}
                    style={{ color: palette.orangeText, fontWeight: "600" }}
                  >
                    {msg}
                  </ThemedText>
                ))}
              </View>
            ) : null;

          const specialCard = (
            <View style={styles.winCard}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="特殊規則"
                accessibilityState={{ expanded: special }}
                onPress={() => setSpecial((v) => !v)}
                style={({ pressed }) => [
                  styles.winSpecialHeader,
                  pressed && { opacity: 0.72 },
                ]}
              >
                <View style={styles.winSpecialTitleRow}>
                  <ThemedText style={styles.winSectionTitle}>特殊規則</ThemedText>
                  {activeSpecialTags.map((tag) => (
                    <View key={tag} style={styles.winBadge}>
                      <ThemedText
                        style={{
                          fontSize: 12,
                          lineHeight: 16,
                          fontWeight: "700",
                          color: palette.primary,
                        }}
                      >
                        {tag}
                      </ThemedText>
                    </View>
                  ))}
                </View>
                {special ? (
                  <ChevronUp size={18} color={palette.muted} aria-hidden />
                ) : (
                  <ChevronDown size={18} color={palette.muted} aria-hidden />
                )}
              </Pressable>
              {special ? (
                <View style={styles.winSpecialBody}>
                  <View style={styles.winDivider} />
                  <Choice
                    label={`詐糊 ${falseWin ? "開" : "關"}`}
                    onPress={toggleFalseWin}
                    selected={falseWin}
                  />
                  <View style={styles.winDivider} />
                  <Choice
                    label={`例牌 ${limitHand ? "開" : "關"}`}
                    onPress={toggleLimitHand}
                    selected={limitHand}
                  />
                  {falseWin ? (
                    <>
                      <View style={styles.winDivider} />
                      <Choice
                        label={`詐糊賠位自摸 ${falseWinAsSelfDraw ? "開" : "關"}`}
                        onPress={() => setFalseWinAsSelfDraw((v) => !v)}
                        selected={falseWinAsSelfDraw}
                      />
                    </>
                  ) : (
                    <>
                      <View style={styles.winDivider} />
                      <Choice
                        label={`一炮多響 ${multi ? "開" : "關"}`}
                        onPress={toggleMulti}
                        selected={multi}
                      />
                      <View style={styles.winDivider} />
                      <Choice
                        label={`出銃者包自摸 ${discarderPaysSelfDraw ? "開" : "關"}`}
                        onPress={toggleCoverSelfDraw}
                        selected={discarderPaysSelfDraw}
                        disabled={multi}
                      />
                      <View style={styles.winDivider} />
                      <Choice
                        label={`出銃者包輸 ${discarderPaysLoss ? "開" : "關"}`}
                        onPress={toggleCoverLoss}
                        selected={discarderPaysLoss}
                        disabled={multi}
                      />
                    </>
                  )}
                </View>
              ) : null}
            </View>
          );

          popupBody = (
            <View style={styles.winRoot}>
              <View style={styles.winHeader}>
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText type="subtitle">
                    {falseWin ? "詐糊記分" : "食糊記分"}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {falseWin
                      ? "揀詐糊玩家及番數"
                      : "揀贏家、番數同派彩方式"}
                  </ThemedText>
                </View>
                <View style={styles.ipadRulePill}>
                  <ThemedText type="smallBold" style={{ color: palette.primary }}>
                    {session.rules.name}
                  </ThemedText>
                </View>
              </View>

              {isWideLandscape ? (
                <View style={styles.winColumns}>
                  <View style={styles.winLeftCol}>
                    {winnerCard}
                    {fanCard}
                    {payerCard}
                  </View>
                  <View style={styles.winRightCol}>
                    {previewCard}
                    {warningBanner}
                    {specialCard}
                  </View>
                </View>
              ) : (
                <View style={styles.winStack}>
                  {winnerCard}
                  {fanCard}
                  {payerCard}
                  {specialCard}
                  {warningBanner}
                  {previewCard}
                </View>
              )}

              <View style={styles.winFooter}>
                <Action
                  label="取消"
                  onPress={() => setPanel(null)}
                  style={{ flex: 1 }}
                />
                <Action
                  label="確認記分"
                  primary
                  disabled={!winPreview || (multi && winnerIds.length < 2)}
                  onPress={confirmWin}
                  style={{ flex: 1.5 }}
                />
              </View>
            </View>
          );
        } else if (panel === "pool") {
          popupKey = "pool";
          popupBody = (
            <View style={styles.panel}>
              <ThemedText accessibilityLanguage={APP_LOCALE}>請選擇</ThemedText>
              <Choice
                label="平分彩池"
                onPress={() => setPanel("split")}
                selected={false}
              />
              <Choice
                label="取消"
                onPress={() => setPanel(null)}
                selected={false}
              />
            </View>
          );
        } else if (panel === "split") {
          popupKey = "split";
          popupBody = (
            <View style={styles.panel}>
              <ThemedText accessibilityLanguage={APP_LOCALE}>
                平分給哪些玩家？
              </ThemedText>
              {session.players
                .filter((player) =>
                  eligibleJackpotIds(session).includes(player.id),
                )
                .map((player) => (
                  <Choice
                    key={player.id}
                    label={player.name}
                    onPress={() =>
                      setSplitIds((current) =>
                        current.includes(player.id)
                          ? current.filter((id) => id !== player.id)
                          : [...current, player.id],
                      )
                    }
                    selected={splitIds.includes(player.id)}
                  />
                ))}
              <View style={styles.decision}>
                <Choice
                  label="確定"
                  onPress={confirmSplit}
                  selected={false}
                  style={styles.half}
                />
                <Choice
                  label="取消"
                  onPress={() => setPanel(null)}
                  selected={false}
                  style={styles.half}
                />
              </View>
            </View>
          );
        } else if (panel === "rules") {
          popupKey = "rules";
          const paymentLabel =
            session.rules.paymentMode === "full-discard" ? "全銃" : "半銃";
          const overviewItems = [
            { label: "人數", value: `${session.seats.length} 人麻雀` },
            { label: "派彩方式", value: paymentLabel },
            {
              label: "起糊 / 滿糊",
              value: `${session.rules.minFan}番 – ${session.rules.maxFan}番`,
            },
            {
              label: "自摸倍數",
              value: `×${formatMultiplier(session.rules.multiplier)}`,
            },
          ];

          const overviewCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>基本玩法</ThemedText>
              </View>
              <View style={styles.rulesMetricGrid}>
                {overviewItems.map((item) => (
                  <View key={item.label} style={styles.rulesMetricBox}>
                    <ThemedText style={styles.rulesMetricLabel}>
                      {item.label}
                    </ThemedText>
                    <ThemedText numberOfLines={1} style={styles.rulesMetricValue}>
                      {item.value}
                    </ThemedText>
                  </View>
                ))}
              </View>
            </View>
          );

          const optionsCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>進階選項</ThemedText>
              </View>
              <View style={styles.rulesOptionList}>
                <View style={styles.rulesOptionRow}>
                  <ThemedText style={styles.rulesOptionLabel}>彩池</ThemedText>
                  <View
                    style={
                      session.rules.jackpotEnabled
                        ? styles.winBadge
                        : styles.swapStatusMuted
                    }
                  >
                    <ThemedText
                      style={{
                        fontSize: 12,
                        lineHeight: 16,
                        fontWeight: "700",
                        color: session.rules.jackpotEnabled
                          ? palette.primary
                          : palette.muted,
                      }}
                    >
                      {session.rules.jackpotEnabled ? "開啟" : "關閉"}
                    </ThemedText>
                  </View>
                </View>
                <View style={styles.winDivider} />
                <View style={styles.rulesOptionRow}>
                  <ThemedText style={styles.rulesOptionLabel}>
                    流局供款
                  </ThemedText>
                  <ThemedText
                    style={[
                      styles.rulesOptionValue,
                      !session.rules.jackpotEnabled && { color: palette.muted },
                    ]}
                  >
                    {formatAmount(session.rules.jackpotContribution)}
                  </ThemedText>
                </View>
                <View style={styles.winDivider} />
                <View style={styles.rulesOptionRow}>
                  <ThemedText style={styles.rulesOptionLabel}>
                    紀錄莊家及圈風
                  </ThemedText>
                  <View
                    style={
                      session.rules.trackDealer
                        ? styles.winBadge
                        : styles.swapStatusMuted
                    }
                  >
                    <ThemedText
                      style={{
                        fontSize: 12,
                        lineHeight: 16,
                        fontWeight: "700",
                        color: session.rules.trackDealer
                          ? palette.primary
                          : palette.muted,
                      }}
                    >
                      {session.rules.trackDealer ? "開啟" : "關閉"}
                    </ThemedText>
                  </View>
                </View>
                <View style={styles.winDivider} />
                <View style={styles.rulesOptionRow}>
                  <ThemedText style={styles.rulesOptionLabel}>
                    流局時過莊
                  </ThemedText>
                  <View
                    style={
                      session.rules.passDealerOnDraw
                        ? styles.winBadge
                        : styles.swapStatusMuted
                    }
                  >
                    <ThemedText
                      style={{
                        fontSize: 12,
                        lineHeight: 16,
                        fontWeight: "700",
                        color: session.rules.passDealerOnDraw
                          ? palette.primary
                          : palette.muted,
                      }}
                    >
                      {session.rules.passDealerOnDraw ? "開啟" : "關閉"}
                    </ThemedText>
                  </View>
                </View>
              </View>
            </View>
          );

          const fanTableCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>番數分表</ThemedText>
                <View style={styles.winBadge}>
                  <ThemedText
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: palette.primary,
                    }}
                  >
                    {`${session.rules.minFan}–${session.rules.maxFan} 番`}
                  </ThemedText>
                </View>
              </View>
              {session.rules.rows.length > 0 ? (
                <View style={styles.rulesTable}>
                  <View style={styles.rulesTableHeader}>
                    <ThemedText
                      style={[styles.rulesTableHeaderText, { flex: 0.9 }]}
                    >
                      番數
                    </ThemedText>
                    <ThemedText
                      style={[
                        styles.rulesTableHeaderText,
                        { flex: 1.1, textAlign: "right" },
                      ]}
                    >
                      食糊分數
                    </ThemedText>
                    <ThemedText
                      style={[
                        styles.rulesTableHeaderText,
                        { flex: 1.1, textAlign: "right" },
                      ]}
                    >
                      自摸分數
                    </ThemedText>
                  </View>
                  {session.rules.rows.map((row, index) => {
                    const inRange =
                      row.fan >= session.rules.minFan &&
                      row.fan <= session.rules.maxFan;
                    const isMin = row.fan === session.rules.minFan;
                    const isMax = row.fan === session.rules.maxFan;
                    const boundLabel =
                      isMin && isMax ? "起/滿" : isMin ? "起" : isMax ? "滿" : null;
                    return (
                      <View
                        key={row.fan}
                        style={[
                          styles.rulesTableRow,
                          index > 0 && styles.rulesTableRowDivider,
                          !inRange && styles.rulesTableRowMuted,
                        ]}
                      >
                        <View style={styles.rulesFanCol}>
                          <ThemedText style={styles.rulesFanCellText}>
                            {`${row.fan}番`}
                          </ThemedText>
                          {boundLabel ? (
                            <View style={styles.rulesBoundTag}>
                              <ThemedText style={styles.rulesBoundTagText}>
                                {boundLabel}
                              </ThemedText>
                            </View>
                          ) : null}
                        </View>
                        <ThemedText style={styles.rulesScoreCell}>
                          {formatAmount(row.ordinary)}
                        </ThemedText>
                        <ThemedText
                          style={[
                            styles.rulesScoreCell,
                            inRange && styles.rulesSelfDrawCell,
                          ]}
                        >
                          {formatAmount(selfDrawAmount(session.rules, row.fan))}
                        </ThemedText>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={styles.emptyReserve}
                >
                  未有番數設定
                </ThemedText>
              )}
            </View>
          );

          popupBody = (
            <View style={styles.winRoot}>
              <View style={styles.winHeader}>
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText type="subtitle">牌局設定</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {`${session.seats.length}人麻雀 · ${paymentLabel} · ${session.rules.minFan}–${session.rules.maxFan}番`}
                  </ThemedText>
                </View>
                <View style={styles.ipadRulePill}>
                  <ThemedText
                    type="smallBold"
                    style={{ color: palette.primary }}
                  >
                    {session.rules.name}
                  </ThemedText>
                </View>
              </View>

              {isWideLandscape ? (
                <View style={styles.winColumns}>
                  <View style={styles.rulesLeftCol}>
                    {overviewCard}
                    {optionsCard}
                  </View>
                  <View style={styles.rulesRightCol}>{fanTableCard}</View>
                </View>
              ) : (
                <View style={styles.winStack}>
                  {overviewCard}
                  {optionsCard}
                  {fanTableCard}
                </View>
              )}

              <View style={styles.winFooter}>
                <Action
                  label="關閉"
                  onPress={() => setPanel(null)}
                  style={{ flex: 1 }}
                />
                <Action
                  label="改下一手玩法"
                  primary
                  onPress={() => {
                    setPanel(null);
                    router.push("/rules");
                  }}
                  style={{ flex: 1.5 }}
                />
              </View>
            </View>
          );
        } else if (panel === "adjust") {
          popupKey = "adjust";
          const selectedPlayer = adjustPlayerId
            ? (session.players.find((p) => p.id === adjustPlayerId) ?? null)
            : null;
          let parsedDelta: Score | null = null;
          if (adjustText.trim() !== "") {
            try {
              const value = Score.fromString(adjustText.trim());
              if (!value.equals(Score.fromString("0"))) parsedDelta = value;
            } catch {
              parsedDelta = null;
            }
          }
          const hasInvalidAmount =
            adjustText.trim() !== "" && parsedDelta === null;
          const trimmedNote = adjustNote.trim();
          const afterBalance =
            selectedPlayer && parsedDelta
              ? Score.fromString(selectedPlayer.balance)
                  .add(parsedDelta)
                  .toExact()
              : null;
          const afterSign =
            afterBalance !== null
              ? Score.fromString(afterBalance).compare(Score.fromString("0"))
              : 0;
          const beforeSign = selectedPlayer
            ? Score.fromString(selectedPlayer.balance).compare(
                Score.fromString("0"),
              )
            : 0;
          const adjustReady =
            selectedPlayer !== null &&
            parsedDelta !== null &&
            trimmedNote !== "";

          const playerCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>
                  1 · 選擇玩家
                </ThemedText>
                <View style={styles.winBadge}>
                  <ThemedText
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: palette.primary,
                    }}
                  >
                    {selectedPlayer
                      ? `已揀 ${selectedPlayer.name}`
                      : `${session.players.length} 位`}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.winPlayerGrid}>
                {session.players.map((player) => {
                  const seat =
                    session.seats.find((s) => s.playerId === player.id) ?? null;
                  const wind = seat
                    ? compassWindForSeat(session, seat.index)
                    : null;
                  const active = adjustPlayerId === player.id;
                  const scoreSign = Score.fromString(player.balance).compare(
                    Score.fromString("0"),
                  );
                  return (
                    <Pressable
                      key={player.id}
                      accessibilityRole="button"
                      accessibilityLabel={player.name}
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        setAdjustPlayerId((current) =>
                          current === player.id ? null : player.id,
                        )
                      }
                      style={({ pressed }) => [
                        styles.swapSeatChip,
                        active && styles.winChipSelected,
                        pressed && { opacity: 0.75 },
                      ]}
                    >
                      <View style={styles.swapSeatMeta}>
                        <ThemedText
                          numberOfLines={1}
                          style={styles.swapSeatMetaText}
                        >
                          {seat
                            ? `${wind ? `${compassLabel(wind)} · ` : ""}座位 ${seat.index + 1}`
                            : "未入座"}
                        </ThemedText>
                      </View>
                      <View style={styles.swapSeatMain}>
                        <ThemedText
                          numberOfLines={1}
                          style={[
                            styles.winChipText,
                            active && styles.winChipTextSelected,
                          ]}
                        >
                          {player.name}
                        </ThemedText>
                        <ThemedText
                          style={[
                            styles.swapBalanceText,
                            {
                              color:
                                scoreSign > 0
                                  ? palette.positive
                                  : scoreSign < 0
                                    ? palette.negative
                                    : palette.muted,
                            },
                          ]}
                        >
                          {formatBalance(player.balance)}
                        </ThemedText>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );

          const formCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>
                  2 · 金額與原因
                </ThemedText>
              </View>
              <View style={styles.adjustFieldGroup}>
                <View style={styles.winSectionHeader}>
                  <ThemedText style={styles.swapAddLabel}>調整金額</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    正數加分 · 負數扣分
                  </ThemedText>
                </View>
                <TextInput
                  accessibilityLabel="調分金額"
                  accessibilityLanguage={APP_LOCALE}
                  onChangeText={setAdjustText}
                  placeholder="金額，例如 -4 或 3/2"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.input, { color: theme.text }]}
                  value={adjustText}
                />
                {hasInvalidAmount ? (
                  <ThemedText type="small" style={{ color: palette.negative }}>
                    請輸入非 0 嘅數字或分數（例如 -4、10、3/2）。
                  </ThemedText>
                ) : null}
              </View>
              <View style={styles.winDivider} />
              <View style={styles.adjustFieldGroup}>
                <ThemedText style={styles.swapAddLabel}>調分原因</ThemedText>
                <TextInput
                  accessibilityLabel="調分原因"
                  accessibilityLanguage={APP_LOCALE}
                  onChangeText={setAdjustNote}
                  placeholder="原因（例如：補記錯分、錯扣更正）"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.input, { color: theme.text }]}
                  value={adjustNote}
                />
              </View>
            </View>
          );

          const previewCard = (
            <View style={styles.winPreviewCard} accessibilityLiveRegion="polite">
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>調整預覽</ThemedText>
                <View
                  style={adjustReady ? styles.winBadge : styles.swapStatusMuted}
                >
                  <ThemedText
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: adjustReady ? palette.primary : palette.muted,
                    }}
                  >
                    {adjustReady ? "可以調分" : "未完成"}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.swapTransferRow}>
                <View
                  style={[
                    styles.swapSlotBox,
                    selectedPlayer && styles.swapSlotFilled,
                  ]}
                >
                  <ThemedText numberOfLines={1} style={styles.swapSlotLabel}>
                    {`調整前${selectedPlayer ? ` · ${selectedPlayer.name}` : ""}`}
                  </ThemedText>
                  <ThemedText
                    numberOfLines={1}
                    style={[
                      styles.swapSlotName,
                      styles.adjustValueNum,
                      selectedPlayer
                        ? {
                            color:
                              beforeSign > 0
                                ? palette.positive
                                : beforeSign < 0
                                  ? palette.negative
                                  : palette.ink,
                          }
                        : styles.swapSlotPlaceholder,
                    ]}
                  >
                    {selectedPlayer
                      ? formatBalance(selectedPlayer.balance)
                      : "未選擇"}
                  </ThemedText>
                </View>
                <View
                  style={[
                    styles.swapArrowCircle,
                    adjustReady && styles.swapArrowCircleReady,
                  ]}
                >
                  <ArrowRight
                    size={16}
                    color={adjustReady ? "#FFFFFF" : palette.muted}
                    aria-hidden
                  />
                </View>
                <View
                  style={[
                    styles.swapSlotBox,
                    afterBalance !== null && styles.swapSlotFilled,
                  ]}
                >
                  <ThemedText numberOfLines={1} style={styles.swapSlotLabel}>
                    {`調整後${parsedDelta ? ` (${formatBalance(parsedDelta.toExact())})` : ""}`}
                  </ThemedText>
                  <ThemedText
                    numberOfLines={1}
                    style={[
                      styles.swapSlotName,
                      styles.adjustValueNum,
                      afterBalance !== null
                        ? {
                            color:
                              afterSign > 0
                                ? palette.positive
                                : afterSign < 0
                                  ? palette.negative
                                  : palette.ink,
                          }
                        : styles.swapSlotPlaceholder,
                    ]}
                  >
                    {afterBalance !== null ? formatBalance(afterBalance) : "—"}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.winDivider} />
              <ThemedText
                type="small"
                themeColor="textSecondary"
                accessibilityLanguage={APP_LOCALE}
              >
                {adjustReady && selectedPlayer && parsedDelta
                  ? `記錄會顯示「調分 ${trimmedNote}」，${selectedPlayer.name} 變動 ${formatBalance(parsedDelta.toExact())}。`
                  : "這是獨立更正，不是相沖結算。請揀玩家、輸入非 0 金額同填寫原因。"}
              </ThemedText>
            </View>
          );

          popupBody = (
            <View style={styles.winRoot}>
              <View style={styles.winHeader}>
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText
                    type="subtitle"
                    accessibilityLanguage={APP_LOCALE}
                  >
                    調分
                  </ThemedText>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    accessibilityLanguage={APP_LOCALE}
                  >
                    只改單一玩家分數，不改食糊、莊家或彩池
                  </ThemedText>
                </View>
                <View style={styles.ipadRulePill}>
                  <ThemedText
                    type="smallBold"
                    style={{ color: palette.primary }}
                  >
                    獨立更正
                  </ThemedText>
                </View>
              </View>

              {isWideLandscape ? (
                <View style={styles.winColumns}>
                  <View style={styles.winLeftCol}>
                    {playerCard}
                    {formCard}
                  </View>
                  <View style={styles.winRightCol}>{previewCard}</View>
                </View>
              ) : (
                <View style={styles.winStack}>
                  {playerCard}
                  {formCard}
                  {previewCard}
                </View>
              )}

              <View style={styles.winFooter}>
                <Action
                  label="取消"
                  onPress={() => setPanel(null)}
                  style={{ flex: 1 }}
                />
                <Action
                  label="確認調分"
                  primary
                  onPress={confirmAdjust}
                  disabled={!adjustReady}
                  style={{ flex: 1.5 }}
                />
              </View>
            </View>
          );
        } else if (panel === "dice") {
          popupKey = "dice";
          popupBody = <DiceRoller onClose={() => setPanel(null)} />;
        } else if (panel === "swap") {
          popupKey = "swap";
          const selectedSeat =
            seatIndex !== null
              ? (session.seats.find((s) => s.index === seatIndex) ?? null)
              : null;
          const outgoingPlayer = selectedSeat
            ? (session.players.find((p) => p.id === selectedSeat.playerId) ??
              null)
            : null;
          const outgoingWind = selectedSeat
            ? compassWindForSeat(session, selectedSeat.index)
            : null;
          const incomingPlayer =
            incomingId !== null
              ? (reserves.find((p) => p.id === incomingId) ?? null)
              : null;
          const swapReady = outgoingPlayer !== null && incomingPlayer !== null;

          const seatCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>
                  1 · 換出在座玩家
                </ThemedText>
                <View style={styles.winBadge}>
                  <ThemedText
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: palette.primary,
                    }}
                  >
                    {outgoingPlayer
                      ? `已揀 ${outgoingPlayer.name}`
                      : `${session.seats.length} 位`}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.winPlayerGrid}>
                {session.seats.map((seat) => {
                  const player = session.players.find(
                    (item) => item.id === seat.playerId,
                  );
                  const wind = compassWindForSeat(session, seat.index);
                  const isDealer =
                    session.rules.trackDealer &&
                    player?.id === session.dealerId;
                  const active = seatIndex === seat.index;
                  const scoreSign = player
                    ? Score.fromString(player.balance).compare(
                        Score.fromString("0"),
                      )
                    : 0;
                  return (
                    <Pressable
                      key={seat.index}
                      accessibilityRole="button"
                      accessibilityLabel={`座位 ${seat.index + 1} ${player?.name ?? ""}`}
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        setSeatIndex((current) =>
                          current === seat.index ? null : seat.index,
                        )
                      }
                      style={({ pressed }) => [
                        styles.swapSeatChip,
                        active && styles.winChipSelected,
                        pressed && { opacity: 0.75 },
                      ]}
                    >
                      <View style={styles.swapSeatMeta}>
                        <ThemedText
                          numberOfLines={1}
                          style={styles.swapSeatMetaText}
                        >
                          {`${wind ? `${compassLabel(wind)} · ` : ""}座位 ${seat.index + 1}`}
                        </ThemedText>
                        {isDealer ? (
                          <View style={styles.swapDealerTag}>
                            <ThemedText style={styles.swapDealerTagText}>
                              莊
                            </ThemedText>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.swapSeatMain}>
                        <ThemedText
                          numberOfLines={1}
                          style={[
                            styles.winChipText,
                            active && styles.winChipTextSelected,
                          ]}
                        >
                          {player?.name ?? ""}
                        </ThemedText>
                        {player ? (
                          <ThemedText
                            style={[
                              styles.swapBalanceText,
                              {
                                color:
                                  scoreSign > 0
                                    ? palette.positive
                                    : scoreSign < 0
                                      ? palette.negative
                                      : palette.muted,
                              },
                            ]}
                          >
                            {formatBalance(player.balance)}
                          </ThemedText>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );

          const incomingCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>
                  2 · 換入玩家
                </ThemedText>
                <View style={styles.winBadge}>
                  <ThemedText
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: palette.primary,
                    }}
                  >
                    {`${reserves.length} 位後備`}
                  </ThemedText>
                </View>
              </View>
              {reserves.length > 0 ? (
                <View style={styles.winPlayerGrid}>
                  {reserves.map((player) => {
                    const active = incomingId === player.id;
                    const scoreSign = Score.fromString(player.balance).compare(
                      Score.fromString("0"),
                    );
                    return (
                      <Pressable
                        key={player.id}
                        accessibilityRole="button"
                        accessibilityLabel={`後備玩家 ${player.name}`}
                        accessibilityState={{ selected: active }}
                        onPress={() =>
                          setIncomingId((current) =>
                            current === player.id ? null : player.id,
                          )
                        }
                        style={({ pressed }) => [
                          styles.winChip,
                          styles.winChipHalf,
                          styles.swapReserveChip,
                          active && styles.winChipSelected,
                          pressed && { opacity: 0.75 },
                        ]}
                      >
                        <ThemedText
                          numberOfLines={1}
                          style={[
                            styles.winChipText,
                            active && styles.winChipTextSelected,
                          ]}
                        >
                          {player.name}
                        </ThemedText>
                        <ThemedText
                          style={[
                            styles.swapBalanceText,
                            {
                              color:
                                scoreSign > 0
                                  ? palette.positive
                                  : scoreSign < 0
                                    ? palette.negative
                                    : palette.muted,
                            },
                          ]}
                        >
                          {formatBalance(player.balance)}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={styles.emptyReserve}
                >
                  未有未入座玩家，可喺下方直接新增。
                </ThemedText>
              )}
              <View style={styles.winDivider} />
              <View style={styles.swapAddWrap}>
                <ThemedText style={styles.swapAddLabel}>
                  新增後備玩家
                </ThemedText>
                <View style={styles.swapAddRow}>
                  <TextInput
                    accessibilityLabel="新增未入座玩家名稱"
                    accessibilityLanguage={APP_LOCALE}
                    onChangeText={setReserveName}
                    onSubmitEditing={addNamedReserve}
                    returnKeyType="done"
                    placeholder="輸入玩家名稱"
                    placeholderTextColor={theme.textSecondary}
                    style={[
                      styles.input,
                      styles.swapAddInput,
                      { color: theme.text },
                    ]}
                    value={reserveName}
                  />
                  <Action
                    label="加入"
                    icon={Plus}
                    onPress={addNamedReserve}
                    disabled={reserveName.trim() === ""}
                    style={styles.swapAddButton}
                  />
                </View>
              </View>
            </View>
          );

          const previewCard = (
            <View style={styles.winPreviewCard} accessibilityLiveRegion="polite">
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>換人預覽</ThemedText>
                <View
                  style={swapReady ? styles.winBadge : styles.swapStatusMuted}
                >
                  <ThemedText
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: swapReady ? palette.primary : palette.muted,
                    }}
                  >
                    {swapReady ? "可以換人" : "未完成"}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.swapTransferRow}>
                <View
                  style={[
                    styles.swapSlotBox,
                    outgoingPlayer && styles.swapSlotFilled,
                  ]}
                >
                  <ThemedText numberOfLines={1} style={styles.swapSlotLabel}>
                    {`換出${selectedSeat ? ` · ${outgoingWind ? compassLabel(outgoingWind) : `座位 ${selectedSeat.index + 1}`}` : ""}`}
                  </ThemedText>
                  <ThemedText
                    numberOfLines={1}
                    style={[
                      styles.swapSlotName,
                      !outgoingPlayer && styles.swapSlotPlaceholder,
                    ]}
                  >
                    {outgoingPlayer?.name ?? "未選擇"}
                  </ThemedText>
                </View>
                <View
                  style={[
                    styles.swapArrowCircle,
                    swapReady && styles.swapArrowCircleReady,
                  ]}
                >
                  <ArrowRight
                    size={16}
                    color={swapReady ? "#FFFFFF" : palette.muted}
                    aria-hidden
                  />
                </View>
                <View
                  style={[
                    styles.swapSlotBox,
                    incomingPlayer && styles.swapSlotFilled,
                  ]}
                >
                  <ThemedText numberOfLines={1} style={styles.swapSlotLabel}>
                    換入 · 後備
                  </ThemedText>
                  <ThemedText
                    numberOfLines={1}
                    style={[
                      styles.swapSlotName,
                      !incomingPlayer && styles.swapSlotPlaceholder,
                    ]}
                  >
                    {incomingPlayer?.name ?? "未選擇"}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.winDivider} />
              <ThemedText type="small" themeColor="textSecondary">
                {billToOriginal && outgoingPlayer && incomingPlayer
                  ? `之後 ${incomingPlayer.name} 嘅贏輸會計入 ${outgoingPlayer.name} 帳目。`
                  : billToOriginal
                    ? "已開啟入原玩家帳：換入後嘅贏輸會計入原在座玩家。"
                    : "原玩家保留現有分數，換入玩家獨立計分。"}
              </ThemedText>
            </View>
          );

          const billingCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>計帳設定</ThemedText>
              </View>
              <Choice
                label={`入原玩家帳 ${billToOriginal ? "開" : "關"}`}
                onPress={() => setBillToOriginal((value) => !value)}
                selected={billToOriginal}
              />
              <ThemedText type="small" themeColor="textSecondary">
                開啟後，換入玩家之後嘅贏輸會直接入落原玩家帳目。
              </ThemedText>
            </View>
          );

          popupBody = (
            <View style={styles.winRoot}>
              <View style={styles.winHeader}>
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText type="subtitle">換人</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    揀要換出嘅在座玩家同換入嘅後備玩家
                  </ThemedText>
                </View>
                <View style={styles.ipadRulePill}>
                  <ThemedText
                    type="smallBold"
                    style={{ color: palette.primary }}
                  >
                    {`${session.seats.length} 在座 · ${reserves.length} 後備`}
                  </ThemedText>
                </View>
              </View>

              {isWideLandscape ? (
                <View style={styles.winColumns}>
                  <View style={styles.winLeftCol}>
                    {seatCard}
                    {incomingCard}
                  </View>
                  <View style={styles.winRightCol}>
                    {previewCard}
                    {billingCard}
                  </View>
                </View>
              ) : (
                <View style={styles.winStack}>
                  {seatCard}
                  {incomingCard}
                  {billingCard}
                  {previewCard}
                </View>
              )}

              <View style={styles.winFooter}>
                <Action
                  label="取消"
                  onPress={() => setPanel(null)}
                  style={{ flex: 1 }}
                />
                <Action
                  label="確認換人"
                  primary
                  onPress={confirmSwap}
                  disabled={!swapReady}
                  style={{ flex: 1.5 }}
                />
              </View>
            </View>
          );
        } else if (panel === "roster") {
          popupKey = "roster";
          const selectedRosterPlayer = rosterPlayerId
            ? (session.players.find((p) => p.id === rosterPlayerId) ?? null)
            : null;
          const trimmedRosterName = rosterName.trim();
          const hasDuplicateName =
            selectedRosterPlayer !== null &&
            trimmedRosterName !== "" &&
            session.players.some(
              (p) =>
                p.id !== selectedRosterPlayer.id &&
                p.name === trimmedRosterName,
            );
          const canRename =
            selectedRosterPlayer !== null &&
            trimmedRosterName !== "" &&
            trimmedRosterName !== selectedRosterPlayer.name &&
            [...trimmedRosterName].length <= 40 &&
            !hasDuplicateName;
          const selectedRemovable =
            selectedRosterPlayer !== null &&
            canRemovePlayer(session, selectedRosterPlayer.id);

          const seatAObj =
            swapA !== null
              ? (session.seats.find((s) => s.index === swapA) ?? null)
              : null;
          const seatBObj =
            swapB !== null
              ? (session.seats.find((s) => s.index === swapB) ?? null)
              : null;
          const seatAPlayer = seatAObj
            ? (session.players.find((p) => p.id === seatAObj.playerId) ?? null)
            : null;
          const seatBPlayer = seatBObj
            ? (session.players.find((p) => p.id === seatBObj.playerId) ?? null)
            : null;
          const seatAWind = seatAObj
            ? compassWindForSeat(session, seatAObj.index)
            : null;
          const seatBWind = seatBObj
            ? compassWindForSeat(session, seatBObj.index)
            : null;
          const swapSeatsReady = swapA !== null && swapB !== null;
          const nextDealerName = swapSeatsReady
            ? (session.players.find(
                (p) => p.id === nextDealerId(swapSeats(session, swapA, swapB)),
              )?.name ?? "")
            : "";

          const playerManageCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>
                  1 · 玩家名單
                </ThemedText>
                <View style={styles.winBadge}>
                  <ThemedText
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: palette.primary,
                    }}
                  >
                    {selectedRosterPlayer
                      ? `已揀 ${selectedRosterPlayer.name}`
                      : `${session.players.length} 位`}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.winPlayerGrid}>
                {session.players.map((player) => {
                  const seat =
                    session.seats.find((s) => s.playerId === player.id) ?? null;
                  const wind = seat
                    ? compassWindForSeat(session, seat.index)
                    : null;
                  const isDealer =
                    session.rules.trackDealer && player.id === session.dealerId;
                  const removable = canRemovePlayer(session, player.id);
                  const active = rosterPlayerId === player.id;
                  const scoreSign = Score.fromString(player.balance).compare(
                    Score.fromString("0"),
                  );
                  return (
                    <Pressable
                      key={player.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${player.name}${removable ? "，可移除" : ""}`}
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        const deselect = rosterPlayerId === player.id;
                        setRosterPlayerId(deselect ? null : player.id);
                        setRosterName(deselect ? "" : player.name);
                      }}
                      style={({ pressed }) => [
                        styles.swapSeatChip,
                        active && styles.winChipSelected,
                        pressed && { opacity: 0.75 },
                      ]}
                    >
                      <View style={styles.swapSeatMeta}>
                        <ThemedText
                          numberOfLines={1}
                          style={styles.swapSeatMetaText}
                        >
                          {seat
                            ? `${wind ? `${compassLabel(wind)} · ` : ""}座位 ${seat.index + 1}`
                            : "未入座"}
                        </ThemedText>
                        {removable ? (
                          <View style={styles.rosterRemovableTag}>
                            <ThemedText style={styles.rosterRemovableTagText}>
                              可移除
                            </ThemedText>
                          </View>
                        ) : isDealer ? (
                          <View style={styles.swapDealerTag}>
                            <ThemedText style={styles.swapDealerTagText}>
                              莊
                            </ThemedText>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.swapSeatMain}>
                        <ThemedText
                          numberOfLines={1}
                          style={[
                            styles.winChipText,
                            active && styles.winChipTextSelected,
                          ]}
                        >
                          {player.name}
                        </ThemedText>
                        <ThemedText
                          style={[
                            styles.swapBalanceText,
                            {
                              color:
                                scoreSign > 0
                                  ? palette.positive
                                  : scoreSign < 0
                                    ? palette.negative
                                    : palette.muted,
                            },
                          ]}
                        >
                          {formatBalance(player.balance)}
                        </ThemedText>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.winDivider} />
              <View style={styles.swapAddWrap}>
                <View style={styles.winSectionHeader}>
                  <ThemedText style={styles.swapAddLabel}>
                    改名與移除
                  </ThemedText>
                  <ThemedText
                    type="small"
                    themeColor={hasDuplicateName ? undefined : "textSecondary"}
                    style={
                      hasDuplicateName ? { color: palette.negative } : undefined
                    }
                  >
                    {hasDuplicateName
                      ? "名稱重複"
                      : selectedRosterPlayer
                        ? selectedRemovable
                          ? "未落場且 0 分，可移除"
                          : "已落場或有分數，不可移除"
                        : "先揀一位玩家"}
                  </ThemedText>
                </View>
                <TextInput
                  accessibilityLabel="玩家名稱"
                  accessibilityLanguage={APP_LOCALE}
                  editable={selectedRosterPlayer !== null}
                  onChangeText={setRosterName}
                  placeholder={
                    selectedRosterPlayer
                      ? "輸入新玩家名稱"
                      : "請先喺上方揀玩家"
                  }
                  placeholderTextColor={theme.textSecondary}
                  style={[
                    styles.input,
                    selectedRosterPlayer === null && { opacity: 0.55 },
                    { color: theme.text },
                  ]}
                  value={rosterName}
                />
                <View style={styles.winFooter}>
                  <Action
                    label="改名"
                    primary
                    disabled={!canRename}
                    style={{ flex: 1.3 }}
                    onPress={() => {
                      if (!rosterPlayerId) return;
                      const next = renamePlayer(
                        session,
                        rosterPlayerId,
                        rosterName,
                      );
                      if (next !== session) persist(next);
                    }}
                  />
                  <Action
                    label="移除"
                    destructive
                    disabled={!selectedRemovable}
                    style={{ flex: 1 }}
                    onPress={() => {
                      if (!rosterPlayerId) return;
                      const next = removePlayer(session, rosterPlayerId);
                      if (next === session) return;
                      setRosterPlayerId(null);
                      setRosterName("");
                      persist(next);
                    }}
                  />
                </View>
              </View>
            </View>
          );

          const seatSwapCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>
                  2 · 在座換位
                </ThemedText>
                <View
                  style={
                    swapSeatsReady ? styles.winBadge : styles.swapStatusMuted
                  }
                >
                  <ThemedText
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: swapSeatsReady ? palette.primary : palette.muted,
                    }}
                  >
                    {swapSeatsReady ? "可以換位" : "揀兩個座位"}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.winPlayerGrid}>
                {session.seats.map((seat) => {
                  const player = session.players.find(
                    (item) => item.id === seat.playerId,
                  );
                  const wind = compassWindForSeat(session, seat.index);
                  const isDealer =
                    session.rules.trackDealer &&
                    player?.id === session.dealerId;
                  const isA = swapA === seat.index;
                  const isB = swapB === seat.index;
                  const isSelected = isA || isB;
                  const scoreSign = player
                    ? Score.fromString(player.balance).compare(
                        Score.fromString("0"),
                      )
                    : 0;
                  return (
                    <Pressable
                      key={seat.index}
                      accessibilityRole="button"
                      accessibilityLabel={`座位 ${seat.index + 1} ${player?.name ?? ""}`}
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => {
                        if (swapA === seat.index) {
                          setSwapA(swapB);
                          setSwapB(null);
                          return;
                        }
                        if (swapB === seat.index) {
                          setSwapB(null);
                          return;
                        }
                        if (
                          swapA === null ||
                          (swapA !== null && swapB !== null)
                        ) {
                          setSwapA(seat.index);
                          setSwapB(null);
                          return;
                        }
                        setSwapB(seat.index);
                      }}
                      style={({ pressed }) => [
                        styles.swapSeatChip,
                        isSelected && styles.winChipSelected,
                        pressed && { opacity: 0.75 },
                      ]}
                    >
                      <View style={styles.swapSeatMeta}>
                        <ThemedText
                          numberOfLines={1}
                          style={styles.swapSeatMetaText}
                        >
                          {`${wind ? `${compassLabel(wind)} · ` : ""}座位 ${seat.index + 1}`}
                        </ThemedText>
                        {isSelected ? (
                          <View
                            style={[
                              styles.winMiniBadge,
                              styles.winMiniBadgeActive,
                            ]}
                          >
                            <ThemedText
                              style={[
                                styles.winMiniBadgeText,
                                { color: "#FFFFFF" },
                              ]}
                            >
                              {isA ? "1" : "2"}
                            </ThemedText>
                          </View>
                        ) : isDealer ? (
                          <View style={styles.swapDealerTag}>
                            <ThemedText style={styles.swapDealerTagText}>
                              莊
                            </ThemedText>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.swapSeatMain}>
                        <ThemedText
                          numberOfLines={1}
                          style={[
                            styles.winChipText,
                            isSelected && styles.winChipTextSelected,
                          ]}
                        >
                          {player?.name ?? ""}
                        </ThemedText>
                        {player ? (
                          <ThemedText
                            style={[
                              styles.swapBalanceText,
                              {
                                color:
                                  scoreSign > 0
                                    ? palette.positive
                                    : scoreSign < 0
                                      ? palette.negative
                                      : palette.muted,
                              },
                            ]}
                          >
                            {formatBalance(player.balance)}
                          </ThemedText>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.winDivider} />
              <View style={styles.swapTransferRow}>
                <View
                  style={[
                    styles.swapSlotBox,
                    seatAPlayer && styles.swapSlotFilled,
                  ]}
                >
                  <ThemedText numberOfLines={1} style={styles.swapSlotLabel}>
                    {`座位 1${seatAObj ? ` · ${seatAWind ? compassLabel(seatAWind) : `座位 ${seatAObj.index + 1}`}` : ""}`}
                  </ThemedText>
                  <ThemedText
                    numberOfLines={1}
                    style={[
                      styles.swapSlotName,
                      !seatAPlayer && styles.swapSlotPlaceholder,
                    ]}
                  >
                    {seatAPlayer?.name ?? "未選擇"}
                  </ThemedText>
                </View>
                <View
                  style={[
                    styles.swapArrowCircle,
                    swapSeatsReady && styles.swapArrowCircleReady,
                  ]}
                >
                  <ArrowLeftRight
                    size={16}
                    color={swapSeatsReady ? "#FFFFFF" : palette.muted}
                    aria-hidden
                  />
                </View>
                <View
                  style={[
                    styles.swapSlotBox,
                    seatBPlayer && styles.swapSlotFilled,
                  ]}
                >
                  <ThemedText numberOfLines={1} style={styles.swapSlotLabel}>
                    {`座位 2${seatBObj ? ` · ${seatBWind ? compassLabel(seatBWind) : `座位 ${seatBObj.index + 1}`}` : ""}`}
                  </ThemedText>
                  <ThemedText
                    numberOfLines={1}
                    style={[
                      styles.swapSlotName,
                      !seatBPlayer && styles.swapSlotPlaceholder,
                    ]}
                  >
                    {seatBPlayer?.name ?? "未選擇"}
                  </ThemedText>
                </View>
              </View>
              <ThemedText
                type="small"
                themeColor="textSecondary"
                accessibilityLanguage={APP_LOCALE}
              >
                {swapSeatsReady
                  ? `換位唔會改動分數、莊家或圈風。${session.rules.trackDealer && nextDealerName ? `過莊會到 ${nextDealerName}。` : ""}`
                  : "揀兩個在座座位即可對調位置，分數、莊家及圈風保持不變。"}
              </ThemedText>
              <Action
                label="確認換位"
                primary
                disabled={!swapSeatsReady}
                onPress={() => {
                  if (swapA === null || swapB === null) return;
                  const next = swapSeats(session, swapA, swapB);
                  if (next === session) return;
                  setSwapA(null);
                  setSwapB(null);
                  persist(next);
                }}
              />
            </View>
          );

          popupBody = (
            <View style={styles.winRoot}>
              <View style={styles.winHeader}>
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText
                    type="subtitle"
                    accessibilityLanguage={APP_LOCALE}
                  >
                    玩家管理
                  </ThemedText>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    accessibilityLanguage={APP_LOCALE}
                  >
                    改名、移除未落場後備或對調在座位置
                  </ThemedText>
                </View>
                <View style={styles.ipadRulePill}>
                  <ThemedText
                    type="smallBold"
                    style={{ color: palette.primary }}
                  >
                    {`${session.players.length} 位玩家`}
                  </ThemedText>
                </View>
              </View>

              {isWideLandscape ? (
                <View style={styles.winColumns}>
                  <View style={styles.rosterCol}>{playerManageCard}</View>
                  <View style={styles.rosterCol}>{seatSwapCard}</View>
                </View>
              ) : (
                <View style={styles.winStack}>
                  {playerManageCard}
                  {seatSwapCard}
                </View>
              )}

              <View style={styles.winFooter}>
                <Action
                  label="完成"
                  onPress={() => setPanel(null)}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          );
        } else if (panel === "dealer") {
          popupKey = "dealer";
          popupBody = (
            <View style={styles.panel}>
              <ThemedText type="subtitle" accessibilityLanguage={APP_LOCALE}>
                莊家設定
              </ThemedText>
              {session.seats.map((seat) => {
                const player = session.players.find(
                  (item) => item.id === seat.playerId,
                );
                if (!player) return null;
                return (
                  <Choice
                    key={player.id}
                    label={player.name}
                    onPress={() => setDealerId(player.id)}
                    selected={dealerId === player.id}
                  />
                );
              })}
              <Choice
                label={`重置連莊數 ${resetConsecutive ? "開" : "關"}`}
                onPress={() => setResetConsecutive((value) => !value)}
                selected={resetConsecutive}
              />
              <Choice
                label={`重新開始計算圈風 ${restartWind ? "開" : "關"}`}
                onPress={() => setRestartWind((value) => !value)}
                selected={restartWind}
              />
              <View style={styles.decision}>
                <Choice
                  label="確定"
                  onPress={confirmDealer}
                  selected={false}
                  style={styles.half}
                />
                <Choice
                  label="取消"
                  onPress={() => setPanel(null)}
                  selected={false}
                  style={styles.half}
                />
              </View>
            </View>
          );
        } else if (panel === "life") {
          popupKey = "life";
          popupBody = (
            <View style={styles.panel}>
              <ThemedText type="subtitle" accessibilityLanguage={APP_LOCALE}>
                牌局
              </ThemedText>
              {lifeError ? (
                <ThemedText
                  style={{ color: palette.negative }}
                  accessibilityLanguage={APP_LOCALE}
                >
                  {lifeError}
                </ThemedText>
              ) : null}
              <TextInput
                accessibilityLabel="牌局名稱"
                accessibilityLanguage={APP_LOCALE}
                onChangeText={setSessionTitleText}
                placeholder="牌局名稱"
                placeholderTextColor={theme.textSecondary}
                style={[styles.input, { color: theme.text }]}
                value={sessionTitle}
              />
              <Choice
                label="儲存名稱"
                onPress={() => persist(setSessionTitle(session, sessionTitle))}
                selected={false}
              />
              <Choice
                label="暫停"
                onPress={() =>
                  persist(pauseSession(session)).then(() => setPanel(null))
                }
                selected={false}
              />
              <Choice
                label="完成"
                onPress={async () => {
                  const next = completeSession(session);
                  if (next === session) {
                    setLifeError("彩池尚未分配");
                    return;
                  }
                  await repo.saveOpen(next);
                  await repo.archiveOpen();
                  setSession(null);
                  router.replace("/history" as Href);
                }}
                selected={false}
              />
              <Action
                label="作廢"
                destructive
                onPress={async () => {
                  await repo.saveOpen(voidSession(session));
                  await repo.archiveOpen();
                  setSession(null);
                  router.replace("/history" as Href);
                }}
              />
              <Choice
                label="取消"
                onPress={() => setPanel(null)}
                selected={false}
              />
            </View>
          );
        } else if (panel === "revise") {
          popupKey = "revise";
          const winEntriesCount = session.ledger.filter(
            (entry) => entry.action?.type === "win",
          ).length;
          const selectedEntry = reviseId
            ? (session.ledger.find((entry) => entry.id === reviseId) ?? null)
            : null;
          const selectedWinAction =
            selectedEntry?.action?.type === "win" ? selectedEntry.action : null;
          const selectedEntryRules = selectedEntry?.rules ?? session.rules;
          const originalFan = selectedWinAction
            ? selectedWinAction.input.fan
            : null;
          const parsedFan = readFan(reviseFan);
          const fanChanged =
            originalFan !== null &&
            parsedFan !== null &&
            parsedFan !== originalFan;
          const reviseResult =
            selectedEntry &&
            selectedWinAction &&
            parsedFan !== null &&
            fanChanged
              ? reviseEntry(session, selectedEntry.id, {
                  type: "win",
                  input: { ...selectedWinAction.input, fan: parsedFan },
                })
              : null;
          const reviseError =
            lifeError ??
            (reviseResult && "error" in reviseResult
              ? reviseResult.error
              : null);
          const revisedSession =
            reviseResult && "session" in reviseResult
              ? reviseResult.session
              : null;
          const revisedDiffs = revisedSession
            ? revisedSession.players.flatMap((afterPlayer) => {
                const beforePlayer = session.players.find(
                  (p) => p.id === afterPlayer.id,
                );
                const beforeScore = Score.fromString(
                  beforePlayer?.balance ?? "0",
                );
                const afterScore = Score.fromString(afterPlayer.balance);
                const diffScore = afterScore.subtract(beforeScore);
                if (diffScore.equals(Score.fromString("0"))) return [];
                const sign = diffScore.compare(Score.fromString("0"));
                return [
                  {
                    id: afterPlayer.id,
                    name: afterPlayer.name,
                    diff: diffScore.toExact(),
                    after: afterPlayer.balance,
                    sign,
                  },
                ];
              })
            : [];
          const reviseReady = revisedSession !== null && !reviseError;

          const recordListCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>
                  1 · 選擇食糊記錄
                </ThemedText>
                <View style={styles.winBadge}>
                  <ThemedText
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: palette.primary,
                    }}
                  >
                    {`共 ${session.ledger.length} 筆`}
                  </ThemedText>
                </View>
              </View>
              {session.ledger.length === 0 || winEntriesCount === 0 ? (
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={styles.emptyReserve}
                >
                  暫時未有可修改嘅食糊記錄。
                </ThemedText>
              ) : (
                <ScrollView
                  nestedScrollEnabled
                  style={[
                    styles.reviseListScroll,
                    isWideLandscape && styles.reviseListScrollLandscape,
                  ]}
                  contentContainerStyle={styles.reviseListContent}
                >
                  {[...session.ledger].reverse().map((entry, reverseIndex) => {
                    const entryNumber = session.ledger.length - reverseIndex;
                    const winAction =
                      entry.action?.type === "win" ? entry.action : null;
                    const isWin = winAction !== null;
                    const active = reviseId === entry.id;
                    return (
                      <Pressable
                        key={entry.id}
                        disabled={!isWin}
                        accessibilityRole="button"
                        accessibilityLabel={entry.label}
                        accessibilityState={{
                          selected: active,
                          disabled: !isWin,
                        }}
                        onPress={() => {
                          setReviseId(entry.id);
                          setReviseFan(
                            winAction ? String(winAction.input.fan) : "",
                          );
                          setLifeError(null);
                        }}
                        style={({ pressed }) => [
                          styles.reviseRow,
                          active && styles.winChipSelected,
                          !isWin && styles.reviseRowDisabled,
                          pressed && isWin && { opacity: 0.75 },
                        ]}
                      >
                        <ThemedText style={styles.reviseIndexText}>
                          {`#${entryNumber}`}
                        </ThemedText>
                        <ThemedText
                          numberOfLines={1}
                          style={[
                            styles.winChipText,
                            active && styles.winChipTextSelected,
                            { flex: 1 },
                          ]}
                        >
                          {entry.label}
                        </ThemedText>
                        {winAction ? (
                          <View style={styles.winBadge}>
                            <ThemedText
                              style={{
                                fontSize: 12,
                                lineHeight: 16,
                                fontWeight: "700",
                                color: palette.primary,
                              }}
                            >
                              {`${winAction.input.fan}番`}
                            </ThemedText>
                          </View>
                        ) : (
                          <View style={styles.swapStatusMuted}>
                            <ThemedText
                              style={{
                                fontSize: 12,
                                lineHeight: 16,
                                fontWeight: "700",
                                color: palette.muted,
                              }}
                            >
                              不可改
                            </ThemedText>
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          );

          const fanEditCard = (
            <View style={styles.winCard}>
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>
                  2 · 新番數
                </ThemedText>
                {originalFan !== null ? (
                  <View style={styles.winBadge}>
                    <ThemedText
                      style={{
                        fontSize: 12,
                        lineHeight: 16,
                        fontWeight: "700",
                        color: palette.primary,
                      }}
                    >
                      {`原為 ${originalFan}番`}
                    </ThemedText>
                  </View>
                ) : null}
              </View>
              <View style={styles.winFanGrid}>
                {selectedEntryRules.rows
                  .filter(
                    (row) =>
                      row.fan >= selectedEntryRules.minFan &&
                      row.fan <= selectedEntryRules.maxFan,
                  )
                  .map((row) => {
                    const active = parsedFan === row.fan;
                    return (
                      <Pressable
                        key={row.fan}
                        disabled={selectedWinAction === null}
                        accessibilityRole="button"
                        accessibilityLabel={`${row.fan}番`}
                        accessibilityState={{
                          selected: active,
                          disabled: selectedWinAction === null,
                        }}
                        onPress={() => {
                          setReviseFan(String(row.fan));
                          setLifeError(null);
                        }}
                        style={({ pressed }) => [
                          styles.winFanChip,
                          active && styles.winChipSelected,
                          selectedWinAction === null && { opacity: 0.45 },
                          pressed &&
                            selectedWinAction !== null && { opacity: 0.75 },
                        ]}
                      >
                        <ThemedText
                          style={[
                            styles.winFanText,
                            active && styles.winChipTextSelected,
                          ]}
                        >
                          {`${row.fan}番`}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
              </View>
              <View style={styles.winDivider} />
              <View style={styles.adjustFieldGroup}>
                <ThemedText style={styles.swapAddLabel}>手動輸入番數</ThemedText>
                <TextInput
                  accessibilityLabel="番數"
                  accessibilityLanguage={APP_LOCALE}
                  editable={selectedWinAction !== null}
                  keyboardType="number-pad"
                  onChangeText={(text) => {
                    setReviseFan(text);
                    setLifeError(null);
                  }}
                  placeholder={
                    selectedWinAction ? "輸入新番數" : "請先揀一筆食糊記錄"
                  }
                  placeholderTextColor={theme.textSecondary}
                  style={[
                    styles.input,
                    selectedWinAction === null && { opacity: 0.55 },
                    { color: theme.text },
                  ]}
                  value={reviseFan}
                />
              </View>
            </View>
          );

          const previewCard = (
            <View style={styles.winPreviewCard} accessibilityLiveRegion="polite">
              <View style={styles.winSectionHeader}>
                <ThemedText style={styles.winSectionTitle}>重算預覽</ThemedText>
                <View
                  style={reviseReady ? styles.winBadge : styles.swapStatusMuted}
                >
                  <ThemedText
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "700",
                      color: reviseReady ? palette.primary : palette.muted,
                    }}
                  >
                    {reviseReady ? "可以重算" : "未變更"}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.swapTransferRow}>
                <View
                  style={[
                    styles.swapSlotBox,
                    originalFan !== null && styles.swapSlotFilled,
                  ]}
                >
                  <ThemedText numberOfLines={1} style={styles.swapSlotLabel}>
                    原番數
                  </ThemedText>
                  <ThemedText
                    numberOfLines={1}
                    style={[
                      styles.swapSlotName,
                      styles.adjustValueNum,
                      originalFan === null && styles.swapSlotPlaceholder,
                    ]}
                  >
                    {originalFan !== null ? `${originalFan}番` : "未選擇"}
                  </ThemedText>
                </View>
                <View
                  style={[
                    styles.swapArrowCircle,
                    reviseReady && styles.swapArrowCircleReady,
                  ]}
                >
                  <ArrowRight
                    size={16}
                    color={reviseReady ? "#FFFFFF" : palette.muted}
                    aria-hidden
                  />
                </View>
                <View
                  style={[
                    styles.swapSlotBox,
                    fanChanged && styles.swapSlotFilled,
                  ]}
                >
                  <ThemedText numberOfLines={1} style={styles.swapSlotLabel}>
                    新番數
                  </ThemedText>
                  <ThemedText
                    numberOfLines={1}
                    style={[
                      styles.swapSlotName,
                      styles.adjustValueNum,
                      parsedFan === null && styles.swapSlotPlaceholder,
                    ]}
                  >
                    {parsedFan !== null ? `${parsedFan}番` : "—"}
                  </ThemedText>
                </View>
              </View>
              {reviseError ? (
                <View style={styles.reviseErrorBox}>
                  <ThemedText
                    type="small"
                    style={{ color: palette.negative, fontWeight: "600" }}
                    accessibilityLanguage={APP_LOCALE}
                  >
                    {reviseError}
                  </ThemedText>
                </View>
              ) : revisedSession ? (
                <>
                  <View style={styles.winDivider} />
                  {revisedDiffs.length > 0 ? (
                    <View style={styles.winDeltaList}>
                      {revisedDiffs.map((item) => (
                        <View key={item.id} style={styles.winDeltaRow}>
                          <ThemedText style={{ fontWeight: "600" }}>
                            {item.name}
                          </ThemedText>
                          <View style={styles.reviseDiffRight}>
                            <ThemedText
                              style={[
                                styles.winDeltaAmount,
                                {
                                  color:
                                    item.sign > 0
                                      ? palette.positive
                                      : palette.negative,
                                },
                              ]}
                            >
                              {formatBalance(item.diff)}
                            </ThemedText>
                            <ThemedText
                              type="small"
                              themeColor="textSecondary"
                              style={styles.adjustValueNum}
                            >
                              {`→ ${formatBalance(item.after)}`}
                            </ThemedText>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <ThemedText type="small" themeColor="textSecondary">
                      所有玩家總分維持不變。
                    </ThemedText>
                  )}
                </>
              ) : (
                <>
                  <View style={styles.winDivider} />
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    accessibilityLanguage={APP_LOCALE}
                  >
                    揀一筆食糊記錄並選擇新番數，系統會自動重算該手及之後嘅記錄。
                  </ThemedText>
                </>
              )}
            </View>
          );

          popupBody = (
            <View style={styles.winRoot}>
              <View style={styles.winHeader}>
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText
                    type="subtitle"
                    accessibilityLanguage={APP_LOCALE}
                  >
                    修改記錄
                  </ThemedText>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    accessibilityLanguage={APP_LOCALE}
                  >
                    修改過往食糊番數，自動重算之後所有分數
                  </ThemedText>
                </View>
                <View style={styles.ipadRulePill}>
                  <ThemedText
                    type="smallBold"
                    style={{ color: palette.primary }}
                  >
                    {`${winEntriesCount} 筆可改`}
                  </ThemedText>
                </View>
              </View>

              {isWideLandscape ? (
                <View style={styles.winColumns}>
                  <View style={styles.winLeftCol}>{recordListCard}</View>
                  <View style={styles.winRightCol}>
                    {fanEditCard}
                    {previewCard}
                  </View>
                </View>
              ) : (
                <View style={styles.winStack}>
                  {recordListCard}
                  {fanEditCard}
                  {previewCard}
                </View>
              )}

              <View style={styles.winFooter}>
                <Action
                  label="取消"
                  onPress={() => setPanel(null)}
                  style={{ flex: 1 }}
                />
                <Action
                  label="確認修改"
                  primary
                  onPress={confirmRevise}
                  disabled={!reviseReady}
                  style={{ flex: 1.5 }}
                />
              </View>
            </View>
          );
        } else if (panel === "fresh") {
          popupKey = "fresh";
          popupBody = (
            <View style={styles.panel}>
              <ThemedText type="subtitle" accessibilityLanguage={APP_LOCALE}>
                新牌局
              </ThemedText>
              {freshNotice ? (
                <ThemedText accessibilityLanguage={APP_LOCALE}>
                  {freshNotice}
                </ThemedText>
              ) : null}
              {freshNotice ? (
                <View style={styles.row}>
                  <Choice
                    label="分配"
                    onPress={() => {
                      setFreshNotice(null);
                      setSplitIds([]);
                      setPanel("split");
                    }}
                    selected={false}
                  />
                  <Choice
                    label="轉入新局"
                    onPress={() => confirmFresh(true)}
                    selected={false}
                  />
                  <Choice
                    label="繼續舊局"
                    onPress={() => {
                      setFreshNotice(null);
                      setPanel(null);
                    }}
                    selected={false}
                  />
                </View>
              ) : null}
              <Choice
                label={`沿用現有玩家 ${reusePlayers ? "開" : "關"}`}
                onPress={() => setReusePlayers((value) => !value)}
                selected={reusePlayers}
              />
              <Choice
                label={`沿用現時玩法 ${reuseRules ? "開" : "關"}`}
                onPress={() => setReuseRules((value) => !value)}
                selected={reuseRules}
              />
              <View style={styles.decision}>
                <Choice
                  label="確定"
                  onPress={() => confirmFresh(false)}
                  selected={false}
                  style={styles.half}
                />
                <Choice
                  label="取消"
                  onPress={() => setPanel(null)}
                  selected={false}
                  style={styles.half}
                />
              </View>
            </View>
          );
        } else if (panel === "draw") {
          popupKey = "draw";
          popupBody = (
            <>
              <ThemedText type="subtitle">確認這手流局？</ThemedText>
              <ThemedText>
                {session.rules.passDealerOnDraw
                  ? "流局後會過莊。"
                  : "流局後會留莊。"}
              </ThemedText>
              <View style={styles.decision}>
                <Action
                  label="確認流局"
                  primary
                  onPress={confirmDraw}
                  style={styles.half}
                />
                <Action
                  label="取消"
                  onPress={() => setPanel(null)}
                  style={styles.half}
                />
              </View>
            </>
          );
        } else if (panel === "undo") {
          popupKey = "undo";
          popupBody = (
            <>
              <ThemedText type="subtitle">還原上一筆？</ThemedText>
              <ThemedText>分數、彩池及牌局進度會回到上一筆記錄之前。</ThemedText>
              <View style={styles.decision}>
                <Action
                  label="確定還原"
                  primary
                  onPress={confirmUndo}
                  disabled={!session.ledger.length}
                  style={styles.half}
                />
                <Action
                  label="取消"
                  onPress={() => setPanel(null)}
                  style={styles.half}
                />
              </View>
            </>
          );
        }

        if (!popupKey) return null;
        return (
          <Popup
            contentKey={popupKey}
            wide={
              popupKey === "win" ||
              popupKey === "swap" ||
              popupKey === "rules" ||
              popupKey === "adjust" ||
              popupKey === "roster" ||
              popupKey === "revise"
            }
            reduceMotion={reduceMotion}
            onClose={onClosePopup}
          >
            {popupBody}
          </Popup>
        );
      })()}
      {session && !isWideLandscape && showTable && session.status === "playing" ? (
        <View
          style={[
            styles.handActions,
            { paddingBottom: 84 + Math.max(10, insets.bottom) },
          ]}
        >
          <Action
            label="食糊記分"
            primary
            icon={Plus}
            onPress={openWin}
            style={styles.handActionWide}
          />
          <Action
            label="流局"
            onPress={() => setPanel("draw")}
            style={styles.handAction}
          />
          <Action
            label="還原"
            icon={Undo2}
            disabled={!session.ledger.length}
            onPress={() => setPanel("undo")}
            style={styles.handAction}
          />
        </View>
      ) : null}
      {!isWideLandscape ? (
        <SessionFloatingTabs
          panel={panel}
          showTable={showTable}
          minimized={barMinimized && !showTable}
          bottomInset={Math.max(10, insets.bottom)}
          onSelect={setPanel}
          onExpand={() => {
            if (!reduceMotion) {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            }
            setBarMinimized(false);
          }}
        />
      ) : null}
    </ThemedView>
  );
}

function readFan(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const fan = Number(trimmed);
  return Number.isSafeInteger(fan) ? fan : null;
}

const SESSION_TABS = [
  { key: null, label: "牌桌", icon: Grid2X2 },
  { key: "ledger", label: "記錄", icon: History },
  { key: "settle", label: "找數", icon: Wallet },
  { key: "stats", label: "統計", icon: ChartNoAxesColumn },
] as const;

function SessionFloatingTabs({
  panel,
  showTable,
  minimized,
  bottomInset,
  onSelect,
  onExpand,
}: {
  panel: Panel;
  showTable: boolean;
  minimized: boolean;
  bottomInset: number;
  onSelect: (next: Panel) => void;
  onExpand: () => void;
}) {
  const activeTab =
    SESSION_TABS.find((tab) => (showTable ? tab.key === null : tab.key === panel)) ??
    SESSION_TABS[0];

  return (
    <View
      pointerEvents="box-none"
      style={[styles.floatingTabWrap, { bottom: bottomInset }]}
    >
      {minimized ? (
        <GlassSurface isInteractive style={styles.minimizedTabPill}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`展開分頁列，現為${activeTab.label}`}
            onPress={onExpand}
            style={({ pressed }) => [
              styles.minimizedTabButton,
              pressed && { opacity: 0.75 },
            ]}
          >
            <activeTab.icon size={20} color={palette.primary} aria-hidden />
            <ThemedText style={styles.minimizedTabText}>
              {activeTab.label}
            </ThemedText>
          </Pressable>
        </GlassSurface>
      ) : (
        <SessionTabBar
          tabs={SESSION_TABS}
          activeKey={activeTab.key}
          variant="bottom"
          onSelect={onSelect}
        />
      )}
    </View>
  );
}

function Popup({
  contentKey,
  wide = false,
  reduceMotion = false,
  onClose,
  children,
}: {
  contentKey?: string;
  wide?: boolean;
  reduceMotion?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { width: windowWidth, height: windowHeight, isWideLandscape } = useIPadLayout();
  const maxWidth = isWideLandscape
    ? wide
      ? Math.min(840, Math.round(windowWidth * 0.84))
      : Math.min(640, Math.round(windowWidth * 0.72))
    : Math.min(600, Math.round(windowWidth * 0.92));
  const maxHeight = Math.round(windowHeight * (isWideLandscape ? 0.88 : 0.85));
  const [contentSize, setContentSize] = useState<{ key?: string; height: number }>({
    key: contentKey,
    height: 0,
  });
  const contentHeight = contentSize.key === contentKey ? contentSize.height : 0;
  const contentHeightRef = useRef(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    contentHeightRef.current = 0;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [contentKey]);
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 60 || gesture.vy > 0.6) {
            onClose();
          }
        },
      }),
    [onClose],
  );
  const overflows = contentHeight > maxHeight;
  const height = contentHeight > 0 ? Math.min(contentHeight, maxHeight) : undefined;
  return (
    <Modal
      transparent
      animationType="fade"
      visible
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      onRequestClose={onClose}
    >
      <View style={styles.popupOverlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="關閉"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <ScrollView
          ref={scroll}
          accessibilityViewIsModal
          keyboardShouldPersistTaps="handled"
          bounces={false}
          scrollEnabled={overflows}
          style={[styles.popupCard, { width: maxWidth, maxWidth, maxHeight, flexGrow: 0, height }]}
        >
          <View
            style={styles.popupBody}
            onLayout={(event) => {
              const next = Math.ceil(event.nativeEvent.layout.height);
              const prev = contentHeightRef.current;
              if (next < prev) scroll.current?.scrollTo({ y: 0, animated: false });
              contentHeightRef.current = next;
              if (!reduceMotion && prev > 0 && next !== prev) {
                LayoutAnimation.configureNext({
                  duration: 200,
                  update: { type: LayoutAnimation.Types.easeInEaseOut },
                });
              }
              setContentSize((current) =>
                current.key === contentKey && current.height === next
                  ? current
                  : { key: contentKey, height: next },
              );
            }}
          >
            <View {...panResponder.panHandlers} style={styles.popupGrabberZone}>
              <View style={styles.popupGrabber} />
            </View>
            {children}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Choice({
  label,
  selected,
  disabled = false,
  onPress,
  style,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Action
      label={label}
      selected={selected}
      disabled={disabled}
      onPress={onPress}
      primary={label === "確定" || label === "確認記分" || label === "食糊!"}
      style={style}
    />
  );
}

const styles = StyleSheet.create({
  popupOverlay: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  popupCard: {
    alignSelf: "center",
    flexGrow: 0,
    backgroundColor: palette.background,
    borderRadius: 30,
    borderCurve: "continuous",
    boxShadow: "0 20px 50px rgba(0, 0, 0, 0.22)",
    overflow: "hidden",
  },
  popupBody: { paddingHorizontal: 20, paddingBottom: 24, paddingTop: 12, gap: 16 },
  popupGrabberZone: {
    alignItems: "center",
    paddingVertical: 6,
    marginBottom: -8,
  },
  popupGrabber: {
    width: 36,
    height: 5,
    borderRadius: 999,
    backgroundColor: "#C7C7CC",
  },
  topGlassGroup: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    paddingHorizontal: 4,
  },
  topGlassItem: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 999,
  },
  topGlassDivider: {
    width: StyleSheet.hairlineWidth,
    height: 20,
    backgroundColor: palette.line,
  },
  topGlassText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
    color: palette.ink,
  },
  screen: { flex: 1 },
  tableScroll: { flex: 1 },
  tableContent: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    paddingTop: 4,
    paddingBottom: 8,
    paddingHorizontal: 16,
    gap: 8,
  },
  tableShortcuts: { flexDirection: "row", alignItems: "stretch", gap: 8 },
  tableShortcut: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    padding: 20,
    gap: 16,
    paddingBottom: 32,
  },
  contentLandscape: {
    maxWidth: 1080,
    paddingHorizontal: 24,
  },
  ipadTopBar: {
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingTop: 4,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  ipadTopLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  ipadTopRight: {
    flex: 1,
    alignItems: "flex-end",
  },
  ipadStageWrap: {
    flex: 1,
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
    paddingHorizontal: 24,
  },
  ipadStageRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
    gap: 20,
  },
  ipadCompassStage: {
    flex: 1.45,
    backgroundColor: "rgba(255, 255, 255, 0.55)",
    borderRadius: 28,
    borderCurve: "continuous",
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ipadRightRail: {
    justifyContent: "center",
    gap: 14,
  },
  ipadRailCard: {
    backgroundColor: palette.surface,
    borderRadius: 24,
    borderCurve: "continuous",
    boxShadow: "0 2px 12px rgba(0, 0, 0, 0.04)",
    padding: 16,
    gap: 12,
  },
  ipadCardHeading: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: palette.muted,
  },
  ipadControlGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  ipadGridButton: {
    width: "48%",
    flexGrow: 1,
  },
  ipadRulePill: {
    backgroundColor: palette.selected,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  ledgerShell: {
    flex: 1,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 12,
  },
  ledgerShellLandscape: {
    maxWidth: 1120,
    paddingHorizontal: 24,
    paddingTop: 4,
  },
  ledgerToolbarLandscape: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  ledgerControlsLandscape: {
    flex: 1,
    maxWidth: 460,
  },
  ledgerIntro: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  player: {
    gap: 12,
    padding: 20,
    borderRadius: 22,
    borderCurve: "continuous",
    backgroundColor: palette.surface,
    boxShadow: "0 1px 4px rgba(0, 0, 0, 0.04)",
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  decision: { flexDirection: "row", alignItems: "stretch", gap: 12 },
  half: { flex: 1 },
  handActions: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  handActionWide: { flex: 2, minHeight: 56 },
  handAction: { flex: 1, minHeight: 56, paddingHorizontal: 8 },
  panel: {
    gap: 14,
    padding: 18,
    borderRadius: 22,
    borderCurve: "continuous",
    backgroundColor: palette.surface,
    boxShadow: "0 1px 4px rgba(0, 0, 0, 0.04)",
  },
  emptyReserve: {
    padding: 12,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: palette.grouped,
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  compass: {
    width: "100%",
    alignSelf: "center",
    gap: 12,
  },
  compassEnd: { alignItems: "center" },
  compassSouth: { alignItems: "center", position: "relative" },
  reserveSlot: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: "28%",
    alignItems: "center",
    justifyContent: "center",
  },
  reserveButton: { width: "100%", minHeight: 48, paddingHorizontal: 8 },
  // A mahjong tile is longer than it is wide, about 26:19. All four seats stand tall.
  compassMiddle: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  tableCenter: {
    flex: 1,
    marginHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  centerWind: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "700",
    color: palette.ink,
    textAlign: "center",
  },
  centerChoice: {
    minHeight: 32,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  centerWindsGlass: {
    flexDirection: "row",
    gap: 2,
    padding: 3,
    borderRadius: 999,
  },
  centerWindChip: {
    minWidth: 26,
    alignItems: "center",
    paddingVertical: 2,
    paddingHorizontal: 5,
    borderRadius: 999,
  },
  compassTall: { width: "28%", aspectRatio: 19 / 26 },
  compassCard: {
    width: "100%",
    height: "100%",
    flexGrow: 0,
    padding: 8,
    gap: 2,
    borderRadius: 22,
    borderCurve: "continuous",
    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  compassDealer: {
    borderWidth: 2,
    borderColor: palette.orange,
    boxShadow: "0 6px 20px rgba(255, 149, 0, 0.16)",
  },
  compassCenter: { textAlign: "center", alignSelf: "stretch" },
  compassBadge: { position: "absolute", top: 6, right: 6 },
  compassName: { fontSize: 16, lineHeight: 22, fontWeight: "700" },
  compassScore: { fontSize: 28, lineHeight: 32 },
  reserveSection: { gap: 12, paddingTop: 8 },
  reserveCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    padding: 16,
    borderRadius: 18,
    borderCurve: "continuous",
    backgroundColor: palette.surface,
    boxShadow: "0 1px 4px rgba(0, 0, 0, 0.04)",
  },
  reserveBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: palette.fill,
    color: palette.muted,
  },
  reserveBalance: {
    gap: 4,
    alignItems: "flex-end",
    maxWidth: "50%",
    flexShrink: 1,
  },
  scoreCard: {
    width: "47%",
    flexGrow: 1,
    borderRadius: 22,
    borderCurve: "continuous",
    padding: 10,
    gap: 4,
    backgroundColor: palette.surface,
    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.06)",
  },
  noticeBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 4,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 12,
    borderRadius: 999,
  },
  noticeText: { flex: 1, color: palette.positive, fontWeight: "600" },
  preview: {
    padding: 16,
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: palette.selected,
    gap: 8,
  },
  score: {
    fontSize: 36,
    lineHeight: 44,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  badge: {
    backgroundColor: palette.orangeTint,
    color: palette.orangeText,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
  },
  commitBar: {
    flexDirection: "row",
    gap: 16,
    alignItems: "center",
    padding: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
    backgroundColor: palette.surface,
  },
  floatingTabWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
  },
  minimizedTabPill: {
    borderRadius: 999,
  },
  minimizedTabButton: {
    minHeight: 48,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 999,
  },
  minimizedTabText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
    color: palette.primary,
  },
  fanHelpMark: {
    width: 48,
    height: 48,
    borderRadius: 999,
    backgroundColor: palette.selected,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: palette.grouped,
    paddingHorizontal: 14,
    fontSize: 17,
  },
  choice: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: Spacing.two,
  },
  winRoot: {
    gap: 14,
  },
  winHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  winColumns: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  winLeftCol: {
    flex: 1.2,
    gap: 12,
  },
  winRightCol: {
    flex: 1,
    gap: 12,
  },
  winStack: {
    gap: 12,
  },
  winCard: {
    backgroundColor: palette.surface,
    borderRadius: 20,
    borderCurve: "continuous",
    padding: 14,
    gap: 10,
    boxShadow: "0 1px 6px rgba(0, 0, 0, 0.04)",
  },
  winPreviewCard: {
    backgroundColor: palette.surface,
    borderRadius: 20,
    borderCurve: "continuous",
    padding: 14,
    gap: 10,
    boxShadow: "0 2px 10px rgba(0, 0, 0, 0.05)",
  },
  winSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  winSectionTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700",
    color: palette.muted,
    letterSpacing: 0.3,
  },
  winBadge: {
    backgroundColor: palette.selected,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  winInfoRow: {
    backgroundColor: palette.selected,
    borderRadius: 12,
    borderCurve: "continuous",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  winPlayerGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  winOptionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  winChip: {
    minHeight: 46,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: palette.grouped,
    borderWidth: 1,
    borderColor: "transparent",
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  winChipHalf: {
    flexBasis: "47%",
    flexGrow: 1,
  },
  winChipQuarter: {
    flexBasis: "22%",
    flexGrow: 1,
  },
  winChipSelected: {
    backgroundColor: palette.selected,
    borderColor: palette.primary,
  },
  winChipEditing: {
    borderWidth: 2,
  },
  winChipText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
    color: palette.ink,
    flexShrink: 1,
  },
  winChipTextSelected: {
    color: palette.primary,
    fontWeight: "700",
  },
  winMiniBadge: {
    backgroundColor: "rgba(0, 122, 255, 0.14)",
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  winMiniBadgeActive: {
    backgroundColor: palette.primary,
  },
  winMiniBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "700",
    color: palette.primary,
  },
  winFanGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  winFanChip: {
    minWidth: 64,
    minHeight: 42,
    flexBasis: "17%",
    flexGrow: 1,
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: palette.grouped,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  winFanText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: palette.ink,
  },
  winDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.line,
  },
  winPreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  winTotalWrap: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  winTotalValue: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: palette.ink,
  },
  winPreviewLines: {
    gap: 4,
  },
  winDeltaList: {
    gap: 6,
  },
  winDeltaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  winDeltaAmount: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  winWarningBox: {
    backgroundColor: palette.orangeTint,
    borderRadius: 14,
    borderCurve: "continuous",
    padding: 12,
    gap: 4,
  },
  winSpecialHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 28,
  },
  winSpecialTitleRow: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  winSpecialBody: {
    gap: 6,
  },
  winFooter: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  swapSeatChip: {
    flexBasis: "47%",
    flexGrow: 1,
    minHeight: 62,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: palette.grouped,
    borderWidth: 1,
    borderColor: "transparent",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
    justifyContent: "center",
  },
  swapSeatMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  swapSeatMetaText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: palette.muted,
  },
  swapSeatMain: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 6,
  },
  swapDealerTag: {
    backgroundColor: palette.orangeTint,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  swapDealerTagText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "700",
    color: palette.orangeText,
  },
  swapBalanceText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  swapReserveChip: {
    justifyContent: "space-between",
  },
  swapAddWrap: {
    gap: 8,
  },
  swapAddLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: palette.muted,
  },
  swapAddRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  swapAddInput: {
    flex: 1,
    minHeight: 46,
    fontSize: 16,
  },
  swapAddButton: {
    minHeight: 46,
    paddingHorizontal: 14,
  },
  swapTransferRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  swapSlotBox: {
    flex: 1,
    minWidth: 0,
    backgroundColor: palette.grouped,
    borderRadius: 14,
    borderCurve: "continuous",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: "transparent",
  },
  swapSlotFilled: {
    backgroundColor: palette.selected,
    borderColor: "rgba(0, 122, 255, 0.25)",
  },
  swapSlotLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: palette.muted,
  },
  swapSlotName: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "700",
    color: palette.ink,
  },
  swapSlotPlaceholder: {
    color: palette.muted,
    fontWeight: "500",
  },
  swapArrowCircle: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: palette.grouped,
    alignItems: "center",
    justifyContent: "center",
  },
  swapArrowCircleReady: {
    backgroundColor: palette.primary,
  },
  swapStatusMuted: {
    backgroundColor: palette.grouped,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  rulesLeftCol: {
    flex: 1,
    gap: 12,
  },
  rulesRightCol: {
    flex: 1.15,
    gap: 12,
  },
  rulesMetricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  rulesMetricBox: {
    flexBasis: "47%",
    flexGrow: 1,
    backgroundColor: palette.grouped,
    borderRadius: 14,
    borderCurve: "continuous",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 3,
  },
  rulesMetricLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: palette.muted,
  },
  rulesMetricValue: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "700",
    color: palette.ink,
    fontVariant: ["tabular-nums"],
  },
  rulesOptionList: {
    gap: 8,
  },
  rulesOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 28,
  },
  rulesOptionLabel: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "500",
    color: palette.ink,
    flex: 1,
  },
  rulesOptionValue: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: palette.ink,
  },
  rulesTable: {
    borderRadius: 14,
    borderCurve: "continuous",
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
    backgroundColor: palette.surface,
  },
  rulesTableHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.grouped,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
  },
  rulesTableHeaderText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    color: palette.muted,
  },
  rulesTableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
  },
  rulesTableRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
  },
  rulesTableRowMuted: {
    opacity: 0.45,
  },
  rulesFanCol: {
    flex: 0.9,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rulesFanCellText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: palette.ink,
  },
  rulesBoundTag: {
    backgroundColor: palette.selected,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  rulesBoundTagText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "700",
    color: palette.primary,
  },
  rulesScoreCell: {
    flex: 1.1,
    textAlign: "right",
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: palette.ink,
  },
  rulesSelfDrawCell: {
    color: palette.primary,
    fontWeight: "700",
  },
  adjustFieldGroup: {
    gap: 6,
  },
  adjustValueNum: {
    fontVariant: ["tabular-nums"],
  },
  rosterCol: {
    flex: 1,
    gap: 12,
  },
  rosterRemovableTag: {
    backgroundColor: palette.negativeTint,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  rosterRemovableTagText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "700",
    color: palette.negative,
  },
  reviseListScroll: {
    maxHeight: 240,
  },
  reviseListScrollLandscape: {
    maxHeight: 400,
  },
  reviseListContent: {
    gap: 8,
  },
  reviseRow: {
    minHeight: 48,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: palette.grouped,
    borderWidth: 1,
    borderColor: "transparent",
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  reviseRowDisabled: {
    opacity: 0.48,
  },
  reviseIndexText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: palette.muted,
    minWidth: 26,
  },
  reviseErrorBox: {
    backgroundColor: palette.negativeTint,
    borderRadius: 12,
    borderCurve: "continuous",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  reviseDiffRight: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
});
