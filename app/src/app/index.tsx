import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import {
  CirclePlus,
  History,
  Settings2,
  ArrowRight,
  ShieldCheck,
} from "lucide-react-native";

import { Action, GroupedCard, MenuRow, palette } from "@/components/table-ui";

import { ThemedText } from "@/components/themed-text";

import { ui } from "@/locale";
import { useRuleRepository } from "@/rules/repository";
import { useSessionRepository } from "@/session/repository";

export default function HomeScreen() {
  const rules = useRuleRepository();
  const sessions = useSessionRepository();
  const [clearPrompt, setClearPrompt] = useState(false);
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [hasRules, setHasRules] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      Promise.all([sessions.getOpen(), rules.getActive()]).then(
        ([open, active]) => {
          if (!live) return;
          setHasSession(open !== null);
          setHasRules(active !== null);
          setReady(true);
        },
      );
      return () => {
        live = false;
      };
    }, [rules, sessions]),
  );

  return (
    <View style={styles.safe}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.container}
      >
        <View style={styles.header}>
          <BrandMark size={36} />
          <ThemedText style={styles.name}>{ui.appName}</ThemedText>
        </View>
        <View style={styles.hero}>
          <ThemedText style={styles.eyebrow}>香港麻雀・牌桌計分</ThemedText>
          <ThemedText type="title">好好打牌，{"\n"}記分交畀麻雀諗。</ThemedText>
          <ThemedText themeColor="textSecondary">
            開局、記分、找數。每一手都清清楚楚。
          </ThemedText>
        </View>
        <View style={styles.card}>
          <View style={styles.brand}>
            <View
              style={[
                styles.cardIconTile,
                { backgroundColor: hasSession ? palette.switchOn : palette.primary },
              ]}
            >
              <CirclePlus aria-hidden size={20} color="#FFFFFF" />
            </View>
            <ThemedText type="subtitle">
              {hasSession ? "牌局進行中" : "準備開枱"}
            </ThemedText>
          </View>
          <ThemedText themeColor="textSecondary">
            {hasSession
              ? "返回牌桌，繼續記錄下一手。"
              : "先揀玩法，再邀請三位或四位玩家入座。"}
          </ThemedText>
          {hasSession ? (
            <Action
              label="清除現局並開新局"
              destructive
              onPress={() => setClearPrompt(true)}
            />
          ) : null}
          <Action
            primary
            icon={ArrowRight}
            disabled={!ready}
            label={!ready ? "讀取牌局中" : hasSession ? "繼續牌局" : "開始牌局"}
            onPress={() =>
              router.push(
                (hasSession
                  ? "/session"
                  : hasRules
                    ? "/session/seat"
                    : "/rules/hong-kong") as Href,
              )
            }
          />
        </View>
        <GroupedCard>
          <MenuRow
            grouped
            showDivider
            title="玩法設定"
            description="番數、派彩方式及彩池"
            icon={Settings2}
            iconBg={palette.grayTile}
            onPress={() => router.push("/rules/hong-kong" as Href)}
          />
          <MenuRow
            grouped
            title="牌局紀錄"
            description="查看儲存在這部裝置嘅牌局"
            icon={History}
            iconBg={palette.indigo}
            onPress={() => router.push("/history" as Href)}
          />
        </GroupedCard>
        <View style={styles.footer}>
          <View style={styles.note}>
            <ShieldCheck aria-hidden size={18} color={palette.muted} />
            <ThemedText type="small" themeColor="textSecondary">
              毋須登入・紀錄只留在此裝置
            </ThemedText>
          </View>
        </View>
      </ScrollView>
      <Modal
        visible={clearPrompt}
        transparent
        animationType="fade"
        onRequestClose={() => setClearPrompt(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalDialog}>
            <ThemedText type="subtitle">清除現時牌局？</ThemedText>
            <ThemedText themeColor="textSecondary">
              目前牌局及彩池將會移除，不能還原。過往紀錄不受影響。
            </ThemedText>
            <View style={{ flexDirection: "row", alignItems: "stretch", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Action
                  label="清除並開新局"
                  primary
                  destructive
                  onPress={async () => {
                    await sessions.clearOpen();
                    setClearPrompt(false);
                    setHasSession(false);
                    router.push("/rules/hong-kong");
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Action label="取消" onPress={() => setClearPrompt(false)} />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.background },
  container: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  brand: { flexDirection: "row", gap: 12, alignItems: "center" },
  cardIconTile: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontWeight: "700", fontSize: 20, letterSpacing: -0.2 },
  eyebrow: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "600",
    color: palette.primary,
  },
  hero: { gap: 8, paddingHorizontal: 4 },
  card: {
    backgroundColor: palette.surface,
    borderRadius: 26,
    borderCurve: "continuous",
    boxShadow: "0 2px 12px rgba(0, 0, 0, 0.04)",
    padding: 18,
    gap: 14,
  },
  footer: { alignItems: "center", gap: 8, marginTop: 4 },
  note: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    padding: 24,
  },
  modalDialog: {
    padding: 24,
    gap: 18,
    borderRadius: 28,
    borderCurve: "continuous",
    backgroundColor: palette.surface,
    boxShadow: "0 20px 50px rgba(0, 0, 0, 0.18)",
  },
});
